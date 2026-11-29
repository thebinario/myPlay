import React, { useState } from 'react';
import type { Document } from '@/core/domain/library';
import { usePdfReader } from '@/modules/documents/presentation/hooks/usePdfReader';
import { PdfToolbar } from '@/modules/documents/presentation/PdfToolbar';
import { PdfPageViewport } from '@/modules/documents/presentation/PdfPageViewport';
import { usePdfAnnotations } from '@/modules/documents/presentation/hooks/usePdfAnnotations';
import { PdfAnnotationLayer } from '@/modules/documents/presentation/PdfAnnotationLayer';
import {
  ANNOTATION_COLORS,
  PdfAnnotationToolbar,
  type AnnotationTool,
} from '@/modules/documents/presentation/PdfAnnotationToolbar';

interface PdfViewerProps {
  document: Document;
  onBack: () => void;
  /** Página inicial (ex.: trecho encontrado na busca); sobrepõe a posição salva. */
  initialPage?: number;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({ document, onBack, initialPage }) => {
  const reader = usePdfReader(document, initialPage);
  const annotations = usePdfAnnotations(document.id, reader.currentPage);
  const [tool, setTool] = useState<AnnotationTool>('none');
  const [color, setColor] = useState(ANNOTATION_COLORS[0].value);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: '#0D111B',
        overflow: 'hidden',
      }}
    >
      <PdfToolbar
        title={document.title}
        currentPage={reader.currentPage}
        totalPages={reader.totalPages}
        zoom={reader.zoom}
        colorMode={reader.colorMode}
        isUnavailable={reader.isUnavailable}
        onBack={onBack}
        onPrevPage={reader.handlePrevPage}
        onNextPage={reader.handleNextPage}
        onZoomIn={reader.handleZoomIn}
        onZoomOut={reader.handleZoomOut}
        onToggleColorMode={reader.handleToggleColorMode}
      />

      {annotations.available && !reader.isUnavailable && (
        <PdfAnnotationToolbar
          tool={tool}
          color={color}
          onToolChange={setTool}
          onColorChange={setColor}
          error={annotations.error}
        />
      )}

      <PdfPageViewport
        title={document.title}
        currentPage={reader.currentPage}
        totalPages={reader.totalPages}
        zoom={reader.zoom}
        pageWidth={reader.pageWidth}
        colorMode={reader.colorMode}
        isUnavailable={reader.isUnavailable}
        isLoading={reader.isLoading}
        hasRenderedPdf={reader.hasRenderedPdf}
        currentChunk={reader.currentChunk}
        containerRef={reader.containerRef}
        canvasRef={reader.canvasRef}
        onScroll={reader.handleScroll}
        onReconnect={reader.handleReconnect}
        overlay={
          annotations.available ? (
            <PdfAnnotationLayer
              page={reader.currentPage}
              annotations={annotations.annotations}
              tool={tool}
              color={color}
              onCreate={(draft) => void annotations.create(draft, color)}
              onUpdateText={(annotation, text) => void annotations.updateText(annotation, text)}
              onRemove={(annotation) => void annotations.remove(annotation)}
            />
          ) : undefined
        }
      />
    </div>
  );
};
