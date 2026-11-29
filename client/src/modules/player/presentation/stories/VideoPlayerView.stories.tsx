import type { Meta, StoryObj } from '@storybook/react';
import { within, userEvent, expect, waitFor, fireEvent } from 'storybook/test';
import { VideoPlayerView } from '@/modules/player/presentation/views/VideoPlayerView';
import { Course } from '@/core/domain/library';
import { SubtitlesProvider } from '@/modules/player/presentation/providers/SubtitlesProvider';
import { NotebookProvider } from '@/modules/notebook/presentation/providers/NotebookProvider';
import {
  createFakeNotebookRepository,
  sampleMethodology,
  sampleNotes,
} from '@/modules/notebook/presentation/stories/notebook-fixtures';
import { LessonAudioProvider } from '@/modules/audio/presentation/providers/LessonAudioProvider';
import { createFakeLessonAudioRepository } from '@/modules/audio/presentation/stories/audio-fixtures';

const mockCourse: Course = {
  id: 'course-react-desktop',
  type: 'course',
  title: 'Arquitetura Desktop Moderna com Tauri & React',
  description:
    'Aprenda a construir aplicativos desktop de alta performance utilizando React, TypeScript, Rust e Tauri com TDD e design minimalista.',
  category: 'Desenvolvimento',
  coverUrl:
    'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&auto=format&fit=crop&q=80',
  totalDuration: 3548,
  progress: 45,
  tags: ['React', 'Tauri', 'TypeScript', 'Desktop'],
  createdAt: '2026-02-10T10:00:00Z',
  modules: [
    {
      id: 'mod-1',
      courseId: 'course-react-desktop',
      title: 'Módulo 1: Fundamentos e Arquitetura',
      order: 1,
      lessons: [
        {
          id: 'les-1-1',
          moduleId: 'mod-1',
          title: '1.1 Visão Geral e Comparação com Electron',
          duration: 596,
          completed: true,
          videoUrl: '/media/videos/big-buck-bunny.mp4',
          order: 1,
          lastPlaybackPosition: 120,
          subtitles: [
            {
              id: 'sub-pt',
              label: 'Português (Brasil)',
              language: 'pt-BR',
              isDefault: true,
              content: 'Nesta aula discutiremos Tauri vs Electron.',
            },
            {
              id: 'sub-en',
              label: 'English',
              language: 'en',
              content: 'In this lesson we compare Tauri with Electron.',
            },
          ],
          materials: [],
        },
      ],
    },
  ],
};

const unavailableCourse: Course = {
  ...mockCourse,
  id: 'course-unavailable',
  title: 'Curso com aula indisponível',
  modules: mockCourse.modules.map((module) => ({
    ...module,
    lessons: module.lessons.map((lesson) => ({ ...lesson, isUnavailable: true })),
  })),
};

// Aula cuja posição de retomada já é o fim → inicia no estado "ended".
const endedCourse: Course = {
  ...mockCourse,
  id: 'course-ended',
  title: 'Curso com aula finalizada',
  modules: mockCourse.modules.map((module) => ({
    ...module,
    lessons: module.lessons.map((lesson) => ({
      ...lesson,
      completed: false,
      watchedRatio: 0.05,
      lastPlaybackPosition: lesson.duration,
    })),
  })),
};

/** Aula que chegou ao fim e que o backend confirmou como assistida (≥ 90%). */
const endedWatchedCourse: Course = {
  ...endedCourse,
  id: 'course-ended-watched',
  modules: endedCourse.modules.map((module) => ({
    ...module,
    lessons: module.lessons.map((lesson) => ({
      ...lesson,
      completed: true,
      completionSource: 'watched' as const,
      watchedRatio: 0.96,
    })),
  })),
};

const mockInitialLessonId = 'les-1-1';

function getVideo(testId: string): HTMLVideoElement {
  const el = document.querySelector(`[data-testid="${testId}"]`);
  if (!el) throw new Error(`Elemento de vídeo "${testId}" não encontrado.`);
  return el as HTMLVideoElement;
}

const meta: Meta<typeof VideoPlayerView> = {
  title: 'Player/VideoPlayerView',
  component: VideoPlayerView,
  tags: ['autodocs'],
  parameters: {
    controls: { sortBy: ['required', 'default'] },
    background: { default: '#0D111B' },
  },
  argTypes: {
    course: { control: false },
    initialLessonId: { control: { type: 'text' } },
    onBack: { action: 'back' },
    controlsAutoHideDelayMs: { control: { type: 'number' } },
  },
};

export default meta;
type Story = StoryObj<typeof VideoPlayerView>;

const baseArgs = {
  course: mockCourse,
  initialLessonId: mockInitialLessonId,
  onBack: () => {},
};

/** Mídia carregada e pronta (pausada na posição de retomada). */
export const Ready: Story = {
  args: { ...baseArgs },
};

/** Carregando a mídia (fase inicial do ciclo). */
export const Loading: Story = {
  args: { ...baseArgs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const video = getVideo('player-video');
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => 0 });
    fireEvent(video, new Event('loadstart'));
    await expect(canvas.getByTestId('player-loading')).toBeTruthy();
    await waitFor(() => expect(canvas.getByTestId('player-status').textContent).toBe('Carregando'));
  },
};

/** Reproduzindo após o buffer inicial. */
export const Playing: Story = {
  args: { ...baseArgs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    fireEvent(getVideo('player-video'), new Event('playing'));
    await canvas.findByRole('button', { name: /pausar vídeo/i });
    await waitFor(() =>
      expect(canvas.getByTestId('player-status').textContent).toBe('Reproduzindo'),
    );
  },
};

