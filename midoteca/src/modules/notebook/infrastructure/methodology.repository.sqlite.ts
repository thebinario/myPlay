import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import { mapSqliteError } from '../../../platform/persistence/sqlite/errors';
import type { MethodologyItem } from '../domain/entities';
import type { MethodologyRepository } from '../domain/ports';

interface ItemRow {
  id: string;
  course_id: string;
  text: string;
  done: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, course_id, text, done, sort_order, created_at, updated_at';

const mapItem = (row: ItemRow): MethodologyItem => ({
  id: row.id,
  courseId: row.course_id,
  text: row.text,
  done: row.done === 1,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export class SqliteMethodologyRepository implements MethodologyRepository {
  constructor(private readonly db: SqliteDatabase) {}

  async list(courseId: string): Promise<MethodologyItem[]> {
    const rows = this.db
      .prepare(
        `SELECT ${COLUMNS} FROM course_methodology_items
         WHERE course_id = ? ORDER BY sort_order, created_at`,
      )
      .all(courseId) as ItemRow[];
    return rows.map(mapItem);
  }

  async find(itemId: string): Promise<MethodologyItem | null> {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM course_methodology_items WHERE id = ?`)
      .get(itemId) as ItemRow | undefined;
    return row ? mapItem(row) : null;
  }

  async nextSortOrder(courseId: string): Promise<number> {
    const row = this.db
      .prepare(
        `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next
         FROM course_methodology_items WHERE course_id = ?`,
      )
      .get(courseId) as { next: number };
    return row.next;
  }

  async save(item: MethodologyItem): Promise<MethodologyItem> {
    try {
      this.db
        .prepare(
          `INSERT INTO course_methodology_items (${COLUMNS})
           VALUES (@id, @courseId, @text, @done, @sortOrder, @createdAt, @updatedAt)
           ON CONFLICT(id) DO UPDATE SET
             text = excluded.text, done = excluded.done, sort_order = excluded.sort_order,
             updated_at = excluded.updated_at`,
        )
        .run({ ...item, done: item.done ? 1 : 0 });
    } catch (error) {
      throw mapSqliteError(error, 'saveMethodologyItem');
    }
    return (await this.find(item.id)) as MethodologyItem;
  }

  async remove(itemId: string): Promise<void> {
    this.db.prepare('DELETE FROM course_methodology_items WHERE id = ?').run(itemId);
  }
}
