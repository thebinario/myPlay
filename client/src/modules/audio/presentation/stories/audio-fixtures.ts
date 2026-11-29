import type {
  AudioTranscriptView,
  LessonAudioRepository,
  LessonAudiosView,
} from '@/modules/audio/domain/lesson-audio';

export const SAMPLE_AUDIO_URL = '/media/audio/sample.wav';

export const sampleLessonAudios: LessonAudiosView = {
  lessonAudios: [
    {
      id: 'audio-intro',
      title: 'Introdução ao XSS',
      url: SAMPLE_AUDIO_URL,
      durationMs: 12_000,
      available: true,
      playCount: 3,
    },
  ],
  moduleAudios: [
    {
      id: 'audio-glossario',
      title: 'Glossário do módulo',
      url: SAMPLE_AUDIO_URL,
      durationMs: 12_000,
      available: true,
      playCount: 0,
    },
  ],
};

export const sampleTranscript: AudioTranscriptView = {
  status: 'done',
  language: 'pt',
  languages: [{ code: 'pt', original: true, status: 'done' }],
  cues: [
    { startMs: 0, endMs: 3_000, text: 'Bem-vindo ao módulo de XSS.' },
    { startMs: 3_000, endMs: 7_000, text: 'Primeiro, encontre onde a entrada volta na página.' },
    { startMs: 7_000, endMs: 12_000, text: 'Depois, teste um payload simples.' },
  ],
};

/** Áudio falado em inglês, já traduzido para o português pelo núcleo. */
export const englishTranscript: AudioTranscriptView = {
  status: 'done',
  language: 'en',
  languages: [
    { code: 'en', original: true, status: 'done' },
    { code: 'pt', original: false, status: 'done' },
  ],
  cues: [
    { startMs: 0, endMs: 3_000, text: 'Hello, welcome to the course.' },
    { startMs: 3_000, endMs: 7_000, text: 'Today we talk about your routine.' },
    { startMs: 7_000, endMs: 12_000, text: 'Repeat after me.' },
  ],
};

export const translatedCues = [
  { startMs: 0, endMs: 3_000, text: 'Olá, bem-vindo ao curso.' },
  { startMs: 3_000, endMs: 7_000, text: 'Hoje falamos sobre a sua rotina.' },
  { startMs: 7_000, endMs: 12_000, text: 'Repita comigo.' },
];

export interface FakeAudioState {
  audios?: LessonAudiosView;
  /** Por `audioId` (idioma falado) ou `audioId:idioma` (tradução). */
  transcripts?: Record<string, AudioTranscriptView>;
}

/** Repositório em memória: o contador soma como o núcleo faria. */
export function createFakeLessonAudioRepository(state: FakeAudioState = {}) {
  const audios = structuredClone(state.audios ?? sampleLessonAudios);
  const calls = {
    list: [] as string[],
    recordPlay: [] as string[],
    transcript: [] as string[],
    transcriptLanguages: [] as Array<string | undefined>,
  };
  const all = () => [...audios.lessonAudios, ...audios.moduleAudios];
  const repository: LessonAudioRepository & { calls: typeof calls } = {
    available: true,
    calls,
    async listForLesson(lessonId) {
      calls.list.push(lessonId);
      return structuredClone(audios);
    },
    async recordPlay(audioId) {
      calls.recordPlay.push(audioId);
      const audio = all().find((entry) => entry.id === audioId)!;
      audio.playCount += 1;
      return audio.playCount;
    },
    async transcript(audioId, language) {
      calls.transcript.push(audioId);
      calls.transcriptLanguages.push(language);
      return (
        (language ? state.transcripts?.[`${audioId}:${language}`] : undefined) ??
        state.transcripts?.[audioId] ??
        sampleTranscript
      );
    },
  };
  return repository;
}
