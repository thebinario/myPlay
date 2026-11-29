import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0018 - Audios of the course modules and how many times each was heard.
 *
 * Purely additive. `module_audios` is rebuilt by every scan (audio → module);
 * `audio_listens` keeps the play counter and survives rescans. The audio files
 * themselves are only read.
 */
export const migration0018ModuleAudios: Migration = {
  id: 18,
  name: '0018-module-audios',
  up(db: SqliteDatabase): void {
    db.exec(`
      CREATE TABLE module_audios (
        media_file_id TEXT PRIMARY KEY REFERENCES media_files(id) ON DELETE CASCADE,
        module_id     TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
        title         TEXT NOT NULL,
        sort_order    INTEGER NOT NULL
      );
      CREATE INDEX ix_module_audios_module ON module_audios(module_id, sort_order);

      CREATE TABLE audio_listens (
        media_file_id  TEXT PRIMARY KEY REFERENCES media_files(id) ON DELETE CASCADE,
        play_count     INTEGER NOT NULL DEFAULT 0 CHECK (play_count >= 0),
        last_played_at TEXT
      );
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec(`
      DROP TABLE IF EXISTS audio_listens;
      DROP TABLE IF EXISTS module_audios;
    `);
  },
};