/** Buffer/armazenamento durante a reprodução. */
export const Buffering: Story = {
  args: { ...baseArgs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const video = getVideo('player-video');
    fireEvent(video, new Event('play'));
    fireEvent(video, new Event('waiting'));
    await expect(canvas.getByTestId('player-buffering')).toBeTruthy();
    await waitFor(() =>
      expect(canvas.getByTestId('player-status').textContent).toBe('Armazenando'),
    );
  },
};

/** Controles se auto-ocultam durante a reprodução e reaparecem ao mover o mouse. */
export const ControlsAutoHide: Story = {
  args: { ...baseArgs, controlsAutoHideDelayMs: 150 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    fireEvent(getVideo('player-video'), new Event('play'));
    await waitFor(() => expect(canvas.getByTestId('player-controls').style.opacity).toBe('0'), {
      timeout: 5000,
    });
    fireEvent.mouseMove(canvas.getByTestId('video-player-container'));
    await waitFor(() => expect(canvas.getByTestId('player-controls').style.opacity).toBe('1'));
  },
};

/** Busca/seek na linha do tempo. */
export const Seeking: Story = {
  args: { ...baseArgs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /avançar 10 segundos/i }));
    await expect(canvas.getByTestId('current-time').textContent).toBe('02:10');
    await expect(canvas.getByTestId('player-seeking')).toBeTruthy();
    await expect(canvas.getByTestId('player-status').textContent).toBe('Buscando');

    const timeline = canvas.getByRole('slider', { name: /linha do tempo/i });
    fireEvent.change(timeline, { target: { value: '476' } });
    await expect(canvas.getByTestId('current-time').textContent).toBe('07:56');
  },
};

/**
 * Fim do vídeo alcançado por busca, sem assistir: o backend não concluiu a
 * aula, então o status não diz "Concluída".
 */
export const Ended: Story = {
  args: { ...baseArgs, course: endedCourse },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('player-ended')).toBeTruthy();
    await expect(canvas.getByTestId('player-status').textContent).toBe('Fim do vídeo');
  },
};

/** Fim da aula realmente assistida: conclusão confirmada pelo backend. */
export const EndedWatched: Story = {
  args: { ...baseArgs, course: endedWatchedCourse },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('player-ended')).toBeTruthy();
    await expect(canvas.getByTestId('player-status').textContent).toBe('Concluída');
  },
};

/** Erro: arquivo indisponível / HD desconectado. */
export const UnavailableState: Story = {
  args: { ...baseArgs, course: unavailableCourse },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('player-error')).toBeTruthy();
    await expect(canvas.getByRole('button', { name: /tentar reconectar/i })).toBeTruthy();
  },
};

/** Menu contextual de legendas aberto. */
export const SubtitleMenuOpen: Story = {
  args: { ...baseArgs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /legendas e idiomas \(cc\)/i }));
    await expect(canvas.getByTestId('subtitles-floating-menu')).toBeTruthy();
  },
};

/** Menu de velocidade de reprodução aberto. */
export const SpeedMenuOpen: Story = {
  args: { ...baseArgs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /velocidade de reprodução: 1x/i }));
    await expect(canvas.getByTestId('speed-floating-menu')).toBeTruthy();
  },
};

/**
 * Legenda real servida pelo backend (transcrição local gerada pelo Whisper):
 * o texto exibido acompanha o instante atual do vídeo.
 */
export const GeneratedSubtitles: Story = {
  args: { ...baseArgs },
  decorators: [
    (Story) => (
      <SubtitlesProvider
        repository={{
          forLesson: async () => [
            {
              id: 'sub-pt',
              language: 'pt',
              generated: true,
              cues: [
                { startMs: 0, endMs: 600_000, text: 'Nesta aula vamos configurar o ambiente.' },
              ],
            },
          ],
        }}
      >
        <Story />
      </SubtitlesProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /legendas e idiomas \(cc\)/i }));
    await userEvent.click(await canvas.findByText('Português (gerada automaticamente)'));
    await waitFor(() =>
      expect(canvas.getByTestId('subtitles-display').textContent).toBe(
        'Nesta aula vamos configurar o ambiente.',
      ),
    );
  },
};

/** Caderno do curso (Metodologia | Notas) ao lado da aula; o botão Caderno o oculta. */
export const WithCourseNotebook: Story = {
  args: { ...baseArgs },
  decorators: [
    (Story) => (
      <NotebookProvider
        repository={createFakeNotebookRepository({
          methodology: sampleMethodology.map((item) => ({ ...item, courseId: mockCourse.id })),
          notes: sampleNotes,
        })}
      >
        <div style={{ height: '100vh' }}>
          <Story />
        </div>
      </NotebookProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('complementary', { name: 'Caderno do curso' }),
    ).toBeInTheDocument();
    await expect(
      await canvas.findByRole('textbox', { name: 'Anotações da aula' }),
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('tab', { name: 'Metodologia' }));
    await expect(await canvas.findByText('Assistir a aula sem pausar')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: 'Caderno' }));
    await expect(canvas.queryByRole('complementary', { name: 'Caderno do curso' })).toBeNull();
  },
};

/** Áudios do módulo abaixo do vídeo: o da aula, os gerais, contador e transcrição. */
export const WithLessonAudios: Story = {
  args: { ...baseArgs },
  decorators: [
    (Story) => (
      <LessonAudioProvider repository={createFakeLessonAudioRepository()}>
        <div style={{ height: '100vh' }}>
          <Story />
        </div>
      </LessonAudioProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = await canvas.findByRole('region', { name: 'Áudios da aula' });
    await expect(within(section).getByTestId('audio-play-count')).toHaveTextContent(
      'Ouvido 3 vezes',
    );
    await expect(
      await within(section).findByRole('list', { name: 'Transcrição do áudio' }),
    ).toBeInTheDocument();
  },
};
