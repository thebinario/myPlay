import React from 'react';
import { READER_GUTTER } from '@/modules/documents/presentation/hooks/useReaderWidth';
import type { PdfColorMode, PdfPageChunk } from '@/core/domain/library';
import { PdfUnavailableState } from '@/modules/documents/presentation/PdfUnavailableState';
import { PdfTextPage } from '@/modules/documents/presentation/PdfTextPage';

interface PdfPageViewportProps {
  title: string;
  currentPage: number;
  totalPages: number;
  zoom: number;
  /** Largura exibida da página (px), ajustada à largura do leitor e ao zoom. */
  pageWidth: number;
  colorMode: PdfColorMode;
  isUnavailable: boolean;
  isLoading: boolean;
  hasRenderedPdf: boolean;
  currentChunk: PdfPageChunk | undefined;
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onScroll: (event: React.UIEvent<HTMLDivElement>) => void;
  onReconnect: () => void;
  /** Camada sobre a página (anotações), do mesmo tamanho do conteúdo. */
  overlay?: React.ReactNode;
}

export const PdfPageViewport: React.FC<PdfPageViewportProps> = ({
  title,
  currentPage,
  totalPages,
  zoom,
  pageWidth,
  colorMode,
  isUnavailable,
  isLoading,
  hasRenderedPdf,
  currentChunk,
  containerRef,
  canvasRef,
  onScroll,
  onReconnect,
  overlay,
}) => (
  <div
    ref={containerRef}
    data-testid="pdf-viewport"
    onScroll={onScroll}
    style={{
      flex: 1,
      minWidth: 0,
      overflowY: 'auto',
      // Com zoom acima da largura do leitor, rola na horizontal.
      overflowX: 'auto',
      padding: `24px ${READER_GUTTER}px`,
      display: 'flex',
      alignItems: 'flex-start',
      backgroundColor: '#0A0D15',
    }}
  >
    {isUnavailable ? (
      <PdfUnavailableState onReconnect={onReconnect} />
    ) : (
      <div
        data-testid="pdf-page-canvas"
        data-color-mode={colorMode}
        style={{
          width: `${pageWidth}px`,
          flexShrink: 0,
          margin: '0 auto',
          boxSizing: 'border-box',
          // Proporção aproximada de uma página A4 enquanto o conteúdo carrega.
          minHeight: `${Math.round(pageWidth * 1.414)}px`,
          backgroundColor: colorMode === 'dark' ? '#141A28' : '#FFFFFF',
          color: colorMode === 'dark' ? '#E2E8F0' : '#1E293B',
          boxShadow:
            colorMode === 'dark'
              ? '0 12px 40px rgba(0, 0, 0, 0.8), 0 0 20px rgba(165, 148, 255, 0.05)'
              : '0 12px 40px rgba(0, 0, 0, 0.3)',
          borderRadius: '10px',
          border:
            colorMode === 'dark' ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid #CBD5E1',
          padding: '4px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          transition:
            'background-color 0.2s ease, color 0.2s ease, width 0.15s ease, min-height 0.15s ease',
        }}
      >
        <div
          data-testid="pdf-page-content"
          style={{
            position: 'relative',
            alignSelf: 'stretch',
            flex: hasRenderedPdf ? undefined : 1,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {hasRenderedPdf ? (
            <canvas
              ref={canvasRef}
              data-testid="pdf-canvas"
              style={{
                display: 'block',
                margin: '0 auto',
                borderRadius: '4px',
                maxWidth: '100%',
                height: 'auto',
                filter: colorMode === 'dark' ? 'invert(1) hue-rotate(180deg)' : 'none',
              }}
            />
          ) : (
            <PdfTextPage
              title={title}
              currentPage={currentPage}
              totalPages={totalPages}
              zoom={zoom}
              colorMode={colorMode}
              isLoading={isLoading}
              content={currentChunk}
            />
          )}
          {overlay}
        </div>
      </div>
    )}
  </div>
);
