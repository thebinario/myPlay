import { useCallback } from 'react';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';
import { useAutosavedMarkdown } from './useAutosavedMarkdown';

/** Nota da aula atual, salva automaticamente pelo núcleo (texto vazio remove a nota). */
export function useLessonNote(lessonId: string, autosaveDelayMs = 1000) {
  const repository = useNotebookRepository();
  const load = useCallback(() => repository.getLessonNote(lessonId), [repository, lessonId]);
  const persist = useCallback(
    (markdown: string) => repository.saveLessonNote(lessonId, markdown),
    [repository, lessonId],
  );
  const { value, ...rest } = useAutosavedMarkdown(lessonId, load, persist, autosaveDelayMs);
  return { note: value, ...rest };
}
