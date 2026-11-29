import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import type {
  DocumentAnnotationsRepository,
  DocumentAnnotationView,
  SaveAnnotationCommand,
} from '@/modules/documents/domain/annotations';

/** Adapter IPC das anotações do PDF (`documents.annotations.*`). */
export class IpcDocumentAnnotationsRepository implements DocumentAnnotationsRepository {
  readonly available = true;

  constructor(private readonly bridge: MidotecaBridge) {}

  async list(documentId: string, page: number): Promise<DocumentAnnotationView[]> {
    const annotations = await this.bridge.invoke('documents.annotations.list', {
      documentId,
      page,
    });
    return annotations as DocumentAnnotationView[];
  }

  async save(command: SaveAnnotationCommand): Promise<DocumentAnnotationView> {
    const annotation = await this.bridge.invoke('documents.annotations.save', command);
    return annotation as DocumentAnnotationView;
  }

  async remove(annotationId: string): Promise<void> {
    await this.bridge.invoke('documents.annotations.remove', { annotationId });
  }
}
