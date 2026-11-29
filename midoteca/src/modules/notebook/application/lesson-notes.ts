import { NotFoundError, ValidationError } from '../../../core/errors';
import {
  captureBaseName,
  capturePng,
  capturePosition,
  LESSON_CAPTURES_FOLDER,
} from '../domain/captures';
import type { LessonCapture, LessonNoteHistoryEntry, LessonNoteView } from '../domain/entities';
import {
  parseLessonSections,
  sameSectionContent,
  upsertLessonSection,
} from '../domain/lesson-sections';
import { COURSE_NOTES_FILE, notesMarkdown } from '../domain/notes';
import type {
  CaptureFileStore,
  CourseFolderLocator,
  LessonContext,
  LessonLocator,
  LessonNoteRepository,
  NotesFile,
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

/**
 * Notes of each lesson, the course history and the lesson screenshots.
 *
 * Each lesson note is mirrored in its own section of the course `notas.md`:
 * saving the note rewrites that section in place, and editing the section in
 * `notas.md` (in the app or outside it) updates the note of that lesson only.
 */
export class LessonNotes {
  constructor(private readonly deps: LessonNotesDependencies) {}

  async get(lessonId: string): Promise<LessonNoteView> {
    const lesson = await this.requireLesson(lessonId);
    await this.pullFromCourseNotes(lesson.courseId);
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
    await this.pushToCourseNotes(lesson, markdown);
    return this.get(lesson.lessonId);
  }

  async history(input: LessonNotesHistoryInput): Promise<LessonNoteHistoryEntry[]> {
    const courseId = input?.courseId;
    if (typeof courseId !== 'string' || !courseId) throw new ValidationError('Informe o curso');
    if (!(await this.deps.courses.exists(courseId))) {
      throw new NotFoundError('Curso não encontrado');
    }
    await this.pullFromCourseNotes(courseId);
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

  /**
   * Applies the lesson sections of `notas.md` to the lesson notes of the course.
   * A section only wins over a note saved after the file was last modified, so a
   * stale file (e.g. a disk that was offline) never overwrites a newer note.
   * Sections of unknown lessons or of other courses are ignored; a missing
   * section leaves the note untouched.
   */
  async syncFromCourseNotes(courseId: string, file: NotesFile): Promise<void> {
    for (const [lessonId, content] of parseLessonSections(file.content)) {
      const lesson = await this.deps.lessons.lessonContext(lessonId);
      if (!lesson || lesson.courseId !== courseId) continue;
      const note = await this.deps.lessonNotes.find(lessonId);
      if (
        note &&
        (sameSectionContent(note.markdown, content) || note.updatedAt > file.modifiedAt)
      ) {
        continue;
      }
      if (!content.trim()) {
        if (note) await this.deps.lessonNotes.remove(lessonId);
        continue;
      }
      await this.deps.lessonNotes.save({
        lessonId,
        markdown: content,
        createdAt: note?.createdAt ?? file.modifiedAt,
        updatedAt: file.modifiedAt,
      });
    }
  }

  private async pullFromCourseNotes(courseId: string): Promise<void> {
    const folder = await this.reachableFolder(courseId);
    const file = folder ? await this.deps.notes.read(folder, COURSE_NOTES_FILE) : null;
    if (file) await this.syncFromCourseNotes(courseId, file);
  }

  /** Rewrites the lesson section of `notas.md` (no-op when the folder is offline). */
  private async pushToCourseNotes(lesson: LessonContext, markdown: string): Promise<void> {
    const folder = await this.reachableFolder(lesson.courseId);
    if (!folder) return;
    const current = (await this.deps.notes.read(folder, COURSE_NOTES_FILE))?.content ?? '';
    const next = upsertLessonSection(current, {
      lessonId: lesson.lessonId,
      heading: lesson.lessonTitle,
      content: markdown,
    });
    if (next !== current) await this.deps.notes.write(folder, COURSE_NOTES_FILE, next);
  }

  private async reachableFolder(courseId: string): Promise<string | null> {
    const folder = await this.deps.courses.folderOf(courseId);
    return folder && (await this.deps.notes.folderReachable(folder)) ? folder : null;
  }

  private async requireLesson(lessonId: unknown): Promise<LessonContext> {
    if (typeof lessonId !== 'string' || !lessonId) throw new ValidationError('Informe a aula');
    const lesson = await this.deps.lessons.lessonContext(lessonId);
    if (!lesson) throw new NotFoundError('Aula não encontrada');
    return lesson;
  }
}
