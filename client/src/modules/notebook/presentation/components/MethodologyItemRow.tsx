import React, { useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import type { MethodologyItemView } from '@/modules/notebook/domain/notebook';
import { iconButtonStyle, inputStyle, notebookColors } from './notebook.styles';

interface MethodologyItemRowProps {
  item: MethodologyItemView;
  onToggle: () => void;
  /** Resolve `true` quando o núcleo aceitou o novo texto. */
  onRename: (text: string) => Promise<boolean>;
  onRemove: () => void;
}

/** Um passo da metodologia: marcar, editar o texto (Enter salva, Esc cancela) e remover. */
export const MethodologyItemRow: React.FC<MethodologyItemRowProps> = ({
  item,
  onToggle,
  onRename,
  onRemove,
}) => {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);

  const startEditing = () => {
    setText(item.text);
    setEditing(true);
  };

  const commit = async () => {
    if (text.trim() === item.text) return setEditing(false);
    if (await onRename(text)) setEditing(false);
  };

  if (editing) {
    return (
      <li style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 0' }}>
        <input
          autoFocus
          aria-label="Editar item da metodologia"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void commit();
            if (event.key === 'Escape') setEditing(false);
          }}
          style={inputStyle}
        />
        <button
          type="button"
          aria-label="Salvar item"
          onClick={() => void commit()}
          style={iconButtonStyle}
        >
          <Check size={15} />
        </button>
        <button
          type="button"
          aria-label="Cancelar edição"
          onClick={() => setEditing(false)}
          style={iconButtonStyle}
        >
          <X size={15} />
        </button>
      </li>
    );
  }

  return (
    <li
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '8px',
        padding: '6px 4px',
        borderRadius: '6px',
      }}
    >
      <label
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          flex: 1,
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={item.done}
          onChange={onToggle}
          style={{ marginTop: '2px', accentColor: notebookColors.accent }}
        />
        <span
          style={{
            fontSize: '13px',
            lineHeight: 1.4,
            color: item.done ? notebookColors.faint : notebookColors.text,
            textDecoration: item.done ? 'line-through' : 'none',
            wordBreak: 'break-word',
          }}
        >
          {item.text}
        </span>
      </label>
      <button
        type="button"
        aria-label={`Editar: ${item.text}`}
        onClick={startEditing}
        style={iconButtonStyle}
      >
        <Pencil size={13} />
      </button>
      <button
        type="button"
        aria-label={`Remover: ${item.text}`}
        onClick={onRemove}
        style={iconButtonStyle}
      >
        <Trash2 size={13} />
      </button>
    </li>
  );
};
