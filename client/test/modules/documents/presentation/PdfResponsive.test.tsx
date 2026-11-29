import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { PdfViewer } from '@/modules/documents/presentation/PdfViewer';
import {
  MOCK_DOCUMENTS,
  mockLibraryService,
} from '@/modules/library/infrastructure/mock-library-repository';

/** Largura medida do leitor (jsdom não faz layout). */
function stubReaderWidth(width: number) {
  return vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.dataset.testid === 'pdf-viewport' ? width : 0;
  });
}

describe('documents/presentation — PDF responsivo', () => {
  afterEach(() => vi.restoreAllMocks());

  function renderViewer() {
    const document = { ...MOCK_DOCUMENTS[0], lastReadPage: 1 };
    mockLibraryService.resetDocument(document.id);
    render(<PdfViewer document={document} onBack={vi.fn()} initialPage={1} />);
    return screen.getByTestId('pdf-page-canvas');
  }

  it('ajusta a página à largura do leitor (ex.: caderno ao lado da aula)', () => {
    stubReaderWidth(400);
    const page = renderViewer();

    // 400px menos as margens laterais do leitor (2 × 12px).
    expect(page.style.width).toBe('376px');
  });

  it('acompanha o redimensionamento do leitor', () => {
    const width = stubReaderWidth(400);
    const page = renderViewer();

    width.mockImplementation(function (this: HTMLElement) {
      return this.dataset.testid === 'pdf-viewport' ? 824 : 0;
    });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(page.style.width).toBe('800px');
  });
});
