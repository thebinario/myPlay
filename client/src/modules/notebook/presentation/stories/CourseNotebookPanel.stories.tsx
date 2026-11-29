import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CourseNotebookPanel } from '@/modules/notebook/presentation/components/CourseNotebookPanel';
import { NotebookProvider } from '@/modules/notebook/presentation/providers/NotebookProvider';
import {
  createFakeNotebookRepository,
  sampleMethodology,
  sampleNotes,
  type FakeNotebookState,
} from './notebook-fixtures';

interface StoryArgs extends FakeNotebookState {
  tab?: 'Metodologia' | 'Notas';
}

const meta: Meta<StoryArgs> = {
  title: 'Notebook/CourseNotebookPanel',
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <div style={{ backgroundColor: '#0D111B', height: '100vh', display: 'flex' }}>
      <div style={{ flex: 1 }} />
      <div style={{ width: '360px' }}>
        <NotebookProvider repository={createFakeNotebookRepository(args)}>
          <CourseNotebookPanel courseId="course-web" autosaveDelayMs={300} />
        </NotebookProvider>
      </div>
    </div>
  ),
  args: { methodology: sampleMethodology, notes: sampleNotes },
};

export default meta;
type Story = StoryObj<StoryArgs>;

/** Checklist da metodologia do curso, com itens feitos e pendentes. */
export const Methodology: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole('list', { name: 'Metodologia do curso' });
    await expect(
      within(list).getByRole('checkbox', { name: 'Assistir a aula sem pausar' }),
    ).toBeChecked();
  },
};

/** Curso sem metodologia: convite para adicionar o primeiro passo. */
export const MethodologyEmpty: Story = {
  args: { methodology: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/Nenhum item ainda/)).toBeInTheDocument();
  },
};

/** Adiciona um item e marca outro. */
export const MethodologyAddAndCheck: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('list', { name: 'Metodologia do curso' });
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Novo item da metodologia' }),
      'Revisar no fim do módulo',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Adicionar item' }));
    await expect(
      await canvas.findByRole('checkbox', { name: 'Revisar no fim do módulo' }),
    ).toBeInTheDocument();

    const lab = canvas.getByRole('checkbox', { name: 'Refazer o lab da aula no Hack The Box' });
    await userEvent.click(lab);
    await waitFor(() =>
      expect(
        canvas.getByRole('checkbox', { name: 'Refazer o lab da aula no Hack The Box' }),
      ).toBeChecked(),
    );
  },
};

/** Edição inline de um item (Enter salva, Esc cancela). */
export const MethodologyEditing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('list', { name: 'Metodologia do curso' });
    await userEvent.click(
      canvas.getByRole('button', { name: 'Editar: Assistir a aula sem pausar' }),
    );
    await expect(canvas.getByRole('textbox', { name: 'Editar item da metodologia' })).toHaveValue(
      'Assistir a aula sem pausar',
    );
  },
};

/** Aba Notas: editor de Markdown salvo em notas.md na pasta do curso. */
export const NotesEditing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'Notas' }));
    await expect(await canvas.findByRole('textbox', { name: 'Notas em Markdown' })).toHaveValue(
      sampleNotes,
    );
    await expect(canvas.getByText('Salvo em notas.md na pasta do curso')).toBeInTheDocument();
  },
};

/** Pré-visualização do Markdown (títulos, código, listas de tarefas, citação). */
export const NotesPreview: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'Notas' }));
    await canvas.findByRole('textbox', { name: 'Notas em Markdown' });
    await userEvent.click(canvas.getByRole('button', { name: 'Visualizar' }));
    await expect(canvas.getByRole('heading', { name: 'Web Hacking' })).toBeInTheDocument();
  },
};

/** Digitando: "Alterações não salvas" até o salvamento automático. */
export const NotesAutosave: Story = {
  args: { notes: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'Notas' }));
    const editor = await canvas.findByRole('textbox', { name: 'Notas em Markdown' });
    await userEvent.type(editor, '# Minhas notas');
    await expect(
      await canvas.findByText('Salvo em notas.md na pasta do curso', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
  },
};

/** Curso sem pasta acessível (manual ou disco desconectado). */
export const NotesUnavailable: Story = {
  args: { notesAvailable: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'Notas' }));
    await expect(await canvas.findByText(/não tem uma pasta acessível/)).toBeInTheDocument();
  },
};
