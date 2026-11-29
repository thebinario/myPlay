import type { Cue } from '../../../core/domain/subtitles';
import type { TranscriptLanguage } from '../../media/domain/transcription';

/** An audio of a course module, as the player shows it. */
export interface ModuleAudioView {
  mediaFileId: string;
  title: string;
  /** Root of the library source; with `relativePath` it opens the file. */
  rootPath: string;
  relativePath: string;
  durationMs: number | null;
  available: boolean;
  /** How many times it was heard to the end (loops included). */
  playCount: number;
  lastPlayedAt: string | null;
}

/** The audios to show below the video of one lesson. */
export interface LessonAudios {
  lessonId: string;
  /** Named after this lesson. */
  lessonAudios: ModuleAudioView[];
  /** Named after no lesson of the module (general audios). */
  moduleAudios: ModuleAudioView[];
}

export interface AudioPlayCount {
  mediaFileId: string;
  playCount: number;
}

export type AudioTranscriptStatus = 'pending' | 'in_progress' | 'done' | 'failed';

/** The local (Whisper) transcript of an audio, phrase by phrase with times. */
export interface AudioTranscript {
  mediaFileId: string;
  /** Status of the transcript in the spoken language. */
  status: AudioTranscriptStatus;
  /** Language of `cues` (ISO-639-1); null while the spoken language is unknown. */
  language: string | null;
  /** Spoken language, detected from the audio. */
  originalLanguage: string | null;
  /** Languages it can be read in: the original and the translation, with status. */
  languages: TranscriptLanguage[];
  cues: Cue[];
}
