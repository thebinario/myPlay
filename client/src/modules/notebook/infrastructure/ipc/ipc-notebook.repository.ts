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

  /**
   * As notas da aula e o notas.md se espelham no núcleo: uma leitura disparada
   * logo depois de um salvamento (ex.: trocar de "Esta aula" para "Curso") precisa
   * ver o que foi salvo. As chamadas de notas rodam na ordem em que foram feitas.
   */
  private notesQueue: Promise<unknown> = Promise.resolve();

  private inOrder<T>(method: Parameters<MidotecaBridge['invoke']>[0], params: unknown): Promise<T> {
    const run = () => this.bridge.invoke(method, params as never) as Promise<T>;
    const result = this.notesQueue.then(run, run);
    this.notesQueue = result.catch(() => undefined);
    return result;
  }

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
    return this.inOrder<CourseNotesView>('notebook.notes.get', { courseId });
  }

  async saveNotes(courseId: string, markdown: string): Promise<CourseNotesView> {
    return this.inOrder<CourseNotesView>('notebook.notes.save', { courseId, markdown });
  }

  async getLessonNote(lessonId: string): Promise<LessonNoteView> {
    return this.inOrder<LessonNoteView>('notebook.lessonNotes.get', { lessonId });
  }

  async saveLessonNote(lessonId: string, markdown: string): Promise<LessonNoteView> {
    return this.inOrder<LessonNoteView>('notebook.lessonNotes.save', { lessonId, markdown });
  }

  async lessonNotesHistory(
    courseId: string,
    excludeLessonId?: string | null,
  ): Promise<LessonNoteHistoryEntryView[]> {
    return this.inOrder<LessonNoteHistoryEntryView[]>('notebook.lessonNotes.history', {
      courseId,
      excludeLessonId: excludeLessonId ?? null,
    });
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
