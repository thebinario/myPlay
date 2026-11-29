import type { Cue } from '../../../core/domain/subtitles';
import type { AudioTranscriptStatus, ModuleAudioView } from './entities';
import type { NamedLesson } from './lesson-audios';

/** The lesson, the lessons of its module (for name matching) and its audios. */
export interface LessonAudioContext {
  lessonId: string;
  moduleLessons: NamedLesson[];
  audios: ModuleAudioView[];
}

export interface AudioCatalog {
  lessonContext(lessonId: string): Promise<LessonAudioContext | null>;
  isModuleAudio(mediaFileId: string): Promise<boolean>;
  /** Adds one play and returns the new count. */
  incrementPlayCount(mediaFileId: string, playedAt: string): Promise<number>;
  transcriptStatus(mediaFileId: string): Promise<AudioTranscriptStatus>;
}

export interface TranscriptCueSource {
  /** Cues in the spoken language or, given another one, its finished translation. */
  readCues(mediaFileId: string, language?: string): Promise<Cue[]>;
  languageInfo(mediaFileId: string): Promise<{
    language: string;
    confirmed: boolean;
    status: AudioTranscriptStatus;
    translations: Record<string, AudioTranscriptStatus>;
  } | null>;
}
