import React, { useEffect, useRef, useState } from 'react';
import type {
  AnnotationDraft,
  DocumentAnnotationView,
} from '@/modules/documents/domain/annotations';
import type { AnnotationTool } from './PdfAnnotationToolbar';
import { PdfAnnotationShapes, inkPoints } from './PdfAnnotationShapes';
import { PdfTextAnnotationInput } from './PdfTextAnnotationInput';
import { INK_WIDTH, useAnnotationGestures } from './hooks/useAnnotationGestures';

interface PdfAnnotationLayerProps {
  page: number;
  annotations: DocumentAnnotationView[];
  tool: AnnotationTool;
  color: string;
  onCreate: (draft: AnnotationDraft) => void;
  onUpdateText: (annotation: DocumentAnnotationView, text: string) => void;
  onRemove: (annotation: DocumentAnnotationView) => void;
}

/** Mede a largura da página (px) para a espessura da caneta acompanhar o zoom. */
function usePageWidth(ref: React.RefObject<HTMLDivElement | null>) {
  const [width, setWidth] = useState(720);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.getBoundingClientRect().width || 720);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/**
 * Camada sobre a página do PDF: mostra as anotações salvas e o rascunho do gesto
 * em andamento. O arquivo PDF não é tocado; as anotações vão ao núcleo.
 */
export const PdfAnnotationLayer: React.FC<PdfAnnotationLayerProps> = ({
  page,
  annotations,
  tool,
  color,
  onCreate,
  onUpdateText,
  onRemove,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const pageWidth = usePageWidth(layerRef);
  const gestures = useAnnotationGestures(layerRef, page, tool, {
    onCreate,
    onUpdateText,
    onRemove,
  });
  const { gesture, draftBox, editing } = gestures;
  const interactive = tool !== 'none';

  return (
    <div
      ref={layerRef}
      data-testid="pdf-annotation-layer"
      aria-label={`Anotações da página ${page}`}
      {...gestures.layerHandlers}
      style={{
        position: 'absolute',
        inset: 0,
        containerType: 'inline-size',
        pointerEvents: interactive ? 'auto' : 'none',
        cursor: tool === 'text' ? 'text' : tool === 'none' ? 'default' : 'crosshair',
        touchAction: interactive ? 'none' : 'auto',
      }}
    >
      <PdfAnnotationShapes
        annotations={annotations}
        tool={tool}
        pageWidth={pageWidth}
        editingId={editing?.annotation?.id ?? null}
        handlersFor={gestures.annotationHandlers}
      />

      {gesture?.kind === 'ink' && (
        <svg
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        >
          <polyline
            points={inkPoints(gesture.points)}
            fill="none"
            stroke={color}
            strokeWidth={Math.max(1.5, INK_WIDTH * pageWidth)}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}

      {draftBox && (
        <div
          style={{
            position: 'absolute',
            left: `${draftBox.x * 100}%`,
            top: `${draftBox.y * 100}%`,
            width: `${draftBox.width * 100}%`,
            height: `${draftBox.height * 100}%`,
            backgroundColor: color,
            opacity: 0.3,
            outline: `1px dashed ${color}`,
          }}
        />
      )}

      {editing && (
        <PdfTextAnnotationInput
          key={editing.annotation?.id ?? `new-${editing.x}-${editing.y}`}
          editing={editing}
          color={editing.annotation?.color ?? color}
          onChange={(text) => gestures.setEditing({ ...editing, text })}
          onCommit={gestures.commitText}
          onCancel={() => gestures.setEditing(null)}
        />
      )}
    </div>
  );
};
