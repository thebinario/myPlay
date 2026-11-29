import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LessonAudioPanel } from '@/modules/audio/presentation/components/LessonAudioPanel';
import { LessonAudioProvider } from '@/modules/audio/presentation/providers/LessonAudioProvider';
import {
  SAMPLE_AUDIO_URL,
  createFakeLessonAudioRepository,
  englishTranscript,
  translatedCues,
  type FakeAudioState,
} from '@/modules/audio/presentation/stories/audio-fixtures';
import { activeCueIndex } from '@/modules/audio/domain/lesson-audio';

function setup(state: FakeAudioState = {}, lessonId = 'les-1') {
  const repository = createFakeLessonAudioRepository(state);
  const view = render(
    <LessonAudioProvider repository={repository}>
      <LessonAudioPanel lessonId={lessonId} />
    </LessonAudioProvider>,
  );
  return { repository, ...view };
}

function audioElement(): HTMLAudioElement {
  return screen.getByTestId('lesson-audio') as HTMLAudioElement;
}

/** A transcrição carregada indica que o player já escuta os eventos do áudio. */
async function ready() {
  await screen.findByRole('list', { name: 'Transcrição do áudio' });
}

function moveTo(seconds: number) {
  Object.defineProperty(audioElement(), 'currentTime', {
    configurable: true,
    writable: true,
    value: seconds,
  });
  fireEvent.timeUpdate(audioElement());
}

describe('audio/presentation — áudios abaixo da aula', () => {
  let play: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    play = vi.fn(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra o áudio da aula primeiro, com quantas vezes já foi ouvido', async () => {
    setup();

    const section = await screen.findByRole('region', { name: 'Áudios da aula' });
    expect(within(section).getByRole('button', { name: /Introdução ao XSS/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(section).getByText('Desta aula')).toBeInTheDocument();
    expect(within(section).getByText('Do módulo')).toBeInTheDocument();
    expect(audioElement().getAttribute('src')).toBe(SAMPLE_AUDIO_URL);
    expect(screen.getByTestId('audio-play-count')).toHaveTextContent('Ouvido 3 vezes');
  });

  it('não aparece quando o módulo não tem áudios', async () => {
    const { repository, container } = setup({ audios: { lessonAudios: [], moduleAudios: [] } });

    await waitFor(() => expect(repository.calls.list).toEqual(['les-1']));
    expect(container).toBeEmptyDOMElement();
  });

  it('ouvir até o fim registra a reprodução no núcleo e mostra o novo total', async () => {
    const { repository } = setup();
    await ready();

    fireEvent.ended(audioElement());

    await waitFor(() =>
      expect(screen.getByTestId('audio-play-count')).toHaveTextContent('Ouvido 4 vezes'),
    );
    expect(repository.calls.recordPlay).toEqual(['audio-intro']);
    expect(play).not.toHaveBeenCalled();
  });

  it('repetindo, cada volta conta e o áudio recomeça do início', async () => {
    const { repository } = setup();
    await ready();
    const repeat = screen.getByRole('button', { name: 'Repetir áudio' });

    fireEvent.click(repeat);
    expect(repeat).toHaveAttribute('aria-pressed', 'true');
    moveTo(11.9);
    fireEvent.ended(audioElement());
    await waitFor(() => expect(repository.calls.recordPlay).toHaveLength(1));
    expect(audioElement().currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);

    fireEvent.ended(audioElement());
    await waitFor(() =>
      expect(screen.getByTestId('audio-play-count')).toHaveTextContent('Ouvido 5 vezes'),
    );
  });

  it('mostra a transcrição e destaca a frase que está tocando', async () => {
    setup();
    const transcript = await screen.findByRole('list', { name: 'Transcrição do áudio' });
    const lines = within(transcript).getAllByRole('button');
    expect(lines).toHaveLength(3);
    // No início, a primeira frase é a atual.
    expect(lines[0]).toHaveAttribute('aria-current', 'true');

    moveTo(4);

    await waitFor(() => expect(lines[1]).toHaveAttribute('aria-current', 'true'));
    expect(lines[0]).not.toHaveAttribute('aria-current');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('clicar numa frase leva o áudio até ela', async () => {
    setup();
    const transcript = await screen.findByRole('list', { name: 'Transcrição do áudio' });

    fireEvent.click(within(transcript).getByRole('button', { name: /Depois, teste/ }));

    expect(audioElement().currentTime).toBe(7);
  });

  it('trocar de áudio carrega a transcrição dele', async () => {
    const { repository } = setup({
      transcripts: {
        'audio-glossario': { status: 'in_progress', language: null, languages: [], cues: [] },
      },
    });
    await screen.findByRole('list', { name: 'Transcrição do áudio' });

    fireEvent.click(screen.getByRole('button', { name: /Glossário do módulo/ }));

    expect(await screen.findByText(/Transcrevendo/)).toBeInTheDocument();
    expect(screen.getByTestId('audio-play-count')).toHaveTextContent('Ainda não ouvido');
    expect(repository.calls.transcript).toEqual(['audio-intro', 'audio-glossario']);
  });

  it('avisa quando a transcrição ainda está na fila ou falhou', async () => {
    setup({
      transcripts: {
        'audio-intro': { status: 'pending', language: null, languages: [], cues: [] },
        'audio-glossario': { status: 'failed', language: null, languages: [], cues: [] },
      },
    });
    expect(await screen.findByText(/na fila da transcrição local/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Glossário do módulo/ }));
    });
    expect(await screen.findByText(/Não foi possível transcrever/)).toBeInTheDocument();
  });
});

