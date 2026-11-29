import React from 'react';
import { Eraser, Hand, Highlighter, PenLine, Type } from 'lucide-react';

export type AnnotationTool = 'none' | 'highlight' | 'text' | 'ink' | 'eraser';

export const ANNOTATION_COLORS: { value: string; label: string }[] = [
  { value: '#FACC15', label: 'amarelo' },
  { value: '#22C55E', label: 'verde' },
  { value: '#2563EB', label: 'azul' },
  { value: '#DC2626', label: 'vermelho' },
  { value: '#EC4899', label: 'rosa' },
];

const TOOLS: { id: AnnotationTool; label: string; icon: React.ReactNode }[] = [
  { id: 'none', label: 'Navegar', icon: <Hand size={14} /> },
  { id: 'highlight', label: 'Marcar', icon: <Highlighter size={14} /> },
  { id: 'text', label: 'Escrever', icon: <Type size={14} /> },
  { id: 'ink', label: 'Caneta', icon: <PenLine size={14} /> },
  { id: 'eraser', label: 'Borracha', icon: <Eraser size={14} /> },
];

interface PdfAnnotationToolbarProps {
  tool: AnnotationTool;
  color: string;
  onToolChange: (tool: AnnotationTool) => void;
  onColorChange: (color: string) => void;
  error: string | null;
}

/** Ferramentas para fazer os exercícios no PDF: marcar, escrever, caneta e borracha. */
export const PdfAnnotationToolbar: React.FC<PdfAnnotationToolbarProps> = ({
  tool,
  color,
  onToolChange,
  onColorChange,
  error,
}) => (
  <div
    role="toolbar"
    aria-label="Ferramentas de anotação"
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      flexWrap: 'wrap',
      padding: '8px 16px',
      backgroundColor: '#121622',
      borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
    }}
  >
    {TOOLS.map(({ id, label, icon }) => {
      const active = tool === id;
      return (
        <button
          key={id}
          type="button"
          aria-pressed={active}
          onClick={() => onToolChange(id)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderRadius: '6px',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: active ? 'rgba(165, 148, 255, 0.16)' : 'transparent',
            color: active ? '#A594FF' : '#94A3B8',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          {icon}
          {label}
        </button>
      );
    })}
    <span
      aria-hidden
      style={{ width: '1px', height: '20px', backgroundColor: 'rgba(255,255,255,0.1)' }}
    />
    {ANNOTATION_COLORS.map(({ value, label }) => (
      <button
        key={value}
        type="button"
        aria-label={`Cor ${label}`}
        aria-pressed={color === value}
        onClick={() => onColorChange(value)}
        style={{
          width: '18px',
          height: '18px',
          borderRadius: '50%',
          backgroundColor: value,
          border: color === value ? '2px solid #F0F4FC' : '2px solid transparent',
          cursor: 'pointer',
          padding: 0,
        }}
      />
    ))}
    <span style={{ marginLeft: 'auto', fontSize: '11px', color: error ? '#F87171' : '#64748B' }}>
      {error ?? 'As anotações ficam salvas no app; o PDF original não é alterado.'}
    </span>
  </div>
);
