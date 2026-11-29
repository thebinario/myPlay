import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0016 - Notes of each lesson (Markdown).
 *
 * Purely additive: one note per lesson, removed with the lesson. Screenshots
 * referenced by the notes are files in the course folder, not rows here.
 */
export const migration0016LessonNotes: Migration = {
  id: 16,
  name: '0016-lesson-notes',
  up(db: SqliteDatabase): void {
    db.exec(`
      CREATE TABLE lesson_notes (
        lesson_id  TEXT PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE,
        markdown   TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec('DROP TABLE IF EXISTS lesson_notes;');
  },
};
