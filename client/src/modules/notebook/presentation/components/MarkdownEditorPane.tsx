import React, { useState, type ReactNode } from 'react';
import { Eye, Pencil, Save } from 'lucide-react';
import type { NotesSaveState } from '@/modules/notebook/presentation/hooks/useAutosavedMarkdown';
import { MarkdownPreview } from './MarkdownPreview';
import { errorStyle, iconButtonStyle, notebookColors } from './notebook.styles';

interface MarkdownEditorPaneProps {
  /** Nome acessível do editor (ex.: "Notas em Markdown"). */
  label: string;
  draft: string;
  onChange: (text: string) => void;
  onSave: () => void;
  state: NotesSaveState;
  /** Texto de status quando tudo está salvo (ex.: "Salvo em notas.md…"). */
  savedText: string;
  error: string | null;
  folderPath: string | null;
  placeholder?: string;
  /** Ações extras na barra (ex.: capturas da aula). */
  actions?: ReactNode;
}

const STATUS: Record<Exclude<NotesSaveState, 'saved'>, string> = {
  loading: 'Carregando…',
  dirty: 'Alterações não salvas',
  saving: 'Salvando…',
  error: 'Não foi possível salvar',
};

/** Editor Markdown com pré-visualização, status de salvamento e Ctrl+S. */
export const MarkdownEditorPane: React.FC<MarkdownEditorPaneProps> = ({
  label,
  draft,
  onChange,
  onSave,
  state,
  savedText,
  error,
  folderPath,
  placeholder,
  actions,
}) => {
  const [preview, setPreview] = useState(false);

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
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {state === 'saved' ? savedText : STATUS[state]}
        </span>
        <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
          {actions}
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
            title="Salvar (Ctrl+S)"
            disabled={state !== 'dirty' && state !== 'error'}
            onClick={onSave}
            style={iconButtonStyle}
          >
            <Save size={13} />
          </button>
        </div>
      </div>

      {state === 'loading' ? null : preview ? (
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
          <MarkdownPreview markdown={draft} folderPath={folderPath} />
        </div>
      ) : (
        <textarea
          aria-label={label}
          placeholder={placeholder}
          value={draft}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
              event.preventDefault();
              onSave();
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
