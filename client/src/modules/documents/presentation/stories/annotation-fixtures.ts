import type {
  DocumentAnnotationsRepository,
  DocumentAnnotationView,
  SaveAnnotationCommand,
} from '@/modules/documents/domain/annotations';

const stamp = '2026-11-29T12:00:00.000Z';

/** Anotações de exemplo na página 1 de `documentId`. */
export function sampleAnnotations(documentId: string, page = 1): DocumentAnnotationView[] {
  return [
    {
      id: 'a-highlight',
      documentId,
      page,
      kind: 'highlight',
      color: '#FACC15',
      data: { x: 0.08, y: 0.12, width: 0.6, height: 0.05 },
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'a-text',
      documentId,
      page,
      kind: 'text',
      color: '#2563EB',
      data: { x: 0.1, y: 0.3, text: 'Resposta: 42' },
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'a-ink',
      documentId,
      page,
      kind: 'ink',
      color: '#DC2626',
      data: {
        points: [
          [0.1, 0.5],
          [0.2, 0.47],
          [0.3, 0.52],
          [0.4, 0.48],
        ],
        width: 0.004,
      },
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];
}

/** Anotações em memória que imitam o núcleo (ordem de criação, por página). */
export function createFakeAnnotationsRepository(initial: DocumentAnnotationView[] = []) {
  let annotations = initial.map((annotation) => ({ ...annotation }));
  let next = 1;
  const calls = {
    list: [] as [string, number][],
    save: [] as SaveAnnotationCommand[],
    remove: [] as string[],
  };
  const repository: DocumentAnnotationsRepository & { calls: typeof calls } = {
    available: true,
    calls,
    async list(documentId, page) {
      calls.list.push([documentId, page]);
      return annotations.filter((a) => a.documentId === documentId && a.page === page);
    },
    async save(command) {
      calls.save.push(command);
      const current = command.id ? annotations.find((a) => a.id === command.id) : undefined;
      const saved = {
        ...command,
        id: current?.id ?? `new-${next++}`,
        createdAt: current?.createdAt ?? stamp,
        updatedAt: stamp,
      } as DocumentAnnotationView;
      annotations = current
        ? annotations.map((a) => (a.id === saved.id ? saved : a))
        : [...annotations, saved];
      return saved;
    },
    async remove(annotationId) {
      calls.remove.push(annotationId);
      annotations = annotations.filter((a) => a.id !== annotationId);
    },
  };
  return repository;
}
