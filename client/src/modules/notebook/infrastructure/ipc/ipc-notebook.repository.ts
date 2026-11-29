import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import type {
  CourseNotesView,
  LessonCaptureView,
  LessonNoteHistoryEntryView,
  LessonNoteView,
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

  async getLessonNote(lessonId: string): Promise<LessonNoteView> {
    const note: LessonNoteView = await this.bridge.invoke('notebook.lessonNotes.get', { lessonId });
    return note;
  }

  async saveLessonNote(lessonId: string, markdown: string): Promise<LessonNoteView> {
    const note: LessonNoteView = await this.bridge.invoke('notebook.lessonNotes.save', {
      lessonId,
      markdown,
    });
    return note;
  }

  async lessonNotesHistory(
    courseId: string,
    excludeLessonId?: string | null,
  ): Promise<LessonNoteHistoryEntryView[]> {
    const entries: LessonNoteHistoryEntryView[] = await this.bridge.invoke(
      'notebook.lessonNotes.history',
      { courseId, excludeLessonId: excludeLessonId ?? null },
    );
    return entries;
  }

  async saveLessonCapture(
    lessonId: string,
    positionSeconds: number,
    pngBase64: string,
  ): Promise<LessonCaptureView> {
    const capture: LessonCaptureView = await this.bridge.invoke('notebook.captures.save', {
      lessonId,
      positionSeconds,
      pngBase64,
    });
    return capture;
  }

  /** Área de transferência do sistema (Electron); fora dele, a API do navegador. */
  async copyCapture(pngBase64: string): Promise<void> {
    if (this.bridge.copyImage) return this.bridge.copyImage(pngBase64);
    const bytes = Uint8Array.from(atob(pngBase64), (char) => char.charCodeAt(0));
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) }),
    ]);
  }
}
