import type { Cue } from '../../../core/domain/subtitles';
import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import { languageCode, type TranscriptLanguageStatus } from '../domain/transcription';

/** Where a transcript stands in its spoken language and in its translations. */
export interface TranscriptLanguageInfo {
  language: string;
  confirmed: boolean;
  status: TranscriptLanguageStatus;
  /** Translation status per ISO-639-1 code. */
  translations: Record<string, TranscriptLanguageStatus>;
}

/** Reads a finished transcript as cues (used by the player and the search). */
export class SqliteTranscriptCueReader {
  constructor(private readonly db: SqliteDatabase) {}

  /**
   * Cues in the spoken language or, given another language, its finished
   * translation (same timing as the original phrases); empty otherwise.
   */
  async readCues(mediaFileId: string, language?: string): Promise<Cue[]> {
    const info = await this.languageInfo(mediaFileId);
    if (!language || !info || languageCode(info.language) === languageCode(language)) {
      return this.db
        .prepare(
          `SELECT s.start_ms AS startMs, s.end_ms AS endMs, s.text
             FROM transcript_segments s
             JOIN media_transcripts t ON t.media_file_id = s.media_file_id AND t.status = 'done'
            WHERE s.media_file_id = ?
            ORDER BY s.start_ms, s.id`,
        )
        .all(mediaFileId) as Cue[];
    }
    return this.db
      .prepare(
        `SELECT s.start_ms AS startMs, s.end_ms AS endMs, st.text
           FROM transcript_segments s
           JOIN transcript_segment_translations st ON st.segment_id = s.id AND st.language = ?
           JOIN transcript_translations tr
                ON tr.media_file_id = s.media_file_id AND tr.language = st.language
               AND tr.status = 'done'
          WHERE s.media_file_id = ?
          ORDER BY s.start_ms, s.id`,
      )
      .all(languageCode(language), mediaFileId) as Cue[];
  }

  async languageInfo(mediaFileId: string): Promise<TranscriptLanguageInfo | null> {
    const row = this.db
      .prepare(
        `SELECT language, language_confirmed, status FROM media_transcripts WHERE media_file_id = ?`,
      )
      .get(mediaFileId) as
      | { language: string; language_confirmed: number; status: TranscriptLanguageStatus }
      | undefined;
    if (!row) return null;
    const translations = this.db
      .prepare(`SELECT language, status FROM transcript_translations WHERE media_file_id = ?`)
      .all(mediaFileId) as Array<{ language: string; status: TranscriptLanguageStatus }>;
    return {
      language: languageCode(row.language),
      confirmed: row.language_confirmed === 1,
      status: row.status,
      translations: Object.fromEntries(translations.map((t) => [t.language, t.status])),
    };
  }
}
