import { NotFoundError, ValidationError } from '../../../core/errors';
import { newId } from '../../../core/ids';
import type { CourseNotes, MethodologyItem } from '../domain/entities';
import { methodologyText } from '../domain/methodology';
import { COURSE_NOTES_FILE, notesMarkdown } from '../domain/notes';
import type {
  CourseFolderLocator,
  MethodologyRepository,
  NotesFile,
  NotesFileStore,
} from '../domain/ports';

export interface CourseNotebookDependencies {
  methodology: MethodologyRepository;
  courses: CourseFolderLocator;
  notes: NotesFileStore;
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
  constructor(private readonly deps: CourseNotebookDependencies) {}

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
    if (!folder) return notesView(courseId, false, null);
    return notesView(courseId, true, await this.deps.notes.read(folder, COURSE_NOTES_FILE));
  }

  async saveNotes(input: SaveCourseNotesInput): Promise<CourseNotes> {
    const markdown = notesMarkdown(input?.markdown);
    const folder = await this.reachableFolder(input.courseId);
    if (!folder) {
      throw new ValidationError('A pasta deste curso não está acessível para salvar as notas');
    }
    const file = await this.deps.notes.write(folder, COURSE_NOTES_FILE, markdown);
    return notesView(input.courseId, true, file);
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

function notesView(courseId: string, available: boolean, file: NotesFile | null): CourseNotes {
  return {
    courseId,
    available,
    fileName: COURSE_NOTES_FILE,
    markdown: file?.content ?? '',
    exists: file !== null,
    updatedAt: file?.modifiedAt ?? null,
  };
}
