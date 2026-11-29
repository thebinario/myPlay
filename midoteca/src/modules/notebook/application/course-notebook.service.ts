import { NotFoundError, ValidationError } from '../../../core/errors';
import { newId } from '../../../core/ids';
import type {
  CourseNotes,
  LessonCapture,
  LessonNoteHistoryEntry,
  LessonNoteView,
  MethodologyItem,
} from '../domain/entities';
import { methodologyText } from '../domain/methodology';
import { COURSE_NOTES_FILE, notesMarkdown } from '../domain/notes';
import type {
  CaptureFileStore,
  CourseFolderLocator,
  LessonLocator,
  LessonNoteRepository,
  MethodologyRepository,
  NotesFile,
  NotesFileStore,
} from '../domain/ports';
import {
  LessonNotes,
  type LessonNotesHistoryInput,
  type SaveLessonCaptureInput,
  type SaveLessonNoteInput,
} from './lesson-notes';

export interface CourseNotebookDependencies {
  methodology: MethodologyRepository;
  courses: CourseFolderLocator;
  notes: NotesFileStore;
  lessonNotes: LessonNoteRepository;
  lessons: LessonLocator;
  captures: CaptureFileStore;
  now: () => string;
}

export interface AddMethodologyItemInput {
  courseId: string;
  text: string;
}

export interface UpdateMethodologyItemInput {
  itemId: string;
  text?: string;
  done?: boolean;
}

export interface SaveCourseNotesInput {
  courseId: string;
  markdown: string;
}

/** Course notebook: methodology checklist and Markdown notes of each course. */
export class CourseNotebookService {
  private readonly lessonNotes: LessonNotes;

  constructor(private readonly deps: CourseNotebookDependencies) {
    this.lessonNotes = new LessonNotes(deps);
  }

  getLessonNote(lessonId: string): Promise<LessonNoteView> {
    return this.lessonNotes.get(lessonId);
  }

  saveLessonNote(input: SaveLessonNoteInput): Promise<LessonNoteView> {
    return this.lessonNotes.save(input);
  }

  /** Notes of the other lessons of the course, in course order. */
  lessonNotesHistory(input: LessonNotesHistoryInput): Promise<LessonNoteHistoryEntry[]> {
    return this.lessonNotes.history(input);
  }

  /** Saves a screenshot of the lesson in `capturas/` of the course folder. */
  saveLessonCapture(input: SaveLessonCaptureInput): Promise<LessonCapture> {
    return this.lessonNotes.saveCapture(input);
  }

  async listMethodology(courseId: string): Promise<MethodologyItem[]> {
    await this.requireCourse(courseId);
    return this.deps.methodology.list(courseId);
  }

  async addMethodologyItem(input: AddMethodologyItemInput): Promise<MethodologyItem> {
    const text = methodologyText(input?.text);
    await this.requireCourse(input.courseId);
    const now = this.deps.now();
    return this.deps.methodology.save({
      id: newId(),
      courseId: input.courseId,
      text,
      done: false,
      sortOrder: await this.deps.methodology.nextSortOrder(input.courseId),
      createdAt: now,
      updatedAt: now,
    });
  }

  async updateMethodologyItem(input: UpdateMethodologyItemInput): Promise<MethodologyItem> {
    const item = await this.requireItem(input?.itemId);
    if (input.done !== undefined && typeof input.done !== 'boolean') {
      throw new ValidationError('Estado inválido do item');
    }
    return this.deps.methodology.save({
      ...item,
      text: input.text === undefined ? item.text : methodologyText(input.text),
      done: input.done ?? item.done,
      updatedAt: this.deps.now(),
    });
  }

  async removeMethodologyItem(itemId: string): Promise<void> {
    await this.requireItem(itemId);
    await this.deps.methodology.remove(itemId);
  }

  async getNotes(courseId: string): Promise<CourseNotes> {
    const folder = await this.reachableFolder(courseId);
    if (!folder) return notesView(courseId, null, null);
    return notesView(courseId, folder, await this.deps.notes.read(folder, COURSE_NOTES_FILE));
  }

  async saveNotes(input: SaveCourseNotesInput): Promise<CourseNotes> {
    const markdown = notesMarkdown(input?.markdown);
    const folder = await this.reachableFolder(input.courseId);
    if (!folder) {
      throw new ValidationError('A pasta deste curso não está acessível para salvar as notas');
    }
    const file = await this.deps.notes.write(folder, COURSE_NOTES_FILE, markdown);
    // As seções das aulas editadas aqui atualizam as notas daquelas aulas.
    await this.lessonNotes.syncFromCourseNotes(input.courseId, file);
    return notesView(input.courseId, folder, file);
  }

  private async reachableFolder(courseId: string): Promise<string | null> {
    await this.requireCourse(courseId);
    const folder = await this.deps.courses.folderOf(courseId);
    if (!folder || !(await this.deps.notes.folderReachable(folder))) return null;
    return folder;
  }

  private async requireCourse(courseId: unknown): Promise<void> {
    if (typeof courseId !== 'string' || !courseId) throw new ValidationError('Informe o curso');
    if (!(await this.deps.courses.exists(courseId))) {
      throw new NotFoundError('Curso não encontrado');
    }
  }

  private async requireItem(itemId: unknown): Promise<MethodologyItem> {
    if (typeof itemId !== 'string' || !itemId) throw new ValidationError('Informe o item');
    const item = await this.deps.methodology.find(itemId);
    if (!item) throw new NotFoundError('Item da metodologia não encontrado');
    return item;
  }
}

function notesView(courseId: string, folder: string | null, file: NotesFile | null): CourseNotes {
  return {
    courseId,
    available: folder !== null,
    folderPath: folder,
    fileName: COURSE_NOTES_FILE,
    markdown: file?.content ?? '',
    exists: file !== null,
    updatedAt: file?.modifiedAt ?? null,
  };
}
