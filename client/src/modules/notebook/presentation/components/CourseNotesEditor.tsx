import React, { useState } from 'react';
import { Eye, Pencil, Save } from 'lucide-react';
import {
  useCourseNotes,
  type NotesSaveState,
} from '@/modules/notebook/presentation/hooks/useCourseNotes';
import { MarkdownPreview } from './MarkdownPreview';
import { errorStyle, iconButtonStyle, notebookColors } from './notebook.styles';

const STATUS: Record<NotesSaveState, (fileName: string) => string> = {
  loading: () => 'Carregando…',
  saved: (file) => `Salvo em ${file} na pasta do curso`,
  dirty: () => 'Alterações não salvas',
  saving: () => 'Salvando…',
  error: () => 'Não foi possível salvar',
};

interface CourseNotesEditorProps {
  courseId: string;
  autosaveDelayMs?: number;
}

/** Notas do curso em Markdown: editar ou visualizar; salva sozinho (e com Ctrl+S). */
export const CourseNotesEditor: React.FC<CourseNotesEditorProps> = ({
  courseId,
  autosaveDelayMs,
}) => {
  const { notes, draft, setDraft, save, state, error } = useCourseNotes(courseId, autosaveDelayMs);
  const [preview, setPreview] = useState(false);

  if (notes && !notes.available) {
    return (
      <p style={{ margin: 0, padding: '16px', fontSize: '13px', color: notebookColors.muted }}>
        As notas ficam no arquivo {notes.fileName} da pasta do curso, e este curso não tem uma pasta
        acessível agora (curso criado manualmente ou disco desconectado).
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '8px 12px',
          borderBottom: `1px solid ${notebookColors.border}`,
        }}
      >
        <span
          aria-live="polite"
          style={{
            fontSize: '11px',
            color: state === 'dirty' ? notebookColors.muted : notebookColors.faint,
          }}
        >
          {STATUS[state](notes?.fileName ?? 'notas.md')}
        </span>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview((value) => !value)}
            style={{
              ...iconButtonStyle,
              gap: '4px',
              fontSize: '12px',
              color: notebookColors.muted,
            }}
          >
            {preview ? <Pencil size={13} /> : <Eye size={13} />}
            {preview ? 'Editar' : 'Visualizar'}
          </button>
          <button
            type="button"
            aria-label="Salvar notas"
            disabled={state !== 'dirty' && state !== 'error'}
            onClick={() => void save()}
            style={iconButtonStyle}
          >
            <Save size={13} />
          </button>
        </div>
      </div>

      {notes === null ? null : preview ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
          <MarkdownPreview markdown={draft} />
        </div>
      ) : (
        <textarea
          aria-label="Notas em Markdown"
          placeholder={'# Minhas notas\n\n- [ ] Revisar a aula…'}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
              event.preventDefault();
              void save();
            }
          }}
          spellCheck
          style={{
            flex: 1,
            minHeight: 0,
            resize: 'none',
            backgroundColor: 'transparent',
            border: 'none',
            outline: 'none',
            color: notebookColors.text,
            fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
            fontSize: '13px',
            lineHeight: 1.6,
            padding: '16px',
          }}
        />
      )}

      {error && (
        <p role="alert" style={{ ...errorStyle, padding: '8px 12px' }}>
          {error}
        </p>
      )}
    </div>
  );
};