describe('audio/domain — frase ativa', () => {
  it('acha a frase que cobre o instante, ou -1', () => {
    const cues = [
      { startMs: 0, endMs: 1_000, text: 'a' },
      { startMs: 1_000, endMs: 2_000, text: 'b' },
    ];
    expect(activeCueIndex(cues, 0.5)).toBe(0);
    expect(activeCueIndex(cues, 1)).toBe(1);
    expect(activeCueIndex(cues, 3)).toBe(-1);
  });
});

describe('audio/presentation — idioma da transcrição e ouvir sem transcrição', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => vi.restoreAllMocks());

  const english = {
    'audio-intro': englishTranscript,
    'audio-intro:pt': { ...englishTranscript, language: 'pt', cues: translatedCues },
  };

  it('abre no idioma original do áudio e alterna para a tradução em português', async () => {
    const { repository } = setup({ transcripts: english });

    expect(await screen.findByText('Hello, welcome to the course.')).toBeInTheDocument();
    const original = screen.getByRole('button', { name: 'Inglês (original)' });
    expect(original).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Português' }));

    expect(await screen.findByText('Olá, bem-vindo ao curso.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Português' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(repository.calls.transcriptLanguages).toContain('pt');
  });

  it('enquanto a tradução não fica pronta, avisa e o original continua disponível', async () => {
    const translating = [
      { code: 'en', original: true, status: 'done' as const },
      { code: 'pt', original: false, status: 'in_progress' as const },
    ];
    setup({
      transcripts: {
        'audio-intro': { ...englishTranscript, languages: translating },
        'audio-intro:pt': {
          ...englishTranscript,
          language: 'pt',
          languages: translating,
          cues: [],
        },
      },
    });
    await screen.findByText('Hello, welcome to the course.');

    fireEvent.click(screen.getByRole('button', { name: 'Português (traduzindo)' }));

    expect(
      await screen.findByText('Traduzindo a transcrição para o português com a IA local…'),
    ).toBeInTheDocument();
  });

  it('oculta a transcrição para ouvir só o áudio, e mostra de novo', async () => {
    setup({ transcripts: english });
    await screen.findByRole('list', { name: 'Transcrição do áudio' });

    fireEvent.click(screen.getByRole('button', { name: 'Ocultar transcrição' }));

    expect(screen.queryByRole('list', { name: 'Transcrição do áudio' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Português' })).not.toBeInTheDocument();
    expect(screen.getByTestId('lesson-audio')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar transcrição' }));
    expect(await screen.findByRole('list', { name: 'Transcrição do áudio' })).toBeInTheDocument();
  });

  it('áudio num só idioma não mostra a troca de idioma', async () => {
    setup();
    await screen.findByRole('list', { name: 'Transcrição do áudio' });

    expect(screen.queryByRole('button', { name: /original/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ocultar transcrição' })).toBeInTheDocument();
  });
});
