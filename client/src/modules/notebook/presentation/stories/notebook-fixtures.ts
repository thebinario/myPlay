import type {
  CourseNotesView,
  MethodologyItemView,
  NotebookRepository,
} from '@/modules/notebook/domain/notebook';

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
  };
  const wait = () => new Promise((resolve) => setTimeout(resolve, state.delayMs ?? 0));
  const notesView = (courseId: string): CourseNotesView => ({
    courseId,
    available: notesAvailable,
    fileName: 'notas.md',
    markdown: notes ?? '',
    exists: notes !== null,
    updatedAt: notes === null ? null : '2026-11-29T12:00:00.000Z',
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
  };
  return repository;
}
