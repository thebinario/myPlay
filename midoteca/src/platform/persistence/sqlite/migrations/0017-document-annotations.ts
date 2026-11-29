import type { SqliteDatabase } from '../database';
import type { Migration } from './types';

/**
 * 0017 - Annotations drawn over PDFs (highlight, text, pen).
 *
 * Purely additive. The PDF file is never modified: annotations live here, in
 * page coordinates normalized to 0..1, and are drawn over the page on open.
 */
export const migration0017DocumentAnnotations: Migration = {
  id: 17,
  name: '0017-document-annotations',
  up(db: SqliteDatabase): void {
    db.exec(`
      CREATE TABLE document_annotations (
        id          TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        page        INTEGER NOT NULL CHECK (page >= 1),
        kind        TEXT NOT NULL CHECK (kind IN ('highlight', 'text', 'ink')),
        color       TEXT NOT NULL,
        data        TEXT NOT NULL,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      );
      CREATE INDEX ix_document_annotations_page
        ON document_annotations(document_id, page, created_at);
    `);
  },
  down(db: SqliteDatabase): void {
    db.exec(`
      DROP INDEX IF EXISTS ix_document_annotations_page;
      DROP TABLE IF EXISTS document_annotations;
    `);
  },
};
