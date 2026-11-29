import { NotFoundError, ValidationError } from '../../../../core/errors';
import { newId } from '../../../../core/ids';
import {
  validateAnnotation,
  type DocumentAnnotation,
  type SaveAnnotationInput,
} from '../../domain/annotations';
import type { DocumentRepository } from '../../domain/ports';

export interface DocumentAnnotationRepository {
  list(documentId: string, page: number | null): Promise<DocumentAnnotation[]>;
  find(id: string): Promise<DocumentAnnotation | null>;
  save(annotation: DocumentAnnotation): Promise<DocumentAnnotation>;
  remove(id: string): Promise<void>;
}

export interface DocumentAnnotationDependencies {
  annotations: DocumentAnnotationRepository;
  documents: Pick<DocumentRepository, 'findById'>;
  now: () => string;
}

export interface ListAnnotationsInput {
  documentId: string;
  /** Only this page; all pages when omitted. */
  page?: number | null;
}

/** Highlights, text and pen strokes over PDFs, kept apart from the file. */
export class DocumentAnnotationService {
  constructor(private readonly deps: DocumentAnnotationDependencies) {}

  async list(input: ListAnnotationsInput): Promise<DocumentAnnotation[]> {
    await this.requireDocument(input?.documentId);
    const page = input.page ?? null;
    if (page !== null && (!Number.isInteger(page) || page < 1)) {
      throw new ValidationError('Página inválida');
    }
    return this.deps.annotations.list(input.documentId, page);
  }

  /** Creates the annotation, or updates it when `id` is given. */
  async save(input: SaveAnnotationInput): Promise<DocumentAnnotation> {
    const valid = validateAnnotation(input);
    await this.requireDocument(input.documentId);
    const now = this.deps.now();
    const current = input.id ? await this.deps.annotations.find(input.id) : null;
    if (input.id && (!current || current.documentId !== input.documentId)) {
      throw new NotFoundError('Anotação não encontrada');
    }
    return this.deps.annotations.save({
      id: current?.id ?? newId(),
      documentId: input.documentId,
      ...valid,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    });
  }

  async remove(annotationId: string): Promise<void> {
    if (typeof annotationId !== 'string' || !annotationId) {
      throw new ValidationError('Informe a anotação');
    }
    if (!(await this.deps.annotations.find(annotationId))) {
      throw new NotFoundError('Anotação não encontrada');
    }
    await this.deps.annotations.remove(annotationId);
  }

  private async requireDocument(documentId: unknown): Promise<void> {
    if (typeof documentId !== 'string' || !documentId) {
      throw new ValidationError('Informe o documento');
    }
    if (!(await this.deps.documents.findById(documentId))) {
      throw new NotFoundError('Documento não encontrado');
    }
  }
}
