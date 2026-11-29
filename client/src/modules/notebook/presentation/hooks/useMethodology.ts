import { useCallback, useEffect, useState } from 'react';
import type { MethodologyItemView } from '@/modules/notebook/domain/notebook';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Checklist de metodologia do curso. Cada ação vai ao núcleo e a lista é
 * recarregada dele: ordem, validação e estado ficam no backend.
 */
export function useMethodology(courseId: string) {
  const repository = useNotebookRepository();
  const [items, setItems] = useState<MethodologyItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setItems(await repository.listMethodology(courseId));
  }, [repository, courseId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    repository
      .listMethodology(courseId)
      .then((list) => active && setItems(list))
      .catch((cause: unknown) => active && setError(message(cause)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [repository, courseId]);

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setError(null);
      try {
        await action();
        await reload();
        return true;
      } catch (cause) {
        setError(message(cause));
        return false;
      }
    },
    [reload],
  );

  return {
    items,
    loading,
    error,
    available: repository.available,
    add: (text: string) => run(() => repository.addMethodologyItem(courseId, text)),
    toggle: (item: MethodologyItemView) =>
      run(() => repository.updateMethodologyItem({ itemId: item.id, done: !item.done })),
    rename: (item: MethodologyItemView, text: string) =>
      run(() => repository.updateMethodologyItem({ itemId: item.id, text })),
    remove: (item: MethodologyItemView) => run(() => repository.removeMethodologyItem(item.id)),
  };
}
