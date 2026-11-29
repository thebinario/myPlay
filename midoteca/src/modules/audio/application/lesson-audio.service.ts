import { nowIso } from '../../../core/clock';
import { NotFoundError, ValidationError } from '../../../core/errors';
import type { AudioPlayCount, AudioTranscript, LessonAudios } from '../domain/entities';
import { splitAudiosByLesson } from '../domain/lesson-audios';
import type { AudioCatalog, TranscriptCueSource } from '../domain/ports';
import { languageCode, transcriptLanguages } from '../../media/domain/transcription';

export interface LessonAudioServiceDependencies {
  catalog: AudioCatalog;
  transcripts: TranscriptCueSource;
  /** App language: transcripts in another language are translated to it. */
  targetLanguage: () => Promise<string>;
}

/**
 * Audios of the course modules shown with the lesson: which ones belong to the
 * lesson (by name), how many times each was heard and its local transcript.
 */
export class LessonAudioService {
  constructor(private readonly deps: LessonAudioServiceDependencies) {}

  async listForLesson(lessonId: string): Promise<LessonAudios> {
    const context = await this.deps.catalog.lessonContext(requireId(lessonId, 'lessonId'));
    if (!context) throw new NotFoundError(`Aula não encontrada: ${lessonId}`);
    const split = splitAudiosByLesson(context.lessonId, context.moduleLessons, context.audios);
    return { lessonId: context.lessonId, ...split };
  }

  /** One complete play (the end was reached, loops included). */
  async recordPlay(mediaFileId: string): Promise<AudioPlayCount> {
    const id = await this.requireAudio(mediaFileId);
    const playCount = await this.deps.catalog.incrementPlayCount(id, nowIso());
    return { mediaFileId: id, playCount };
  }

  /** In the spoken language, or in `language` (the translation) when asked. */
  async transcript(mediaFileId: string, language?: string): Promise<AudioTranscript> {
    const id = await this.requireAudio(mediaFileId);
    const status = await this.deps.catalog.transcriptStatus(id);
    const info = await this.deps.transcripts.languageInfo(id);
    const target = languageCode(await this.deps.targetLanguage());
    const languages = transcriptLanguages(
      info ? { language: info.language, confirmed: info.confirmed, status } : null,
      target,
      info?.translations[target] ?? null,
    );
    const originalLanguage = languages.find((entry) => entry.original)?.code ?? null;
    const shown = language ? languageCode(language) : originalLanguage;
    const entry = languages.find((item) => item.code === shown);
    const cues = entry?.status === 'done' ? await this.deps.transcripts.readCues(id, shown!) : [];
    return { mediaFileId: id, status, language: shown, originalLanguage, languages, cues };
  }

  private async requireAudio(mediaFileId: string): Promise<string> {
    const id = requireId(mediaFileId, 'mediaFileId');
    if (!(await this.deps.catalog.isModuleAudio(id))) {
      throw new NotFoundError(`Áudio não encontrado: ${id}`);
    }
    return id;
  }
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${field} é obrigatório`);
  }
  return value;
}
