import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import { mapSqliteError } from '../../../platform/persistence/sqlite/errors';
import type { LessonNote, LessonNoteHistoryEntry } from '../domain/entities';
import type { LessonContext, LessonLocator, LessonNoteRepository } from '../domain/ports';

interface NoteRow {
  lesson_id: string;
  markdown: string;
  created_at: string;
  updated_at: string;
}

interface HistoryRow {
  lesson_id: string;
  lesson_title: string;
  module_title: string;
  markdown: string;
  updated_at: string;
}

export class SqliteLessonNoteRepository implements LessonNoteRepository, LessonLocator {
  constructor(private readonly db: SqliteDatabase) {}

  async lessonContext(lessonId: string): Promise<LessonContext | null> {
    const row = this.db
      .prepare(
        `SELECT l.id AS lessonId, l.title AS lessonTitle, m.title AS moduleTitle,
                m.course_id AS courseId
         FROM lessons l JOIN course_modules m ON m.id = l.module_id
         WHERE l.id = ?`,
      )
      .get(lessonId) as LessonContext | undefined;
    return row ?? null;
  }

  async find(lessonId: string): Promise<LessonNote | null> {
    const row = this.db
      .prepare(
        'SELECT lesson_id, markdown, created_at, updated_at FROM lesson_notes WHERE lesson_id = ?',
      )
      .get(lessonId) as NoteRow | undefined;
    return row
      ? {
          lessonId: row.lesson_id,
          markdown: row.markdown,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }
      : null;
  }

  async save(note: LessonNote): Promise<void> {
    try {
      this.db
        .prepare(
          `INSERT INTO lesson_notes (lesson_id, markdown, created_at, updated_at)
           VALUES (@lessonId, @markdown, @createdAt, @updatedAt)
           ON CONFLICT(lesson_id) DO UPDATE SET
             markdown = excluded.markdown, updated_at = excluded.updated_at`,
        )
        .run(note);
    } catch (error) {
      throw mapSqliteError(error, 'saveLessonNote');
    }
  }

  async remove(lessonId: string): Promise<void> {
    this.db.prepare('DELETE FROM lesson_notes WHERE lesson_id = ?').run(lessonId);
  }

  async listByCourse(courseId: string): Promise<LessonNoteHistoryEntry[]> {
    const rows = this.db
      .prepare(
        `SELECT n.lesson_id, l.title AS lesson_title, m.title AS module_title,
                n.markdown, n.updated_at
         FROM lesson_notes n
         JOIN lessons l ON l.id = n.lesson_id
         JOIN course_modules m ON m.id = l.module_id
         LEFT JOIN course_sections s ON s.id = m.section_id
         WHERE m.course_id = ? AND TRIM(n.markdown) <> ''
         ORDER BY COALESCE(s.sort_order, 0), m.sort_order, l.sort_order, l.title`,
      )
      .all(courseId) as HistoryRow[];
    return rows.map((row) => ({
      lessonId: row.lesson_id,
      lessonTitle: row.lesson_title,
      moduleTitle: row.module_title,
      markdown: row.markdown,
      updatedAt: row.updated_at,
    }));
  }
}
