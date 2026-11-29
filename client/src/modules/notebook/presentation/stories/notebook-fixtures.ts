import type {
  CourseNotesView,
  LessonCaptureView,
  LessonNoteHistoryEntryView,
  LessonNoteView,
  MethodologyItemView,
  NotebookRepository,
} from '@/modules/notebook/domain/notebook';

/** Pasta do curso nas fixtures (as capturas ficam em `capturas/`). */
export const sampleFolder = '/HD/Cursos/Web Hacking';

/** 1×1 PNG, usado como "quadro" capturado nas stories e testes. */
export const samplePngBase64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

export const sampleHistory: LessonNoteHistoryEntryView[] = [
  {
    lessonId: 'les-0-1',
    lessonTitle: 'Introdução ao Burp Suite',
    moduleTitle: 'Módulo 1: Ferramentas',
    markdown: '- Proxy em `127.0.0.1:8080`\n- Instalar o certificado CA',
    updatedAt: '2026-11-27T21:10:00.000Z',
  },
  {
    lessonId: 'les-0-2',
    lessonTitle: 'Repeater e Intruder',
    moduleTitle: 'Módulo 1: Ferramentas',
    markdown: '**Intruder** é lento na versão Community — usar o `ffuf`.',
    updatedAt: '2026-11-28T20:00:00.000Z',
  },
];

export const sampleMethodology: MethodologyItemView[] = [
  item('m1', 'Assistir a aula sem pausar', true, 0),
  item('m2', 'Refazer o lab da aula no Hack The Box', false, 1),
  item('m3', 'Anotar comandos e payloads em notas.md', false, 2),
];

export const sampleNotes = `# Web Hacking

## Recon
- \`subfinder -d alvo.com\`
- [x] Enumerar subdomínios
- [ ] Testar *takeover*

> Revisar a aula 3 antes do lab.
`;

function item(id: string, text: string, done: boolean, sortOrder: number): MethodologyItemView {
  return {
    id,
    courseId: 'course-web',
    text,
    done,
    sortOrder,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  };
}

export interface FakeNotebookState {
  methodology?: MethodologyItemView[];
  notes?: string | null;
  /** false: curso sem pasta acessível. */
  notesAvailable?: boolean;
  /** Notas por aula (`lessonId` → Markdown). */
  lessonNotes?: Record<string, string>;
  /** Histórico de notas de outras aulas devolvido pelo "núcleo". */
  history?: LessonNoteHistoryEntryView[];
  /** Atraso das respostas (ms), para ver estados de carregamento. */
  delayMs?: number;
}

/** Caderno em memória que imita o núcleo (ordem, validação mínima, arquivo de notas). */
export function createFakeNotebookRepository(state: FakeNotebookState = {}) {
  let items = (state.methodology ?? []).map((entry) => ({ ...entry }));
  let notes: string | null = state.notes ?? null;
  const notesAvailable = state.notesAvailable ?? true;
  let next = items.length + 1;
  const calls = {
    add: [] as [string, string][],
    update: [] as unknown[],
    remove: [] as string[],
    saveNotes: [] as [string, string][],
    saveLessonNote: [] as [string, string][],
    history: [] as [string, string | null | undefined][],
    captures: [] as [string, number][],
    copies: [] as string[],
  };
  const lessonNotes: Record<string, string> = { ...(state.lessonNotes ?? {}) };
  const folderPath = notesAvailable ? sampleFolder : null;
  let captureCount = 0;
  const lessonView = (lessonId: string): LessonNoteView => ({
    lessonId,
    courseId: 'course-web',
    markdown: lessonNotes[lessonId] ?? '',
    exists: lessonId in lessonNotes,
    updatedAt: lessonId in lessonNotes ? '2026-11-29T12:00:00.000Z' : null,
    folderPath,
  });
  const wait = () => new Promise((resolve) => setTimeout(resolve, state.delayMs ?? 0));
  const notesView = (courseId: string): CourseNotesView => ({
    courseId,
    available: notesAvailable,
    fileName: 'notas.md',
    markdown: notes ?? '',
    exists: notes !== null,
    updatedAt: notes === null ? null : '2026-11-29T12:00:00.000Z',
    folderPath,
  });

  const repository: NotebookRepository & { calls: typeof calls } = {
    available: true,
    calls,
    async listMethodology(courseId) {
      await wait();
      return items.filter((entry) => entry.courseId === courseId);
    },
    async addMethodologyItem(courseId, text) {
      await wait();
      calls.add.push([courseId, text]);
      if (!text.trim()) throw new Error('Descreva o item da metodologia');
      const created = item(`m${next++}`, text.trim(), false, items.length);
      items = [...items, { ...created, courseId }];
      return { ...created, courseId };
    },
    async updateMethodologyItem(command) {
      await wait();
      calls.update.push(command);
      const current = items.find((entry) => entry.id === command.itemId);
      if (!current) throw new Error('Item da metodologia não encontrado');
      const updated = {
        ...current,
        text: command.text?.trim() ?? current.text,
        done: command.done ?? current.done,
      };
      items = items.map((entry) => (entry.id === updated.id ? updated : entry));
      return updated;
    },
    async removeMethodologyItem(itemId) {
      await wait();
      calls.remove.push(itemId);
      items = items.filter((entry) => entry.id !== itemId);
    },
    async getNotes(courseId) {
      await wait();
      return notesView(courseId);
    },
    async saveNotes(courseId, markdown) {
      await wait();
      calls.saveNotes.push([courseId, markdown]);
      if (!notesAvailable) throw new Error('A pasta deste curso não está acessível');
      notes = markdown;
      return notesView(courseId);
    },
    async getLessonNote(lessonId) {
      await wait();
      return lessonView(lessonId);
    },
    async saveLessonNote(lessonId, markdown) {
      await wait();
      calls.saveLessonNote.push([lessonId, markdown]);
      if (markdown.trim()) lessonNotes[lessonId] = markdown;
      else delete lessonNotes[lessonId];
      return lessonView(lessonId);
    },
    async lessonNotesHistory(courseId, excludeLessonId) {
      await wait();
      calls.history.push([courseId, excludeLessonId]);
      return (state.history ?? []).filter((entry) => entry.lessonId !== excludeLessonId);
    },
    async saveLessonCapture(lessonId, positionSeconds): Promise<LessonCaptureView> {
      await wait();
      calls.captures.push([lessonId, positionSeconds]);
      if (!folderPath)
        throw new Error('A pasta deste curso não está acessível para salvar a captura');
      captureCount += 1;
      const fileName = `Aula - captura ${captureCount}.png`;
      return {
        lessonId,
        fileName,
        relativePath: `capturas/${fileName}`,
        absolutePath: `${folderPath}/capturas/${fileName}`,
        positionSeconds,
      };
    },
    async copyCapture(pngBase64) {
      await wait();
      calls.copies.push(pngBase64);
    },
  };
  return repository;
}
