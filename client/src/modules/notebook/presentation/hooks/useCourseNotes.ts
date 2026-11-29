import { useCallback } from 'react';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';
import { useAutosavedMarkdown } from './useAutosavedMarkdown';

export type { NotesSaveState } from './useAutosavedMarkdown';

/** Notas do curso (`notas.md` na pasta do curso), salvas automaticamente pelo núcleo. */
export function useCourseNotes(courseId: string, autosaveDelayMs = 1000) {
  const repository = useNotebookRepository();
  const load = useCallback(() => repository.getNotes(courseId), [repository, courseId]);
  const persist = useCallback(
    (markdown: string) => repository.saveNotes(courseId, markdown),
    [repository, courseId],
  );
  const { value, ...rest } = useAutosavedMarkdown(`${courseId}`, load, persist, autosaveDelayMs);
  return { notes: value, ...rest };
}
