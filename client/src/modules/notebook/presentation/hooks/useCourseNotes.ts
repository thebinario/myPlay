import { useCallback, useEffect, useRef, useState } from 'react';
import type { CourseNotesView } from '@/modules/notebook/domain/notebook';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';

export type NotesSaveState = 'loading' | 'saved' | 'dirty' | 'saving' | 'error';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Rascunho das notas do curso com salvamento automático: depois de
 * `autosaveDelayMs` sem digitar, o texto vai ao núcleo, que grava o
 * `notas.md` da pasta do curso. Ao sair, um rascunho pendente é salvo.
 */
export function useCourseNotes(courseId: string, autosaveDelayMs = 1000) {
  const repository = useNotebookRepository();
  const [notes, setNotes] = useState<CourseNotesView | null>(null);
  const [draft, setDraftState] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const persisted = useRef<string | null>(null);
  const latest = useRef({ draft: '', courseId });

  useEffect(() => {
    let active = true;
    setNotes(null);
    persisted.current = null;
    repository
      .getNotes(courseId)
      .then((loaded) => {
        if (!active) return;
        persisted.current = loaded.markdown;
        latest.current = { draft: loaded.markdown, courseId };
        setNotes(loaded);
        setDraftState(loaded.markdown);
      })
      .catch((cause: unknown) => active && setError(message(cause)));
    return () => {
      active = false;
    };
  }, [repository, courseId]);

  const save = useCallback(async () => {
    const { draft: text, courseId: id } = latest.current;
    if (persisted.current === null || text === persisted.current) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await repository.saveNotes(id, text);
      persisted.current = saved.markdown;
      setNotes(saved);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setSaving(false);
    }
  }, [repository]);

  useEffect(() => {
    if (persisted.current === null || draft === persisted.current) return;
    const timer = setTimeout(() => void save(), autosaveDelayMs);
    return () => clearTimeout(timer);
  }, [draft, autosaveDelayMs, save]);

  // Ao trocar de curso ou fechar o painel, não perde o que foi digitado.
  useEffect(() => () => void save(), [save, courseId]);

  const setDraft = (text: string) => {
    latest.current = { draft: text, courseId };
    setDraftState(text);
  };

  const dirty = persisted.current !== null && draft !== persisted.current;
  const state: NotesSaveState =
    notes === null ? 'loading' : saving ? 'saving' : error ? 'error' : dirty ? 'dirty' : 'saved';

  return { notes, draft, setDraft, save, state, error };
}
