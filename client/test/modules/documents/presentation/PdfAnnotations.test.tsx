import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PdfViewer } from '@/modules/documents/presentation/PdfViewer';
import { AnnotationsProvider } from '@/modules/documents/presentation/providers/AnnotationsProvider';
import {
  createFakeAnnotationsRepository,
  sampleAnnotations,
} from '@/modules/documents/presentation/stories/annotation-fixtures';
import {
  MOCK_DOCUMENTS,
  mockLibraryService,
} from '@/modules/library/infrastructure/mock-library-repository';
import type { Document } from '@/core/domain/library';

// jsdom não implementa PointerEvent: sem isto, clientX/pointerId não chegam aos handlers.
if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  window.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent;
}

/** jsdom não faz layout: a página anotável mede 1000×1000 px. */
const PAGE = { left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000 };

describe('documents/presentation — anotações no PDF', () => {
  let document: Document;
  let rectSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    document = { ...JSON.parse(JSON.stringify(MOCK_DOCUMENTS[0])), lastReadPage: 1 };
    mockLibraryService.resetDocument(document.id);
    rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ ...PAGE, x: 0, y: 0, toJSON: () => PAGE } as DOMRect);
  });

  afterEach(() => rectSpy.mockRestore());

  function renderViewer(initial = sampleAnnotations(document.id, 1)) {
    const repository = createFakeAnnotationsRepository(initial);
    render(
      <AnnotationsProvider repository={repository}>
        <PdfViewer document={document} onBack={vi.fn()} initialPage={1} />
      </AnnotationsProvider>,
    );
    return repository;
  }

  const layer = () => screen.findByTestId('pdf-annotation-layer');
  const tool = (name: string) => screen.getByRole('button', { name });

  it('ao abrir, mostra as marcações, textos e traços salvos da página', async () => {
    const repository = renderViewer();
    const page = await layer();

    expect(await within(page).findByText('Resposta: 42')).toBeInTheDocument();
    expect(within(page).getByLabelText('Marcação')).toBeInTheDocument();
    expect(within(page).getByLabelText('Traço da caneta')).toBeInTheDocument();
    expect(repository.calls.list).toEqual([[document.id, 1]]);
  });

  it('marca uma área arrastando com a ferramenta Marcar', async () => {
    const repository = renderViewer([]);
    const page = await layer();

    fireEvent.click(tool('Marcar'));
    fireEvent.pointerDown(page, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(page, { clientX: 500, clientY: 150, pointerId: 1 });
    fireEvent.pointerUp(page, { clientX: 500, clientY: 150, pointerId: 1 });

    await waitFor(() =>
      expect(repository.calls.save).toEqual([
        {
          documentId: document.id,
          page: 1,
          kind: 'highlight',
          color: '#FACC15',
          data: { x: 0.1, y: 0.1, width: 0.4, height: 0.05 },
        },
      ]),
    );
    expect(await within(page).findByLabelText('Marcação')).toBeInTheDocument();
  });

  it('escreve no PDF com a ferramenta Escrever', async () => {
    const repository = renderViewer([]);
    const page = await layer();

    fireEvent.click(tool('Escrever'));
    fireEvent.click(screen.getByRole('button', { name: 'Cor azul' }));
    // Abre no clique (depois do foco do mousedown), como no navegador.
    fireEvent.pointerDown(page, { clientX: 200, clientY: 300, pointerId: 1 });
    fireEvent.click(page, { clientX: 200, clientY: 300 });
    const input = await screen.findByRole('textbox', { name: 'Texto da anotação' });
    fireEvent.change(input, { target: { value: 'x = 2' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() =>
      expect(repository.calls.save).toEqual([
        {
          documentId: document.id,
          page: 1,
          kind: 'text',
          color: '#2563EB',
          data: { x: 0.2, y: 0.3, text: 'x = 2' },
        },
      ]),
    );
    expect(await within(page).findByText('x = 2')).toBeInTheDocument();
  });

  it('desenha com a caneta', async () => {
    const repository = renderViewer([]);
    const page = await layer();

    fireEvent.click(tool('Caneta'));
    fireEvent.pointerDown(page, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(page, { clientX: 150, clientY: 120, pointerId: 1 });
    fireEvent.pointerMove(page, { clientX: 200, clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(page, { clientX: 200, clientY: 100, pointerId: 1 });

    await waitFor(() => expect(repository.calls.save).toHaveLength(1));
    expect(repository.calls.save[0]).toMatchObject({
      kind: 'ink',
      page: 1,
      data: {
        points: [
          [0.1, 0.1],
          [0.15, 0.12],
          [0.2, 0.1],
        ],
      },
    });
  });

  it('apaga uma anotação com a borracha', async () => {
    const repository = renderViewer();
    const page = await layer();
    await within(page).findByText('Resposta: 42');

    fireEvent.click(tool('Borracha'));
    fireEvent.click(within(page).getByLabelText('Texto: Resposta: 42'));

    await waitFor(() => expect(repository.calls.remove).toEqual(['a-text']));
    await waitFor(() => expect(within(page).queryByText('Resposta: 42')).toBeNull());
  });

  it('edita um texto existente com a ferramenta Escrever', async () => {
    const repository = renderViewer();
    const page = await layer();
    await within(page).findByText('Resposta: 42');

    fireEvent.click(tool('Escrever'));
    fireEvent.click(within(page).getByLabelText('Texto: Resposta: 42'));
    const input = await screen.findByRole('textbox', { name: 'Texto da anotação' });
    expect(input).toHaveValue('Resposta: 42');
    fireEvent.change(input, { target: { value: 'Resposta: 43' } });
    fireEvent.blur(input);

    await waitFor(() =>
      expect(repository.calls.save).toEqual([
        expect.objectContaining({
          id: 'a-text',
          kind: 'text',
          data: { x: 0.1, y: 0.3, text: 'Resposta: 43' },
        }),
      ]),
    );
  });

  it('cada página tem as suas anotações', async () => {
    const repository = renderViewer();
    await layer();

    fireEvent.click(screen.getByRole('button', { name: /próxima página/i }));

    await waitFor(() => expect(repository.calls.list).toContainEqual([document.id, 2]));
    await waitFor(() => expect(screen.queryByText('Resposta: 42')).toBeNull());
  });

  it('sem o núcleo, o leitor abre sem as ferramentas de anotação', () => {
    render(<PdfViewer document={document} onBack={vi.fn()} />);

    expect(screen.queryByRole('toolbar', { name: 'Ferramentas de anotação' })).toBeNull();
  });
});
