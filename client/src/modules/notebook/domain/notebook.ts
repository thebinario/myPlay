/**
 * Caderno do curso como o núcleo entrega (`notebook.*`): a checklist de
 * metodologia (SQLite) e as notas em Markdown, salvas pelo núcleo no arquivo
 * `notas.md` da pasta do curso. Validação e persistência ficam no backend.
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
  }),
  saveNotes: unavailable,
};
