import React, { useRef } from 'react';
import type { DocumentAnnotationView } from '@/modules/documents/domain/annotations';

export interface TextEditing {
  x: number;
  y: number;
  text: string;
  /** Texto existente sendo editado; null para um texto novo. */
  annotation: DocumentAnnotationView | null;
}

interface PdfTextAnnotationInputProps {
  editing: TextEditing;
  color: string;
  onChange: (text: string) => void;
  onCommit: (editing: TextEditing) => void;
  onCancel: () => void;
}

/** Caixa de texto sobre a página: Enter salva (Shift+Enter quebra linha), Esc cancela. */
export const PdfTextAnnotationInput: React.FC<PdfTextAnnotationInputProps> = ({
  editing,
  color,
  onChange,
  onCommit,
  onCancel,
}) => {
  // Enter já salvou: o blur que vem ao desmontar não salva de novo.
  const done = useRef(false);
  const finish = (action: () => void) => {
    if (done.current) return;
    done.current = true;
    action();
  };

  return (
    <textarea
      autoFocus
      aria-label="Texto da anotação"
      value={editing.text}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          finish(() => onCommit(editing));
        } else if (event.key === 'Escape') {
          finish(onCancel);
        }
      }}
      onBlur={() => finish(() => onCommit(editing))}
      rows={Math.max(1, editing.text.split('\n').length)}
      style={{
        position: 'absolute',
        left: `${editing.x * 100}%`,
        top: `${editing.y * 100}%`,
        minWidth: '160px',
        maxWidth: `${(1 - editing.x) * 100}%`,
        color,
        fontSize: 'clamp(11px, 1.8cqw, 24px)',
        fontWeight: 600,
        lineHeight: 1.3,
        fontFamily: 'inherit',
        background: 'rgba(255, 255, 255, 0.92)',
        border: `1px dashed ${color}`,
        borderRadius: '4px',
        padding: '2px 4px',
        resize: 'both',
        outline: 'none',
        zIndex: 2,
      }}
    />
  );
};
