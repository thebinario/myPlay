import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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
import type { Course } from '@/core/domain/library';

describe('player — caderno do curso ao lado da aula', () => {
  let course: Course;

  beforeEach(() => {
    course = JSON.parse(JSON.stringify(MOCK_COURSES[0]));
    mockLibraryService.resetCourse(course.id);
  });

  function renderPlayer(withNotebook: boolean) {
    const methodology = sampleMethodology.map((item) => ({ ...item, courseId: course.id }));
    const view = (
      <VideoPlayerView
        course={course}
        initialLessonId={course.modules[0].lessons[0].id}
        onBack={vi.fn()}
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
    expect(screen.getByRole('tab', { name: 'Metodologia' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Notas' })).toBeInTheDocument();
    expect(await screen.findByText('Assistir a aula sem pausar')).toBeInTheDocument();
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
