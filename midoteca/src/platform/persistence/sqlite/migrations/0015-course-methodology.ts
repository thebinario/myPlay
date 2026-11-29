import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0015 - Methodology checklist of each course.
 *
 * Purely additive. Items belong to a course and go away with it. The course
 * notes are not stored here: they are a Markdown file in the course folder.
 */
export const migration0015CourseMethodology: Migration = {
  id: 15,
  name: '0015-course-methodology',
  up(db: SqliteDatabase): void {
    db.exec(`
      CREATE TABLE course_methodology_items (
        id         TEXT PRIMARY KEY,
        course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        text       TEXT NOT NULL,
        done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX ix_course_methodology_course
        ON course_methodology_items(course_id, sort_order);
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec(`
      DROP INDEX IF EXISTS ix_course_methodology_course;
      DROP TABLE IF EXISTS course_methodology_items;
    `);
  },
};
