import React from 'react';
import type { DocumentAnnotationView } from '@/modules/documents/domain/annotations';
import type { AnnotationTool } from './PdfAnnotationToolbar';

export interface AnnotationHandlers {
  onPointerDown: (event: React.PointerEvent) => void;
  onClick: (event: React.MouseEvent) => void;
}

interface PdfAnnotationShapesProps {
  annotations: DocumentAnnotationView[];
  tool: AnnotationTool;
  /** Largura da página em px: converte a espessura relativa da caneta. */
  pageWidth: number;
  /** Texto em edição: a caixa de texto o substitui. */
  editingId: string | null;
  handlersFor: (annotation: DocumentAnnotationView) => AnnotationHandlers;
}

const pct = (value: number) => `${value * 100}%`;

export const inkPoints = (points: [number, number][]) =>
  points.map(([x, y]) => `${x},${y}`).join(' ');

/** As anotações salvas da página: marcações, textos e traços da caneta. */
export const PdfAnnotationShapes: React.FC<PdfAnnotationShapesProps> = ({
  annotations,
  tool,
  pageWidth,
  editingId,
  handlersFor,
}) => {
  const erasing = tool === 'eraser';
  return (
    <>
      {annotations.map((annotation) => {
        if (annotation.kind === 'highlight') {
          const { x, y, width, height } = annotation.data;
          return (
            <div
              key={annotation.id}
              aria-label="Marcação"
              {...handlersFor(annotation)}
              style={{
                position: 'absolute',
                left: pct(x),
                top: pct(y),
                width: pct(width),
                height: pct(height),
                backgroundColor: annotation.color,
                // Sem mix-blend-mode: multiply some sobre a página escura (Modo Escuro).
                opacity: 0.35,
                borderRadius: '2px',
                pointerEvents: erasing ? 'auto' : 'none',
              }}
            />
          );
        }
        if (annotation.kind !== 'text' || annotation.id === editingId) return null;
        return (
          <div
            key={annotation.id}
            aria-label={`Texto: ${annotation.data.text}`}
            {...handlersFor(annotation)}
            style={{
              position: 'absolute',
              left: pct(annotation.data.x),
              top: pct(annotation.data.y),
              maxWidth: pct(1 - annotation.data.x),
              color: annotation.color,
              fontSize: 'clamp(11px, 1.8cqw, 24px)',
              fontWeight: 600,
              lineHeight: 1.3,
              whiteSpace: 'pre-wrap',
              pointerEvents: erasing || tool === 'text' ? 'auto' : 'none',
              cursor: erasing ? 'pointer' : tool === 'text' ? 'text' : 'default',
            }}
          >
            {annotation.data.text}
          </div>
        );
      })}

      <svg
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      >
        {annotations.map((annotation) =>
          annotation.kind === 'ink' ? (
            <polyline
              key={annotation.id}
              aria-label="Traço da caneta"
              {...handlersFor(annotation)}
              points={inkPoints(annotation.data.points)}
              fill="none"
              stroke={annotation.color}
              strokeWidth={Math.max(1.5, annotation.data.width * pageWidth)}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ pointerEvents: erasing ? 'stroke' : 'none', cursor: 'pointer' }}
            />
          ) : null,
        )}
      </svg>
    </>
  );
};
