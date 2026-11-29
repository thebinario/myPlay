import { useCallback, useEffect, useState } from 'react';
import type {
  AnnotationDraft,
  DocumentAnnotationView,
} from '@/modules/documents/domain/annotations';
import { useAnnotationsRepository } from '@/modules/documents/presentation/providers/AnnotationsProvider';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Anotações da página aberta. Cada ação vai ao núcleo e a página é recarregada
 * dele: validação e persistência ficam no backend.
 */
export function usePdfAnnotations(documentId: string, page: number) {
  const repository = useAnnotationsRepository();
  const [annotations, setAnnotations] = useState<DocumentAnnotationView[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setAnnotations(await repository.list(documentId, page));
  }, [repository, documentId, page]);

  useEffect(() => {
    if (!repository.available) return;
    let active = true;
    setAnnotations([]);
    repository
      .list(documentId, page)
      .then((list) => active && setAnnotations(list))
      .catch((cause: unknown) => active && setError(message(cause)));
    return () => {
      active = false;
    };
  }, [repository, documentId, page]);

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setError(null);
      try {
        await action();
        await reload();
      } catch (cause) {
        setError(message(cause));
      }
    },
    [reload],
  );

  return {
    available: repository.available,
    annotations,
    error,
    create: (draft: AnnotationDraft, color: string) =>
      run(() => repository.save({ ...draft, documentId, page, color })),
    updateText: (annotation: DocumentAnnotationView, text: string) =>
      annotation.kind === 'text'
        ? run(() =>
            repository.save({
              id: annotation.id,
              documentId,
              page,
              color: annotation.color,
              kind: 'text',
              data: { ...annotation.data, text },
            }),
          )
        : Promise.resolve(),
    remove: (annotation: DocumentAnnotationView) => run(() => repository.remove(annotation.id)),
  };
}
