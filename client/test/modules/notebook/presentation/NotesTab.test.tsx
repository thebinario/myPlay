import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NotebookProvider } from '@/modules/notebook/presentation/providers/NotebookProvider';
import {
  CourseNotebookPanel,
  type CourseNotebookPanelProps,
} from '@/modules/notebook/presentation/components/CourseNotebookPanel';
import {
  createFakeNotebookRepository,
  sampleHistory,
  samplePngBase64,
  type FakeNotebookState,
} from '@/modules/notebook/presentation/stories/notebook-fixtures';

const lesson = { id: 'les-1', title: 'XSS refletido' };

function renderPanel(state: FakeNotebookState = {}, props: Partial<CourseNotebookPanelProps> = {}) {
  const repository = createFakeNotebookRepository(state);
  const captureFrame = vi.fn(async () => ({ pngBase64: samplePngBase64, positionSeconds: 312 }));
  const renderDocument = vi.fn((documentId: string, close: () => void) => (
    <div>
      <p>Leitor de {documentId}</p>
      <button type="button" onClick={close}>
        Fechar leitor
      </button>
    </div>
  ));
  const onToggleExpanded = vi.fn();
  const view = (extra: Partial<CourseNotebookPanelProps> = {}) => (
    <NotebookProvider repository={repository}>
      <CourseNotebookPanel
        courseId="course-web"
        lesson={lesson}
        captureFrame={captureFrame}
        moduleDocuments={[{ id: 'doc-1', title: 'Lista de exercícios' }]}
        renderDocument={renderDocument}
        expanded={false}
        onToggleExpanded={onToggleExpanded}
        autosaveDelayMs={20}
        {...props}
        {...extra}
      />
    </NotebookProvider>
  );
  const utils = render(view());
  return { repository, captureFrame, renderDocument, onToggleExpanded, view, ...utils };
}

const lessonEditor = () => screen.findByRole('textbox', { name: 'Anotações da aula' });

describe('notebook/presentation — anotações da aula (aba Notas)', () => {
  it('não existe aba Aula: abre em Notas com a nota da aula atual', async () => {
    renderPanel({ lessonNotes: { 'les-1': '- payload no parâmetro `q`' } });

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Metodologia',
      'Notas',
      'PDFs',
    ]);
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Esta aula' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await lessonEditor()).toHaveValue('- payload no parâmetro `q`');
    expect(screen.getByText('XSS refletido')).toBeInTheDocument();
  });

  it('salva a nota da aula automaticamente', async () => {
    const { repository } = renderPanel();

    fireEvent.change(await lessonEditor(), { target: { value: 'nota nova' } });

    await waitFor(() => expect(repository.calls.saveLessonNote).toEqual([['les-1', 'nota nova']]));
  });

  it('ao trocar de aula, mostra a nota da nova aula', async () => {
    const { rerender, view } = renderPanel({
      lessonNotes: { 'les-1': 'nota 1', 'les-2': 'nota 2' },
    });
    expect(await lessonEditor()).toHaveValue('nota 1');

    rerender(view({ lesson: { id: 'les-2', title: 'XSS armazenado' } }));

    await waitFor(async () => expect(await lessonEditor()).toHaveValue('nota 2'));
  });

  it('as notas do curso (notas.md) também ficam na aba Notas', async () => {
    renderPanel({ notes: '# Web Hacking' });
    await lessonEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Curso' }));

    expect(await screen.findByRole('textbox', { name: 'Notas em Markdown' })).toHaveValue(
      '# Web Hacking',
    );
    expect(screen.queryByRole('textbox', { name: 'Anotações da aula' })).toBeNull();
  });

  it('o histórico mostra as notas das outras aulas do curso', async () => {
    const { repository } = renderPanel({ history: sampleHistory });

    fireEvent.click(screen.getByRole('button', { name: 'Histórico' }));

    const list = await screen.findByRole('list', { name: 'Notas de outras aulas' });
    expect(within(list).getByText('Introdução ao Burp Suite')).toBeInTheDocument();
    expect(within(list).getByText('Repeater e Intruder')).toBeInTheDocument();
    expect(repository.calls.history).toEqual([['course-web', 'les-1']]);
  });

  it('salva a captura da aula na pasta do curso e a referencia na nota', async () => {
    const { repository, captureFrame } = renderPanel({ lessonNotes: { 'les-1': 'antes' } });
    await lessonEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar captura na pasta do curso' }));

    await waitFor(() => expect(repository.calls.captures).toEqual([['les-1', 312]]));
    expect(captureFrame).toHaveBeenCalled();
    expect(
      await screen.findByText(/Captura salva em capturas\/Aula - captura 1\.png/),
    ).toBeInTheDocument();
    expect(await lessonEditor()).toHaveValue(
      'antes\n\n![Captura 05:12](<capturas/Aula - captura 1.png>)\n',
    );
    await waitFor(() =>
      expect(repository.calls.saveLessonNote.at(-1)).toEqual([
        'les-1',
        'antes\n\n![Captura 05:12](<capturas/Aula - captura 1.png>)\n',
      ]),
    );
  });

  it('copia a captura para a área de transferência', async () => {
    const { repository } = renderPanel();
    await lessonEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Copiar captura' }));

    await waitFor(() => expect(repository.calls.copies).toEqual([samplePngBase64]));
    expect(
      await screen.findByText('Captura copiada para a área de transferência'),
    ).toBeInTheDocument();
    expect(repository.calls.captures).toEqual([]);
  });

  it('a aba PDFs abre o PDF do módulo dentro da própria aba', async () => {
    const { renderDocument, onToggleExpanded } = renderPanel();

    fireEvent.click(screen.getByRole('tab', { name: 'PDFs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Lista de exercícios' }));

    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Leitor de doc-1')).toBeInTheDocument();
    expect(renderDocument).toHaveBeenCalledWith('doc-1', expect.any(Function));
    // Ler o PDF ao lado da aula: o caderno expande ao abrir.
    expect(onToggleExpanded).toHaveBeenCalledTimes(1);
  });

  it('o PDF continua aberto ao trocar de aba e fecha de volta para a lista', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('tab', { name: 'PDFs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Lista de exercícios' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Notas' }));
    await lessonEditor();
    fireEvent.click(screen.getByRole('tab', { name: 'PDFs' }));
    expect(screen.getByText('Leitor de doc-1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar leitor' }));
    expect(screen.queryByText('Leitor de doc-1')).toBeNull();
    expect(screen.getByRole('button', { name: 'Abrir Lista de exercícios' })).toBeInTheDocument();
  });

  it('já expandido, abrir um PDF não recolhe o caderno', () => {
    const { onToggleExpanded } = renderPanel({}, { expanded: true });

    fireEvent.click(screen.getByRole('tab', { name: 'PDFs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Lista de exercícios' }));

    expect(onToggleExpanded).not.toHaveBeenCalled();
  });

  it('expande o caderno ao lado da aula', () => {
    const { onToggleExpanded } = renderPanel();

    const toggle = screen.getByRole('button', { name: 'Expandir o caderno' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);

    expect(onToggleExpanded).toHaveBeenCalled();
  });
});
