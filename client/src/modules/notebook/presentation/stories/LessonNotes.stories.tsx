import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CourseNotebookPanel } from '@/modules/notebook/presentation/components/CourseNotebookPanel';
import { NotebookProvider } from '@/modules/notebook/presentation/providers/NotebookProvider';
import {
  createFakeNotebookRepository,
  sampleHistory,
  sampleMethodology,
  sampleNotes,
  samplePngBase64,
  type FakeNotebookState,
} from './notebook-fixtures';
import { MOCK_DOCUMENTS } from '@/modules/library/infrastructure/mock-library-repository';
import { PdfViewer } from '@/modules/documents/presentation/PdfViewer';
import { AnnotationsProvider } from '@/modules/documents/presentation/providers/AnnotationsProvider';
import {
  createFakeAnnotationsRepository,
  sampleAnnotations,
} from '@/modules/documents/presentation/stories/annotation-fixtures';

/** PDFs do módulo: documentos de exemplo com arquivo real em public/media/docs. */
const moduleDocuments = MOCK_DOCUMENTS.slice(0, 2).map((document, index) => ({
  ...document,
  title: index === 0 ? 'Lista de exercícios — XSS.pdf' : 'Cheat sheet de payloads.pdf',
  lastReadPage: 1,
}));

const lesson = { id: 'les-1', title: 'XSS refletido no parâmetro de busca' };

interface StoryArgs extends FakeNotebookState {
  startExpanded?: boolean;
  noCapture?: boolean;
}

function Panel({ startExpanded = false, noCapture, ...state }: StoryArgs) {
  const [repository] = useState(() => createFakeNotebookRepository(state));
  const [annotations] = useState(() =>
    createFakeAnnotationsRepository(sampleAnnotations(moduleDocuments[0].id, 1)),
  );
  const [expanded, setExpanded] = useState(startExpanded);
  return (
    <div style={{ backgroundColor: '#0D111B', height: '100vh', display: 'flex' }}>
      <div style={{ flex: 1 }} />
      <div style={{ width: expanded ? '60vw' : '380px', transition: 'width 0.2s ease' }}>
        <NotebookProvider repository={repository}>
          <CourseNotebookPanel
            courseId="course-web"
            lesson={lesson}
            captureFrame={
              noCapture
                ? undefined
                : async () => ({ pngBase64: samplePngBase64, positionSeconds: 312 })
            }
            moduleDocuments={moduleDocuments.map(({ id, title }) => ({ id, title }))}
            renderDocument={(documentId, onClose) => (
              <AnnotationsProvider repository={annotations}>
                <PdfViewer
                  document={moduleDocuments.find((document) => document.id === documentId)!}
                  onBack={onClose}
                  initialPage={1}
                />
              </AnnotationsProvider>
            )}
            expanded={expanded}
            onToggleExpanded={() => setExpanded((value) => !value)}
            autosaveDelayMs={300}
          />
        </NotebookProvider>
      </div>
    </div>
  );
}

const meta: Meta<StoryArgs> = {
  title: 'Notebook/LessonNotes',
  parameters: { layout: 'fullscreen' },
  render: (args) => <Panel {...args} />,
  args: {
    methodology: sampleMethodology,
    notes: sampleNotes,
    lessonNotes: {
      'les-1': '- O parâmetro `q` volta sem escape\n- Payload: `<svg onload=alert(1)>`',
    },
    history: sampleHistory,
  },
};

export default meta;
type Story = StoryObj<StoryArgs>;

/** Aba Notas › Esta aula: a nota da aula atual, com as ações de captura. */
export const CurrentLesson: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('tab', { name: 'Aula' })).toBeNull();
    await expect(canvas.getByRole('tab', { name: 'Notas' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(await canvas.findByRole('textbox', { name: 'Anotações da aula' })).toHaveValue(
      '- O parâmetro `q` volta sem escape\n- Payload: `<svg onload=alert(1)>`',
    );
  },
};

/** Aula sem nota ainda. */
export const EmptyLesson: Story = {
  args: { lessonNotes: {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText('Nenhuma nota nesta aula')).toBeInTheDocument();
  },
};

/** Notas › Curso: o notas.md da pasta do curso, na mesma aba. */
export const CourseNotes: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('textbox', { name: 'Anotações da aula' });
    await userEvent.click(canvas.getByRole('button', { name: 'Curso' }));
    await expect(
      await canvas.findByRole('textbox', { name: 'Notas em Markdown' }),
    ).toBeInTheDocument();
  },
};

