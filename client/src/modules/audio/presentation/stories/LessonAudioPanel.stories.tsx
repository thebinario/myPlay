import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import { LessonAudioPanel } from '@/modules/audio/presentation/components/LessonAudioPanel';
import { LessonAudioProvider } from '@/modules/audio/presentation/providers/LessonAudioProvider';
import {
  createFakeLessonAudioRepository,
  englishTranscript,
  translatedCues,
  sampleLessonAudios,
  type FakeAudioState,
} from './audio-fixtures';

function Panel(state: FakeAudioState) {
  const [repository] = useState(() => createFakeLessonAudioRepository(state));
  return (
    <div style={{ backgroundColor: '#0D111B', padding: '24px', maxWidth: '1060px' }}>
      <LessonAudioProvider repository={repository}>
        <LessonAudioPanel lessonId="les-1" />
      </LessonAudioProvider>
    </div>
  );
}

const meta: Meta<FakeAudioState> = {
  title: 'Audio/LessonAudioPanel',
  parameters: { layout: 'fullscreen' },
  render: (args) => <Panel {...args} />,
};

export default meta;
type Story = StoryObj<FakeAudioState>;

function audioOf(canvasElement: HTMLElement): HTMLAudioElement {
  return canvasElement.querySelector('[data-testid="lesson-audio"]') as HTMLAudioElement;
}

/** O áudio com o nome da aula vem selecionado; os gerais do módulo ao lado. */
export const LessonAndModuleAudios: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = await canvas.findByRole('region', { name: 'Áudios da aula' });
    await expect(
      within(section).getByRole('button', { name: 'Introdução ao XSS' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(within(section).getByTestId('audio-play-count')).toHaveTextContent(
      'Ouvido 3 vezes',
    );
  },
};

/** Só áudios gerais do módulo (nenhum com o nome da aula). */
export const OnlyModuleAudios: Story = {
  args: { audios: { lessonAudios: [], moduleAudios: sampleLessonAudios.moduleAudios } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('region', { name: 'Áudios da aula' });
    await expect(canvas.queryByText('Desta aula')).toBeNull();
    await expect(canvas.getByTestId('audio-play-count')).toHaveTextContent('Ainda não ouvido');
  },
};

/** Repetindo: ao chegar ao fim, conta mais uma e recomeça. */
export const Repeating: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('list', { name: 'Transcrição do áudio' });
    const repeat = canvas.getByRole('button', { name: 'Repetir áudio' });
    await userEvent.click(repeat);
    await expect(repeat).toHaveAttribute('aria-pressed', 'true');
    fireEvent.ended(audioOf(canvasElement));
    await waitFor(() =>
      expect(canvas.getByTestId('audio-play-count')).toHaveTextContent('Ouvido 4 vezes'),
    );
  },
};

/** A frase que está tocando fica destacada; clicar numa frase leva até ela. */
export const ActivePhrase: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = await canvas.findByRole('list', { name: 'Transcrição do áudio' });
    await userEvent.click(within(list).getByRole('button', { name: /Depois, teste/ }));
    await waitFor(() =>
      expect(within(list).getByRole('button', { name: /Depois, teste/ })).toHaveAttribute(
        'aria-current',
        'true',
      ),
    );
  },
};

/** Transcrição local ainda na fila. */
export const TranscriptPending: Story = {
  args: {
    transcripts: { 'audio-intro': { status: 'pending', language: null, languages: [], cues: [] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/na fila da transcrição local/)).toBeInTheDocument();
  },
};

/** Transcrição falhou. */
export const TranscriptFailed: Story = {
  args: {
    transcripts: { 'audio-intro': { status: 'failed', language: null, languages: [], cues: [] } },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/Não foi possível transcrever/)).toBeInTheDocument();
  },
};

/** Áudio em inglês: abre no original e alterna para a tradução em português. */
export const EnglishWithTranslation: Story = {
  args: {
    transcripts: {
      'audio-intro': englishTranscript,
      'audio-intro:pt': { ...englishTranscript, language: 'pt', cues: translatedCues },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('Hello, welcome to the course.');
    await expect(canvas.getByRole('button', { name: 'Inglês (original)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Português' }));
    await expect(await canvas.findByText('Olá, bem-vindo ao curso.')).toBeInTheDocument();
  },
};

/** Tradução ainda sendo feita pela IA local; o original continua disponível. */
export const TranslationInProgress: Story = {
  args: {
    transcripts: {
      'audio-intro': {
        ...englishTranscript,
        languages: [
          { code: 'en', original: true, status: 'done' },
          { code: 'pt', original: false, status: 'in_progress' },
        ],
      },
      'audio-intro:pt': {
        ...englishTranscript,
        language: 'pt',
        languages: [
          { code: 'en', original: true, status: 'done' },
          { code: 'pt', original: false, status: 'in_progress' },
        ],
        cues: [],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('Hello, welcome to the course.');
    await userEvent.click(canvas.getByRole('button', { name: 'Português (traduzindo)' }));
    await expect(await canvas.findByText(/Traduzindo a transcrição/)).toBeInTheDocument();
  },
};

/** Ouvir só o áudio: a transcrição fica oculta até pedir de novo. */
export const TranscriptHidden: Story = {
  args: { transcripts: { 'audio-intro': englishTranscript } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('list', { name: 'Transcrição do áudio' });
    await userEvent.click(canvas.getByRole('button', { name: 'Ocultar transcrição' }));
    await expect(canvas.queryByRole('list', { name: 'Transcrição do áudio' })).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Mostrar transcrição' })).toBeInTheDocument();
  },
};
