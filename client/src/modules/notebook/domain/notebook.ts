/**
 * Caderno do curso como o núcleo entrega (`notebook.*`): a checklist de
 * metodologia (SQLite), as notas do curso (arquivo `notas.md` da pasta do
 * curso), as notas de cada aula e as capturas da aula (salvas em `capturas/`
 * na pasta do curso). Validação e persistência ficam no backend.
 */
export interface MethodologyItemView {
  id: string;
  courseId: string;
  text: string;
  done: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseNotesView {
  courseId: string;
  /** false: curso sem pasta (manual) ou pasta inacessível (disco desconectado). */
  available: boolean;
  fileName: string;
  markdown: string;
  exists: boolean;
  updatedAt: string | null;
  /** Pasta do curso, para mostrar capturas referenciadas (`capturas/…png`). */
  folderPath: string | null;
}

export interface LessonNoteView {
  lessonId: string;
  courseId: string;
  markdown: string;
  exists: boolean;
  updatedAt: string | null;
  folderPath: string | null;
}

/** Nota de outra aula do curso (histórico), na ordem do curso. */
export interface LessonNoteHistoryEntryView {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  markdown: string;
  updatedAt: string;
}

export interface LessonCaptureView {
  lessonId: string;
  fileName: string;
  /** Relativo à pasta do curso (`capturas/Aula 1 - 05m12s.png`). */
  relativePath: string;
  absolutePath: string;
  positionSeconds: number;
}

export interface UpdateMethodologyItemCommand {
  itemId: string;
  text?: string;
  done?: boolean;
}

export interface NotebookRepository {
  readonly available: boolean;
  listMethodology(courseId: string): Promise<MethodologyItemView[]>;
  addMethodologyItem(courseId: string, text: string): Promise<MethodologyItemView>;
  updateMethodologyItem(command: UpdateMethodologyItemCommand): Promise<MethodologyItemView>;
  removeMethodologyItem(itemId: string): Promise<void>;
  getNotes(courseId: string): Promise<CourseNotesView>;
  saveNotes(courseId: string, markdown: string): Promise<CourseNotesView>;
  getLessonNote(lessonId: string): Promise<LessonNoteView>;
  saveLessonNote(lessonId: string, markdown: string): Promise<LessonNoteView>;
  lessonNotesHistory(
    courseId: string,
    excludeLessonId?: string | null,
  ): Promise<LessonNoteHistoryEntryView[]>;
  /** Salva a captura (PNG em base64) em `capturas/` na pasta do curso. */
  saveLessonCapture(
    lessonId: string,
    positionSeconds: number,
    pngBase64: string,
  ): Promise<LessonCaptureView>;
  /** Copia a captura para a área de transferência do sistema. */
  copyCapture(pngBase64: string): Promise<void>;
}

const unavailable = async (): Promise<never> => {
  throw new Error('O caderno do curso só está disponível no aplicativo desktop');
};

/** Sem núcleo (web/Storybook sem fake): o caderno fica indisponível. */
export const unavailableNotebook: NotebookRepository = {
  available: false,
  listMethodology: async () => [],
  addMethodologyItem: unavailable,
  updateMethodologyItem: unavailable,
  removeMethodologyItem: unavailable,
  getNotes: async (courseId) => ({
    courseId,
    available: false,
    fileName: 'notas.md',
    markdown: '',
    exists: false,
    updatedAt: null,
    folderPath: null,
  }),
  saveNotes: unavailable,
  getLessonNote: unavailable,
  saveLessonNote: unavailable,
  lessonNotesHistory: async () => [],
  saveLessonCapture: unavailable,
  copyCapture: unavailable,
};