/** Notas › Curso visualizado: as seções das aulas aparecem sem os marcadores. */
export const CourseNotesWithLessonSections: Story = {
  args: {
    notes: [
      '# Web Hacking',
      '',
      '### XSS refletido no parâmetro de busca',
      '<!-- midoteca:aula:les-1 -->',
      '- O parâmetro `q` volta sem escape',
      '<!-- /midoteca:aula:les-1 -->',
      '',
    ].join('\n'),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('textbox', { name: 'Anotações da aula' });
    await userEvent.click(canvas.getByRole('button', { name: 'Curso' }));
    await canvas.findByRole('textbox', { name: 'Notas em Markdown' });
    await userEvent.click(canvas.getByRole('button', { name: 'Visualizar' }));
    await expect(
      await canvas.findByRole('heading', { name: 'XSS refletido no parâmetro de busca' }),
    ).toBeInTheDocument();
    await expect(canvasElement.textContent).not.toContain('midoteca:aula');
  },
};

/** Histórico: as notas das outras aulas do curso, na ordem do curso. */
export const History: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Histórico' }));
    const list = await canvas.findByRole('list', { name: 'Notas de outras aulas' });
    await expect(within(list).getByText('Introdução ao Burp Suite')).toBeInTheDocument();
  },
};

/** Histórico vazio. */
export const HistoryEmpty: Story = {
  args: { history: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Histórico' }));
    await expect(await canvas.findByText(/Nenhuma outra aula/)).toBeInTheDocument();
  },
};

/** Captura salva em capturas/ na pasta do curso e referenciada na nota. */
export const CaptureSaved: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Anotações da aula' });
    await userEvent.click(canvas.getByRole('button', { name: 'Salvar captura na pasta do curso' }));
    await expect(await canvas.findByText(/Captura salva em capturas\//)).toBeInTheDocument();
    await waitFor(() =>
      expect((editor as HTMLTextAreaElement).value).toContain('![Captura 05:12]'),
    );
  },
};

/** Captura copiada para a área de transferência. */
export const CaptureCopied: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('textbox', { name: 'Anotações da aula' });
    await userEvent.click(canvas.getByRole('button', { name: 'Copiar captura' }));
    await expect(
      await canvas.findByText('Captura copiada para a área de transferência'),
    ).toBeInTheDocument();
  },
};

/** Aba PDFs: a lista dos PDFs do módulo da aula. */
export const ModulePdfs: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'PDFs' }));
    await expect(
      canvas.getByRole('button', { name: 'Abrir Lista de exercícios — XSS.pdf' }),
    ).toBeInTheDocument();
  },
};

/** PDF aberto dentro da aba, ao lado da aula, com as ferramentas de anotação. */
export const ModulePdfOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('tab', { name: 'PDFs' }));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Abrir Lista de exercícios — XSS.pdf' }),
    );
    const panel = canvas.getByRole('tabpanel');
    await expect(
      within(panel).getByRole('toolbar', { name: 'Ferramentas de anotação' }),
    ).toBeInTheDocument();
    await expect(
      await within(panel).findByText('Resposta: 42', undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Expandir o caderno' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(within(panel).getByRole('button', { name: 'Voltar da leitura' }));
    await expect(
      canvas.getByRole('button', { name: 'Abrir Lista de exercícios — XSS.pdf' }),
    ).toBeInTheDocument();
  },
};

/** Caderno expandido ao lado da aula. */
export const Expanded: Story = {
  args: { startExpanded: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Expandir o caderno' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  },
};
