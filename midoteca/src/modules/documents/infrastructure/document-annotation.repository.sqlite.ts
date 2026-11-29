import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import { mapSqliteError } from '../../../platform/persistence/sqlite/errors';
import type { AnnotationKind, DocumentAnnotation } from '../domain/annotations';
import type { DocumentAnnotationRepository } from '../application/services/document-annotation-service';

interface AnnotationRow {
  id: string;
  document_id: string;
  page: number;
  kind: string;
  color: string;
  data: string;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, document_id, page, kind, color, data, created_at, updated_at';

const mapAnnotation = (row: AnnotationRow): DocumentAnnotation => ({
  id: row.id,
  documentId: row.document_id,
  page: row.page,
  kind: row.kind as AnnotationKind,
  color: row.color,
  data: JSON.parse(row.data) as DocumentAnnotation['data'],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export class SqliteDocumentAnnotationRepository implements DocumentAnnotationRepository {
  constructor(private readonly db: SqliteDatabase) {}

  async list(documentId: string, page: number | null): Promise<DocumentAnnotation[]> {
    const rows = (
      page === null
        ? this.db
            .prepare(
              `SELECT ${COLUMNS} FROM document_annotations WHERE document_id = ?
               ORDER BY page, created_at, rowid`,
            )
            .all(documentId)
        : this.db
            .prepare(
              `SELECT ${COLUMNS} FROM document_annotations WHERE document_id = ? AND page = ?
               ORDER BY created_at, rowid`,
            )
            .all(documentId, page)
    ) as AnnotationRow[];
    return rows.map(mapAnnotation);
  }

  async find(id: string): Promise<DocumentAnnotation | null> {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM document_annotations WHERE id = ?`)
      .get(id) as AnnotationRow | undefined;
    return row ? mapAnnotation(row) : null;
  }

  async save(annotation: DocumentAnnotation): Promise<DocumentAnnotation> {
    try {
      this.db
        .prepare(
          `INSERT INTO document_annotations (${COLUMNS})
           VALUES (@id, @documentId, @page, @kind, @color, @data, @createdAt, @updatedAt)
           ON CONFLICT(id) DO UPDATE SET
             page = excluded.page, kind = excluded.kind, color = excluded.color,
             data = excluded.data, updated_at = excluded.updated_at`,
        )
        .run({ ...annotation, data: JSON.stringify(annotation.data) });
    } catch (error) {
      throw mapSqliteError(error, 'saveDocumentAnnotation');
    }
    return (await this.find(annotation.id)) as DocumentAnnotation;
  }

  async remove(id: string): Promise<void> {
    this.db.prepare('DELETE FROM document_annotations WHERE id = ?').run(id);
  }
}
