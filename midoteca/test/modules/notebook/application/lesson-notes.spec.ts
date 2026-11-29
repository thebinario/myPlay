import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../../src/index';
import { NotFoundError, ValidationError } from '../../../../src/core/errors';
import { LESSON_CAPTURES_FOLDER } from '../../../../src/modules/notebook';
import { createTempDatabase, type TempDatabase } from '../../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');
/** 1×1 PNG. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** Anotações por aula, histórico do curso e capturas da aula na pasta do curso. */
describe('notebook — anotações da aula', () => {
  let temp: TempDatabase;
  let app: Midoteca;
  let library: TempLibrary;
  let courseId: string;
  let lessons: { id: string; title: string }[];

  beforeEach(async () => {
    temp = createTempDatabase();
    app = createMidoteca({ databaseFile: temp.file });
    library = createTempLibrary();
    library.write('Web Hacking/Módulo 1/Aula 1.mp4', 'w1', MTIME);
    library.write('Web Hacking/Módulo 1/Aula 2.mp4', 'w2', MTIME);
    library.write('Web Hacking/Módulo 2/Aula 3.mp4', 'w3', MTIME);
    const source = await app.sources.addSource({ rootPath: library.root });
    await app.indexer.runScan({ sourceId: source.id });
    courseId = (await app.courses.listBySource(source.id))[0].id;
    lessons = [];
    for (const module of await app.courses.listModules(courseId)) {
      lessons.push(...(await app.courses.listLessons(module.id)));
    }
  });

  afterEach(() => {
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  const lesson = (title: string) => lessons.find((l) => l.title === title)!;

  it('cada aula tem a sua anotação, vazia no começo', async () => {
    const note = await app.notebook.getLessonNote(lesson('Aula 1').id);

    expect(note).toMatchObject({
      lessonId: lesson('Aula 1').id,
      courseId,
      markdown: '',
      exists: false,
      folderPath: join(library.root, 'Web Hacking'),
    });
  });

  it('salva a anotação da aula e a lê de volta', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: '## XSS' });

    expect(await app.notebook.getLessonNote(lesson('Aula 1').id)).toMatchObject({
      markdown: '## XSS',
      exists: true,
    });
    expect((await app.notebook.getLessonNote(lesson('Aula 2').id)).markdown).toBe('');
  });

  it('o histórico traz as notas das outras aulas na ordem do curso', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 3').id, markdown: 'nota 3' });
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'nota 1' });
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 2').id, markdown: 'nota 2' });
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 2').id, markdown: '   ' });

    const history = await app.notebook.lessonNotesHistory({
      courseId,
      excludeLessonId: lesson('Aula 3').id,
    });

    expect(history).toMatchObject([
      {
        lessonId: lesson('Aula 1').id,
        lessonTitle: 'Aula 1',
        moduleTitle: 'Módulo 1',
        markdown: 'nota 1',
      },
    ]);
  });

  it('salva a captura da aula em capturas/ na pasta do curso', async () => {
    const capture = await app.notebook.saveLessonCapture({
      lessonId: lesson('Aula 1').id,
      positionSeconds: 312.4,
      pngBase64: PNG_BASE64,
    });
    const again = await app.notebook.saveLessonCapture({
      lessonId: lesson('Aula 1').id,
      positionSeconds: 312.9,
      pngBase64: PNG_BASE64,
    });

    expect(capture).toMatchObject({
      fileName: 'Aula 1 - 05m12s.png',
      relativePath: `${LESSON_CAPTURES_FOLDER}/Aula 1 - 05m12s.png`,
    });
    expect(again.fileName).toBe('Aula 1 - 05m12s (2).png');
    const file = join(library.root, 'Web Hacking', LESSON_CAPTURES_FOLDER, capture.fileName);
    expect(readFileSync(file)).toEqual(Buffer.from(PNG_BASE64, 'base64'));
    expect(capture.absolutePath).toBe(file);
  });

  it('as capturas não viram conteúdo do curso ao reescanear', async () => {
    await app.notebook.saveLessonCapture({
      lessonId: lesson('Aula 1').id,
      positionSeconds: 1,
      pngBase64: PNG_BASE64,
    });
    const sourceId = (await app.courses.findById(courseId))!.sourceId!;
    await app.indexer.runScan({ sourceId });

    const titles: string[] = [];
    for (const module of await app.courses.listModules(courseId)) {
      titles.push(...(await app.courses.listLessons(module.id)).map((l) => l.title));
    }
    expect(titles.sort()).toEqual(['Aula 1', 'Aula 2', 'Aula 3']);
    expect((await app.courses.listBySource(sourceId)).length).toBe(1);
  });

  it('recusa aula inexistente e imagem que não é PNG', async () => {
    await expect(app.notebook.getLessonNote('nope')).rejects.toThrow(NotFoundError);
    await expect(
      app.notebook.saveLessonCapture({
        lessonId: lesson('Aula 1').id,
        positionSeconds: 0,
        pngBase64: Buffer.from('não é imagem').toString('base64'),
      }),
    ).rejects.toThrow(ValidationError);
    expect(existsSync(join(library.root, 'Web Hacking', LESSON_CAPTURES_FOLDER))).toBe(false);
  });
});
