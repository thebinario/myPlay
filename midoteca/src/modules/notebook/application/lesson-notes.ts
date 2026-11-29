import { NotFoundError, ValidationError } from '../../../core/errors';
import {
  captureBaseName,
  capturePng,
  capturePosition,
  LESSON_CAPTURES_FOLDER,
} from '../domain/captures';
import type { LessonCapture, LessonNoteHistoryEntry, LessonNoteView } from '../domain/entities';
import { notesMarkdown } from '../domain/notes';
import type {
  CaptureFileStore,
  CourseFolderLocator,
  LessonContext,
  LessonLocator,
  LessonNoteRepository,
  NotesFileStore,
} from '../domain/ports';

export interface LessonNotesDependencies {
  lessonNotes: LessonNoteRepository;
  lessons: LessonLocator;
  courses: CourseFolderLocator;
  notes: NotesFileStore;
  captures: CaptureFileStore;
  now: () => string;
}

export interface SaveLessonNoteInput {
  lessonId: string;
  markdown: string;
}

export interface LessonNotesHistoryInput {
  courseId: string;
  /** Usually the lesson being watched, already shown in its own editor. */
  excludeLessonId?: string | null;
}

export interface SaveLessonCaptureInput {
  lessonId: string;
  positionSeconds: number;
  /** PNG image, base64-encoded. */
  pngBase64: string;
}

/** Notes of each lesson, the course history and the lesson screenshots. */
export class LessonNotes {
  constructor(private readonly deps: LessonNotesDependencies) {}

  async get(lessonId: string): Promise<LessonNoteView> {
    const lesson = await this.requireLesson(lessonId);
    const note = await this.deps.lessonNotes.find(lesson.lessonId);
    return {
      lessonId: lesson.lessonId,
      courseId: lesson.courseId,
      markdown: note?.markdown ?? '',
      exists: note !== null,
      updatedAt: note?.updatedAt ?? null,
      folderPath: await this.deps.courses.folderOf(lesson.courseId),
    };
  }

  /** Saves the note; blank text removes it, so the history only shows real notes. */
  async save(input: SaveLessonNoteInput): Promise<LessonNoteView> {
    const markdown = notesMarkdown(input?.markdown);
    const lesson = await this.requireLesson(input.lessonId);
    if (!markdown.trim()) {
      await this.deps.lessonNotes.remove(lesson.lessonId);
    } else {
      const now = this.deps.now();
      const current = await this.deps.lessonNotes.find(lesson.lessonId);
      await this.deps.lessonNotes.save({
        lessonId: lesson.lessonId,
        markdown,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      });
    }
    return this.get(lesson.lessonId);
  }

  async history(input: LessonNotesHistoryInput): Promise<LessonNoteHistoryEntry[]> {
    const courseId = input?.courseId;
    if (typeof courseId !== 'string' || !courseId) throw new ValidationError('Informe o curso');
    if (!(await this.deps.courses.exists(courseId))) {
      throw new NotFoundError('Curso não encontrado');
    }
    const entries = await this.deps.lessonNotes.listByCourse(courseId);
    return entries.filter((entry) => entry.lessonId !== input.excludeLessonId);
  }

  async saveCapture(input: SaveLessonCaptureInput): Promise<LessonCapture> {
    const bytes = capturePng(input?.pngBase64);
    const positionSeconds = capturePosition(input.positionSeconds);
    const lesson = await this.requireLesson(input.lessonId);
    const folder = await this.deps.courses.folderOf(lesson.courseId);
    if (!folder || !(await this.deps.notes.folderReachable(folder))) {
      throw new ValidationError('A pasta deste curso não está acessível para salvar a captura');
    }
    const { fileName, absolutePath } = await this.deps.captures.writeNew(
      folder,
      LESSON_CAPTURES_FOLDER,
      captureBaseName(lesson.lessonTitle, positionSeconds),
      bytes,
    );
    return {
      lessonId: lesson.lessonId,
      fileName,
      relativePath: `${LESSON_CAPTURES_FOLDER}/${fileName}`,
      absolutePath,
      positionSeconds,
    };
  }

  private async requireLesson(lessonId: unknown): Promise<LessonContext> {
    if (typeof lessonId !== 'string' || !lessonId) throw new ValidationError('Informe a aula');
    const lesson = await this.deps.lessons.lessonContext(lessonId);
    if (!lesson) throw new NotFoundError('Aula não encontrada');
    return lesson;
  }
}
