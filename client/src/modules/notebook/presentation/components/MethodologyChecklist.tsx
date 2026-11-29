import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useMethodology } from '@/modules/notebook/presentation/hooks/useMethodology';
import { MethodologyItemRow } from './MethodologyItemRow';
import { errorStyle, inputStyle, notebookColors, primaryButtonStyle } from './notebook.styles';

/** Checklist da metodologia de estudo do curso, editável. */
export const MethodologyChecklist: React.FC<{ courseId: string }> = ({ courseId }) => {
  const methodology = useMethodology(courseId);
  const [text, setText] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    if (await methodology.add(text)) setText('');
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        padding: '16px',
        minHeight: 0,
      }}
    >
      <p style={{ margin: 0, fontSize: '12px', color: notebookColors.faint }}>
        Os passos que você segue para estudar este curso.
      </p>

      {methodology.loading ? (
        <p style={{ margin: 0, fontSize: '13px', color: notebookColors.muted }}>Carregando…</p>
      ) : (
        <ul
          aria-label="Metodologia do curso"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            overflowY: 'auto',
          }}
        >
          {methodology.items.map((item) => (
            <MethodologyItemRow
              key={item.id}
              item={item}
              onToggle={() => methodology.toggle(item)}
              onRename={(value) => methodology.rename(item, value)}
              onRemove={() => methodology.remove(item)}
            />
          ))}
          {methodology.items.length === 0 && (
            <li style={{ fontSize: '13px', color: notebookColors.muted, padding: '6px 0' }}>
              Nenhum item ainda. Adicione o primeiro passo abaixo.
            </li>
          )}
        </ul>
      )}

      <form onSubmit={submit} style={{ display: 'flex', gap: '8px' }}>
        <input
          aria-label="Novo item da metodologia"
          placeholder="Novo item…"
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={!methodology.available}
          style={inputStyle}
        />
        <button
          type="submit"
          aria-label="Adicionar item"
          disabled={!methodology.available || !text.trim()}
          style={{ ...primaryButtonStyle, opacity: text.trim() ? 1 : 0.5 }}
        >
          <Plus size={14} />
          Adicionar
        </button>
      </form>

      {methodology.error && (
        <p role="alert" style={errorStyle}>
          {methodology.error}
        </p>
      )}
    </div>
  );
};
