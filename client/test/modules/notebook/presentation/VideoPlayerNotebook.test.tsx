import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { VideoPlayerView } from '@/modules/player/presentation/views/VideoPlayerView';
import { NotebookProvider } from '@/modules/notebook/presentation/providers/NotebookProvider';
import {
  createFakeNotebookRepository,
  sampleMethodology,
} from '@/modules/notebook/presentation/stories/notebook-fixtures';
import {
  MOCK_COURSES,
  mockLibraryService,
} from '@/modules/library/infrastructure/mock-library-repository';
import type { Course, Document } from '@/core/domain/library';

describe('player — caderno do curso ao lado da aula', () => {
  let course: Course;

  beforeEach(() => {
    course = JSON.parse(JSON.stringify(MOCK_COURSES[0]));
    mockLibraryService.resetCourse(course.id);
  });

  function renderPlayer(
    withNotebook: boolean,
    renderDocument?: (document: Document, close: () => void) => React.ReactNode,
  ) {
    const methodology = sampleMethodology.map((item) => ({ ...item, courseId: course.id }));
    const view = (
      <VideoPlayerView
        course={course}
        initialLessonId={course.modules[0].lessons[0].id}
        onBack={vi.fn()}
        renderDocument={renderDocument}
      />
    );
    render(
      withNotebook ? (
        <NotebookProvider repository={createFakeNotebookRepository({ methodology })}>
          {view}
        </NotebookProvider>
      ) : (
        view
      ),
    );
  }

  it('mostra o caderno do curso (Metodologia | Notas) ao lado da aula', async () => {
    renderPlayer(true);

    expect(screen.getByRole('complementary', { name: 'Caderno do curso' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Aula' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('textbox', { name: 'Anotações da aula' })).toBeInTheDocument();
    expect(
      screen.getByText(course.modules[0].lessons[0].title, { selector: 'span' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Metodologia' }));
    expect(await screen.findByText('Assistir a aula sem pausar')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Notas' })).toBeInTheDocument();
  });

  it('a aba PDFs abre o PDF do módulo no caderno, junto com a aula', () => {
    const renderDocument = vi.fn((document: Document) => <p>Leitor: {document.title}</p>);
    course.modules[0].documents = [
      {
        ...(MOCK_COURSES[0].modules[0].documents?.[0] ?? {}),
        id: 'doc-ex',
        title: 'Exercícios',
      } as never,
    ];
    renderPlayer(true, renderDocument);

    fireEvent.click(screen.getByRole('tab', { name: 'PDFs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Exercícios' }));

    const notebook = screen.getByRole('complementary', { name: 'Caderno do curso' });
    expect(within(notebook).getByText('Leitor: Exercícios')).toBeInTheDocument();
    expect(renderDocument.mock.calls[0][0]).toMatchObject({ id: 'doc-ex', title: 'Exercícios' });
    // A aula continua na tela, ao lado do PDF.
    expect(screen.getByTestId('player-video')).toBeInTheDocument();
  });

  it('expande o caderno ao lado da aula', () => {
    renderPlayer(true);
    const panel = () => screen.getByRole('complementary', { name: 'Caderno do curso' });
    const narrow = panel().parentElement!.style.width;

    fireEvent.click(screen.getByRole('button', { name: 'Expandir o caderno' }));

    expect(screen.getByRole('button', { name: 'Expandir o caderno' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(panel().parentElement!.style.width).not.toBe(narrow);
  });

  it('oculta e reabre o caderno pelo botão do cabeçalho', () => {
    renderPlayer(true);
    const toggle = screen.getByRole('button', { name: 'Caderno' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(toggle);
    expect(screen.queryByRole('complementary', { name: 'Caderno do curso' })).toBeNull();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(screen.getByRole('complementary', { name: 'Caderno do curso' })).toBeInTheDocument();
  });

  it('sem o núcleo (web), não mostra o caderno', () => {
    renderPlayer(false);

    expect(screen.queryByRole('button', { name: 'Caderno' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Caderno do curso' })).toBeNull();
  });
});
