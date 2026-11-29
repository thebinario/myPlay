import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { VideoPlayerView } from '@/modules/player/presentation/views/VideoPlayerView';
import { LessonAudioProvider } from '@/modules/audio/presentation/providers/LessonAudioProvider';
import { createFakeLessonAudioRepository } from '@/modules/audio/presentation/stories/audio-fixtures';
import {
  MOCK_COURSES,
  mockLibraryService,
} from '@/modules/library/infrastructure/mock-library-repository';
import type { Course } from '@/core/domain/library';

describe('player — áudios do módulo abaixo do vídeo', () => {
  let course: Course;

  beforeEach(() => {
    course = JSON.parse(JSON.stringify(MOCK_COURSES[0]));
    mockLibraryService.resetCourse(course.id);
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('mostra os áudios da aula atual logo abaixo do player', async () => {
    const repository = createFakeLessonAudioRepository();
    const lessonId = course.modules[0].lessons[0].id;
    render(
      <LessonAudioProvider repository={repository}>
        <VideoPlayerView course={course} initialLessonId={lessonId} onBack={vi.fn()} />
      </LessonAudioProvider>,
    );

    const section = await screen.findByRole('region', { name: 'Áudios da aula' });
    const video = screen.getByTestId('player-video');
    expect(video.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('player-stage')).toContainElement(section);
    expect(repository.calls.list).toEqual([lessonId]);
  });

  it('sem núcleo (demonstração), não há seção de áudios', async () => {
    render(
      <VideoPlayerView
        course={course}
        initialLessonId={course.modules[0].lessons[0].id}
        onBack={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('player-video')).toBeInTheDocument());
    expect(screen.queryByRole('region', { name: 'Áudios da aula' })).toBeNull();
  });
});
