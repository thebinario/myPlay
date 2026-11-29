import { useCallback, useEffect, useRef, useState } from 'react';

export type NotesSaveState = 'loading' | 'saved' | 'dirty' | 'saving' | 'error';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface MarkdownDocument {
  markdown: string;
}

/**
 * Rascunho Markdown com salvamento automático. `key` identifica o documento
 * (curso, aula): ao mudar, o rascunho pendente do anterior é salvo e o novo é
 * carregado. Depois de `delayMs` sem digitar, o texto vai ao núcleo.
 */
export function useAutosavedMarkdown<T extends MarkdownDocument>(
  key: string,
  load: () => Promise<T>,
  persist: (markdown: string) => Promise<T>,
  delayMs = 1000,
) {
  const [value, setValue] = useState<T | null>(null);
  const [draft, setDraftState] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const persisted = useRef<string | null>(null);
  const latest = useRef({ draft: '', persist });
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let active = true;
    setValue(null);
    setError(null);
    persisted.current = null;
    loadRef
      .current()
      .then((loaded) => {
        if (!active) return;
        persisted.current = loaded.markdown;
        latest.current = { draft: loaded.markdown, persist: latest.current.persist };
        setValue(loaded);
        setDraftState(loaded.markdown);
      })
      .catch((cause: unknown) => active && setError(message(cause)));
    return () => {
      active = false;
    };
  }, [key]);

  // Mantém o `persist` do documento atual (fecha sobre a chave certa).
  useEffect(() => {
    latest.current = { ...latest.current, persist };
  }, [persist]);

  const save = useCallback(async () => {
    const { draft: text, persist: write } = latest.current;
    if (persisted.current === null || text === persisted.current) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await write(text);
      persisted.current = saved.markdown;
      setValue(saved);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    if (persisted.current === null || draft === persisted.current) return;
    const timer = setTimeout(() => void save(), delayMs);
    return () => clearTimeout(timer);
  }, [draft, delayMs, save]);

  // Ao trocar de documento ou desmontar, não perde o que foi digitado.
  useEffect(() => () => void save(), [save, key]);

  const setDraft = useCallback((text: string) => {
    latest.current = { ...latest.current, draft: text };
    setDraftState(text);
  }, []);

  const dirty = persisted.current !== null && draft !== persisted.current;
  const state: NotesSaveState =
    value === null ? 'loading' : saving ? 'saving' : error ? 'error' : dirty ? 'dirty' : 'saved';

  return { value, draft, setDraft, save, state, error };
}
