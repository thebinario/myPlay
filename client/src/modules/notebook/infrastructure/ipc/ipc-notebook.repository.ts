import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import type {
  CourseNotesView,
  MethodologyItemView,
  NotebookRepository,
  UpdateMethodologyItemCommand,
} from '@/modules/notebook/domain/notebook';

/** Adapter IPC do caderno do curso (`notebook.*`). */
export class IpcNotebookRepository implements NotebookRepository {
  readonly available = true;

  constructor(private readonly bridge: MidotecaBridge) {}

  async listMethodology(courseId: string): Promise<MethodologyItemView[]> {
    const items: MethodologyItemView[] = await this.bridge.invoke('notebook.methodology.list', {
      courseId,
    });
    return items;
  }

  async addMethodologyItem(courseId: string, text: string): Promise<MethodologyItemView> {
    const item: MethodologyItemView = await this.bridge.invoke('notebook.methodology.add', {
      courseId,
      text,
    });
    return item;
  }

  async updateMethodologyItem(command: UpdateMethodologyItemCommand): Promise<MethodologyItemView> {
    const item: MethodologyItemView = await this.bridge.invoke(
      'notebook.methodology.update',
      command,
    );
    return item;
  }

  async removeMethodologyItem(itemId: string): Promise<void> {
    await this.bridge.invoke('notebook.methodology.remove', { itemId });
  }

  async getNotes(courseId: string): Promise<CourseNotesView> {
    const notes: CourseNotesView = await this.bridge.invoke('notebook.notes.get', { courseId });
    return notes;
  }

  async saveNotes(courseId: string, markdown: string): Promise<CourseNotesView> {
    const notes: CourseNotesView = await this.bridge.invoke('notebook.notes.save', {
      courseId,
      markdown,
    });
    return notes;
  }
}
