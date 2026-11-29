import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0019 - Remembers what the AI organized, so the folders can overrule it.
 *
 * Purely additive. The folder layout found by the scan is the primary
 * organization; an applied AI suggestion is secondary:
 * - `course_modules.suggested_by_ai` marks modules created by the AI;
 * - `lessons.ai_placed_path` is the lesson file path when the AI placed it.
 *   While the file stays there the AI placement holds; once the files are
 *   reorganized the scan places the lesson by its folder again.
 *
 * Backfill: modules without a folder and with a manual order can only come
 * from an applied suggestion; their manually ordered lessons are AI-placed.
 */
export const migration0019AiPlacement: Migration = {
  id: 19,
  name: '0019-ai-placement',
  up(db: SqliteDatabase): void {
    db.exec(`
      ALTER TABLE course_modules ADD COLUMN suggested_by_ai INTEGER NOT NULL DEFAULT 0
        CHECK (suggested_by_ai IN (0, 1));
      ALTER TABLE lessons ADD COLUMN ai_placed_path TEXT;

      UPDATE course_modules SET suggested_by_ai = 1
       WHERE relative_path IS NULL AND sort_source = 'manual';
      UPDATE lessons SET ai_placed_path = relative_path
       WHERE sort_source = 'manual' AND relative_path IS NOT NULL
         AND module_id IN (SELECT id FROM course_modules WHERE suggested_by_ai = 1);
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec(`
      ALTER TABLE lessons DROP COLUMN ai_placed_path;
      ALTER TABLE course_modules DROP COLUMN suggested_by_ai;
    `);
  },
};
