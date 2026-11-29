/** Áudio de um módulo, como o núcleo o entrega para tocar abaixo da aula. */
export interface LessonAudioView {
  id: string;
  title: string;
  url: string;
  durationMs: number | null;
  available: boolean;
  /** Vezes que foi ouvido até o fim (contado e persistido no núcleo). */
  playCount: number;
}

export interface LessonAudiosView {
  /** Com o nome da aula atual. */
  lessonAudios: LessonAudioView[];
  /** Gerais do módulo (sem o nome de nenhuma aula). */
  moduleAudios: LessonAudioView[];
}

export interface AudioCueView {
  startMs: number;
  endMs: number;
  text: string;
}

export type AudioTranscriptStatus = 'pending' | 'in_progress' | 'done' | 'failed';

/** Um idioma em que a transcrição pode ser lida (o falado ou a tradução). */
export interface TranscriptLanguageView {
  code: string;
  original: boolean;
  status: AudioTranscriptStatus;
}

export interface AudioTranscriptView {
  /** Situação da transcrição no idioma falado. */
  status: AudioTranscriptStatus;
  /** Idioma das frases em `cues`; null enquanto o idioma falado não é conhecido. */
  language: string | null;
  /** Idiomas oferecidos pelo núcleo, com a situação de cada um. */
  languages: TranscriptLanguageView[];
  cues: AudioCueView[];
}

export interface LessonAudioRepository {
  readonly available: boolean;
  listForLesson(lessonId: string): Promise<LessonAudiosView>;
  /** Registra uma reprodução completa; devolve o novo total. */
  recordPlay(audioId: string): Promise<number>;
  /** No idioma falado ou, com `language`, na tradução (feita pelo núcleo). */
  transcript(audioId: string, language?: string): Promise<AudioTranscriptView>;
}

const unavailableError = () => Promise.reject(new Error('Áudios indisponíveis'));

/** Sem núcleo (modo demonstração): a seção de áudios não aparece. */
export const unavailableLessonAudio: LessonAudioRepository = {
  available: false,
  listForLesson: async () => ({ lessonAudios: [], moduleAudios: [] }),
  recordPlay: unavailableError,
  transcript: unavailableError,
};

/** Índice da frase que cobre o instante atual (apresentação), ou -1. */
export function activeCueIndex(cues: readonly AudioCueView[], currentSeconds: number): number {
  const ms = currentSeconds * 1000;
  return cues.findIndex((cue) => ms >= cue.startMs && ms < cue.endMs);
}
