import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NotebookProvider } from '@/modules/notebook/presentation/providers/NotebookProvider';
import { CourseNotebookPanel } from '@/modules/notebook/presentation/components/CourseNotebookPanel';
import {
  createFakeNotebookRepository,
  sampleMethodology,
  sampleNotes,
  type FakeNotebookState,
} from '@/modules/notebook/presentation/stories/notebook-fixtures';

function renderPanel(state: FakeNotebookState = {}) {
  const repository = createFakeNotebookRepository(state);
  render(
    <NotebookProvider repository={repository}>
      <CourseNotebookPanel courseId="course-web" autosaveDelayMs={20} />
    </NotebookProvider>,
  );
  return repository;
}

const checklist = () => screen.findByRole('list', { name: 'Metodologia do curso' });

describe('notebook/presentation — CourseNotebookPanel', () => {
  it('abre na aba Metodologia e alterna para Notas', async () => {
    renderPanel({ methodology: sampleMethodology, notes: sampleNotes });

    expect(screen.getByRole('tab', { name: 'Metodologia' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await checklist()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Notas' }));
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('textbox', { name: 'Notas em Markdown' })).toHaveValue(
      sampleNotes,
    );
  });

  it('marca um item da metodologia pelo núcleo', async () => {
    const repository = renderPanel({ methodology: sampleMethodology });
    const list = await checklist();

    fireEvent.click(
      within(list).getByRole('checkbox', { name: 'Refazer o lab da aula no Hack The Box' }),
    );

    await waitFor(() => expect(repository.calls.update).toEqual([{ itemId: 'm2', done: true }]));
    await waitFor(() =>
      expect(
        within(list).getByRole('checkbox', { name: 'Refazer o lab da aula no Hack The Box' }),
      ).toBeChecked(),
    );
  });

  it('adiciona um novo item', async () => {
    const repository = renderPanel({ methodology: sampleMethodology });
    await checklist();

    fireEvent.change(screen.getByRole('textbox', { name: 'Novo item da metodologia' }), {
      target: { value: 'Revisar as notas no fim do módulo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar item' }));

    await waitFor(() =>
      expect(repository.calls.add).toEqual([['course-web', 'Revisar as notas no fim do módulo']]),
    );
    expect(
      await screen.findByRole('checkbox', { name: 'Revisar as notas no fim do módulo' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Novo item da metodologia' })).toHaveValue('');
  });

  it('edita e remove um item', async () => {
    const repository = renderPanel({ methodology: sampleMethodology });
    const list = await checklist();

    fireEvent.click(
      within(list).getByRole('button', { name: 'Editar: Assistir a aula sem pausar' }),
    );
    const input = within(list).getByRole('textbox', { name: 'Editar item da metodologia' });
    fireEvent.change(input, { target: { value: 'Assistir a aula duas vezes' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() =>
      expect(repository.calls.update).toEqual([
        { itemId: 'm1', text: 'Assistir a aula duas vezes' },
      ]),
    );
    expect(
      await within(list).findByRole('checkbox', { name: 'Assistir a aula duas vezes' }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(list).getByRole('button', { name: 'Remover: Anotar comandos e payloads em notas.md' }),
    );
    await waitFor(() => expect(repository.calls.remove).toEqual(['m3']));
    await waitFor(() =>
      expect(within(list).queryByText('Anotar comandos e payloads em notas.md')).toBeNull(),
    );
  });

  it('salva as notas em Markdown automaticamente na pasta do curso', async () => {
    const repository = renderPanel({ notes: null });
    fireEvent.click(screen.getByRole('tab', { name: 'Notas' }));
    const editor = await screen.findByRole('textbox', { name: 'Notas em Markdown' });

    fireEvent.change(editor, { target: { value: '# Minhas notas' } });

    await waitFor(() =>
      expect(repository.calls.saveNotes).toEqual([['course-web', '# Minhas notas']]),
    );
    expect(await screen.findByText(/Salvo em notas\.md/)).toBeInTheDocument();
  });

  it('mostra a pré-visualização do Markdown', async () => {
    renderPanel({ notes: sampleNotes });
    fireEvent.click(screen.getByRole('tab', { name: 'Notas' }));
    await screen.findByRole('textbox', { name: 'Notas em Markdown' });

    fireEvent.click(screen.getByRole('button', { name: 'Visualizar' }));

    expect(screen.getByRole('heading', { name: 'Web Hacking' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recon' })).toBeInTheDocument();
  });

  it('avisa quando o curso não tem pasta para as notas', async () => {
    renderPanel({ notesAvailable: false });
    fireEvent.click(screen.getByRole('tab', { name: 'Notas' }));

    expect(await screen.findByText(/não tem uma pasta acessível/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Notas em Markdown' })).toBeNull();
  });
});
