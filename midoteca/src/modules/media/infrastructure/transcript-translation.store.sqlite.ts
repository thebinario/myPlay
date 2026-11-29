import { join } from 'node:path';
import { nowIso } from '../../../core/clock';
import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import type {
  TranscriptTranslationStore,
  TranslationCandidate,
  UntranslatedSegment,
} from '../domain/transcript-translation';
import { languageCode } from '../domain/transcription';

/** SQLite persistence of transcript translations (catalog rows only). */
export class SqliteTranscriptTranslationStore implements TranscriptTranslationStore {
  constructor(private readonly db: SqliteDatabase) {}

  async listPending(
    sourceId: string,
    target: string,
    limit: number,
  ): Promise<TranslationCandidate[]> {
    const rows = this.db
      .prepare(
        `SELECT t.media_file_id, t.language, ls.root_path, mf.relative_path
           FROM media_transcripts t
           JOIN media_files mf ON mf.id = t.media_file_id
           JOIN library_sources ls ON ls.id = mf.source_id
           LEFT JOIN transcript_translations tr
                  ON tr.media_file_id = t.media_file_id AND tr.language = ?
          WHERE mf.source_id = ? AND t.status = 'done' AND t.language_confirmed = 1
            AND (tr.media_file_id IS NULL OR tr.status = 'in_progress')
          ORDER BY mf.relative_path`,
      )
      .all(target, sourceId) as Array<{
      media_file_id: string;
      language: string;
      root_path: string;
      relative_path: string;
    }>;
    return rows
      .filter((row) => languageCode(row.language) !== languageCode(target))
      .slice(0, limit)
      .map((row) => ({
        mediaFileId: row.media_file_id,
        absolutePath: join(row.root_path, row.relative_path),
        from: languageCode(row.language),
      }));
  }

  async begin(mediaFileId: string, target: string, model: string): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO transcript_translations (media_file_id, language, status, model, error, updated_at)
         VALUES (?, ?, 'in_progress', ?, NULL, ?)
         ON CONFLICT(media_file_id, language) DO UPDATE SET
           status = 'in_progress', model = excluded.model, updated_at = excluded.updated_at`,
      )
      .run(mediaFileId, target, model, nowIso());
  }

  async untranslated(
    mediaFileId: string,
    target: string,
    limit: number,
  ): Promise<UntranslatedSegment[]> {
    return this.db
      .prepare(
        `SELECT s.id AS segmentId, s.text
           FROM transcript_segments s
          WHERE s.media_file_id = ?
            AND NOT EXISTS (SELECT 1 FROM transcript_segment_translations st
                             WHERE st.segment_id = s.id AND st.language = ?)
          ORDER BY s.start_ms, s.id
          LIMIT ?`,
      )
      .all(mediaFileId, target, limit) as UntranslatedSegment[];
  }

  async save(target: string, rows: ReadonlyArray<{ segmentId: number; text: string }>) {
    this.db.transaction(() => {
      const insert = this.db.prepare(
        `INSERT OR REPLACE INTO transcript_segment_translations (segment_id, language, text)
         VALUES (?, ?, ?)`,
      );
      for (const row of rows) insert.run(row.segmentId, target, row.text);
    });
  }

  async complete(mediaFileId: string, target: string): Promise<void> {
    this.setStatus(mediaFileId, target, 'done', null);
  }

  async fail(mediaFileId: string, target: string, error: string): Promise<void> {
    this.setStatus(mediaFileId, target, 'failed', error.slice(0, 500));
  }

  private setStatus(mediaFileId: string, target: string, status: string, error: string | null) {
    this.db
      .prepare(
        `UPDATE transcript_translations SET status = ?, error = ?, updated_at = ?
          WHERE media_file_id = ? AND language = ?`,
      )
      .run(status, error, nowIso(), mediaFileId, target);
  }
}
