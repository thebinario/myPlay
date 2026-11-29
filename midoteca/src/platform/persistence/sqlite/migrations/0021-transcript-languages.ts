import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0021 - Transcripts in the spoken language, translated to the app language.
 *
 * Purely additive:
 * - `media_transcripts.language_confirmed`: 1 when the language was detected
 *   from the audio. Older transcripts (0) used the configured language and are
 *   re-checked once: kept when right, transcribed again when not.
 * - `transcript_translations` / `transcript_segment_translations`: the
 *   translation of each phrase, with the timing of the original phrase.
 */
export const migration0021TranscriptLanguages: Migration = {
  id: 21,
  name: '0021-transcript-languages',
  up(db: SqliteDatabase): void {
    db.exec(`
      ALTER TABLE media_transcripts ADD COLUMN language_confirmed INTEGER NOT NULL DEFAULT 0
        CHECK (language_confirmed IN (0, 1));

      CREATE TABLE transcript_translations (
        media_file_id TEXT NOT NULL REFERENCES media_files(id) ON DELETE CASCADE,
        language      TEXT NOT NULL,
        status        TEXT NOT NULL CHECK (status IN ('in_progress','done','failed')),
        model         TEXT NOT NULL,
        error         TEXT,
        updated_at    TEXT NOT NULL,
        PRIMARY KEY (media_file_id, language)
      );

      CREATE TABLE transcript_segment_translations (
        segment_id INTEGER NOT NULL REFERENCES transcript_segments(id) ON DELETE CASCADE,
        language   TEXT NOT NULL,
        text       TEXT NOT NULL,
        PRIMARY KEY (segment_id, language)
      );
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec(`
      DROP TABLE IF EXISTS transcript_segment_translations;
      DROP TABLE IF EXISTS transcript_translations;
      ALTER TABLE media_transcripts DROP COLUMN language_confirmed;
    `);
  },
};
