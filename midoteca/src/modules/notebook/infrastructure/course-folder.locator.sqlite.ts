import { isAbsolute, relative, resolve } from 'node:path';
import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import type { CourseFolderLocator } from '../domain/ports';

interface FolderRow {
  relative_path: string | null;
  root_path: string | null;
}

/** Course folder = library root + course relative path (discovered courses only). */
export class SqliteCourseFolderLocator implements CourseFolderLocator {
  constructor(private readonly db: SqliteDatabase) {}

  async exists(courseId: string): Promise<boolean> {
    return this.db.prepare('SELECT 1 FROM courses WHERE id = ?').get(courseId) !== undefined;
  }

  async folderOf(courseId: string): Promise<string | null> {
    const row = this.db
      .prepare(
        `SELECT c.relative_path, s.root_path
         FROM courses c LEFT JOIN library_sources s ON s.id = c.source_id
         WHERE c.id = ?`,
      )
      .get(courseId) as FolderRow | undefined;
    if (!row?.root_path || row.relative_path === null) return null;
    const root = resolve(row.root_path);
    const folder = resolve(root, row.relative_path);
    const inside = relative(root, folder);
    // Never leave the library root, whatever the stored path says.
    if (inside.startsWith('..') || isAbsolute(inside)) return null;
    return folder;
  }
}
