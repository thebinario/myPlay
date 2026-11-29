import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0020 - Every other file of a course folder (spreadsheets, archives, links,
 * installers...), listed as unsupported next to the lessons.
 *
 * Purely additive and rebuilt by every scan: a file sits in its module, or at
 * course level when it is outside every module. The files are only read.
 */
export const migration0020CourseFiles: Migration = {
  id: 20,
  name: '0020-course-files',
  up(db: SqliteDatabase): void {
    db.exec(`
      CREATE TABLE course_files (
        media_file_id TEXT PRIMARY KEY REFERENCES media_files(id) ON DELETE CASCADE,
        course_id     TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        module_id     TEXT REFERENCES course_modules(id) ON DELETE CASCADE,
        file_name     TEXT NOT NULL,
        extension     TEXT NOT NULL,
        sort_order    INTEGER NOT NULL
      );
      CREATE INDEX ix_course_files_course ON course_files(course_id, module_id, sort_order);
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec('DROP TABLE IF EXISTS course_files;');
  },
};
