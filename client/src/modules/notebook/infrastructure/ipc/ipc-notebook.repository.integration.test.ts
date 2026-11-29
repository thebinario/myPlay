import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDesktopApi, createMidoteca, type Midoteca } from '@midoteca/core';
import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import { IpcNotebookRepository } from '@/modules/notebook/infrastructure/ipc/ipc-notebook.repository';

/** Núcleo real; só o transporte do Electron é substituído. */
function createInProcessBridge(app: Midoteca): MidotecaBridge {
  const api = createDesktopApi(app);
  return {
    invoke: (async (method, params) => {
      const response = await api.handle({ method, params });
      if (!response.ok) throw new Error(response.error.message);
      return response.data;
    }) as MidotecaBridge['invoke'],
    onEvent: () => () => {},
    pickDirectory: async () => null,
  };
}

describe('IpcNotebookRepository (integração com o núcleo)', () => {
  let dir: string;
  let libraryRoot: string;
  let app: Midoteca;
  let courseId: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'midoteca-notebook-'));
    libraryRoot = join(dir, 'biblioteca');
    mkdirSync(join(libraryRoot, 'Web Hacking', 'Módulo 1'), { recursive: true });
    writeFileSync(join(libraryRoot, 'Web Hacking', 'Módulo 1', 'Aula 1.mp4'), 'a1');
    app = createMidoteca({ databaseFile: join(dir, 'db.sqlite') });
    const source = await app.sources.addSource({ rootPath: libraryRoot });
    await app.indexer.runScan({ sourceId: source.id });
    courseId = (await app.courses.listBySource(source.id))[0].id;
  });

  afterEach(() => {
    app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('mantém a checklist de metodologia do curso', async () => {
    const repository = new IpcNotebookRepository(createInProcessBridge(app));
    const recon = await repository.addMethodologyItem(courseId, 'Recon');
    await repository.addMethodologyItem(courseId, 'Exploração');
    await repository.updateMethodologyItem({ itemId: recon.id, done: true });

    expect(await repository.listMethodology(courseId)).toMatchObject([
      { text: 'Recon', done: true },
      { text: 'Exploração', done: false },
    ]);

    await repository.removeMethodologyItem(recon.id);
    expect((await repository.listMethodology(courseId)).map((i) => i.text)).toEqual(['Exploração']);
  });

  it('anota cada aula, mostra o histórico e salva capturas em capturas/', async () => {
    const repository = new IpcNotebookRepository(createInProcessBridge(app));
    const [module] = await app.courses.listModules(courseId);
    const [lesson] = await app.courses.listLessons(module.id);
    const png =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    await repository.saveLessonNote(lesson.id, '## Aula 1');
    const capture = await repository.saveLessonCapture(lesson.id, 75, png);

    expect(await repository.getLessonNote(lesson.id)).toMatchObject({
      markdown: '## Aula 1',
      folderPath: join(libraryRoot, 'Web Hacking'),
    });
    expect(await repository.lessonNotesHistory(courseId)).toMatchObject([
      { lessonId: lesson.id, markdown: '## Aula 1' },
    ]);
    expect(await repository.lessonNotesHistory(courseId, lesson.id)).toEqual([]);
    expect(capture.relativePath).toBe('capturas/Aula 1 - 01m15s.png');
    expect(readFileSync(capture.absolutePath)).toEqual(Buffer.from(png, 'base64'));
  });

  it('a nota da aula aparece no notas.md e a seção editada lá volta para a aula', async () => {
    const repository = new IpcNotebookRepository(createInProcessBridge(app));
    const [module] = await app.courses.listModules(courseId);
    const [lesson] = await app.courses.listLessons(module.id);

    await repository.saveLessonNote(lesson.id, 'nota da aula');
    const course = await repository.getNotes(courseId);
    expect(course.markdown).toContain('### Aula 1');
    expect(course.markdown).toContain('nota da aula');

    await repository.saveNotes(
      courseId,
      course.markdown.replace('nota da aula', 'editada no curso'),
    );
    expect((await repository.getLessonNote(lesson.id)).markdown).toBe('editada no curso');
  });

  it('ao trocar de nota, a leitura seguinte já vê o que acabou de ser salvo', async () => {
    const repository = new IpcNotebookRepository(createInProcessBridge(app));
    const [module] = await app.courses.listModules(courseId);
    const [lesson] = await app.courses.listLessons(module.id);

    // Como ao sair de "Esta aula" para "Curso": salva sem esperar e já carrega.
    const saving = repository.saveLessonNote(lesson.id, 'digitado agora');
    const course = await repository.getNotes(courseId);
    await saving;

    expect(course.markdown).toContain('digitado agora');
  });

  it('salva as notas em notas.md na pasta do curso', async () => {
    const repository = new IpcNotebookRepository(createInProcessBridge(app));

    const saved = await repository.saveNotes(courseId, '# Web Hacking\n');

    expect(saved).toMatchObject({ available: true, exists: true, fileName: 'notas.md' });
    expect(readFileSync(join(libraryRoot, 'Web Hacking', 'notas.md'), 'utf8')).toBe(
      '# Web Hacking\n',
    );
    expect((await repository.getNotes(courseId)).markdown).toBe('# Web Hacking\n');
  });
});
