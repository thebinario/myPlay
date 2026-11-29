import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../../src/index';
import { createTempDatabase, type TempDatabase } from '../../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');

/**
 * A nota de cada aula aparece numa seção própria do notas.md do curso, e
 * editar essa seção no notas.md atualiza a nota daquela aula (e só dela).
 */
describe('notebook — nota da aula refletida no notas.md e vice-versa', () => {
  let temp: TempDatabase;
  let app: Midoteca;
  let library: TempLibrary;
  let courseId: string;
  let lessons: { id: string; title: string }[];
  let notesFile: string;

  beforeEach(async () => {
    temp = createTempDatabase();
    app = createMidoteca({ databaseFile: temp.file });
    library = createTempLibrary();
    library.write('Web Hacking/Módulo 1/Aula 1.mp4', 'w1', MTIME);
    library.write('Web Hacking/Módulo 1/Aula 2.mp4', 'w2', MTIME);
    library.write('Outro Curso/Módulo 1/Aula X.mp4', 'ox', MTIME);
    const source = await app.sources.addSource({ rootPath: library.root });
    await app.indexer.runScan({ sourceId: source.id });
    const courses = await app.courses.listBySource(source.id);
    courseId = courses.find((c) => c.title === 'Web Hacking')!.id;
    lessons = [];
    for (const course of courses) {
      for (const module of await app.courses.listModules(course.id)) {
        lessons.push(...(await app.courses.listLessons(module.id)));
      }
    }
    notesFile = join(library.root, 'Web Hacking', 'notas.md');
  });

  afterEach(() => {
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  const lesson = (title: string) => lessons.find((l) => l.title === title)!;
  const notesOnDisk = () => readFileSync(notesFile, 'utf8');
  const courseNotes = async () => (await app.notebook.getNotes(courseId)).markdown;

  it('salvar a nota da aula cria a seção dela no notas.md, sem perder o que já havia', async () => {
    await app.notebook.saveNotes({ courseId, markdown: '# Web Hacking\n\nMinhas notas.\n' });

    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: '- XSS no q' });

    const markdown = await courseNotes();
    expect(markdown.startsWith('# Web Hacking\n\nMinhas notas.\n')).toBe(true);
    expect(markdown).toContain('### Aula 1\n');
    expect(markdown).toContain('- XSS no q');
    expect(notesOnDisk()).toBe(markdown);
  });

  it('editar de novo a nota da aula atualiza a seção no mesmo lugar', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'v1' });
    await app.notebook.saveNotes({ courseId, markdown: `${await courseNotes()}\n## Conclusão\n` });

    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'v2' });

    const markdown = await courseNotes();
    expect(markdown).not.toContain('v1');
    expect(markdown.indexOf('v2')).toBeLessThan(markdown.indexOf('## Conclusão'));
    expect(markdown.match(/### Aula 1/g)).toHaveLength(1);
  });

  it('editar a seção da aula no notas.md atualiza a nota daquela aula e o histórico', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'nota 1' });
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 2').id, markdown: 'nota 2' });

    await app.notebook.saveNotes({
      courseId,
      markdown: (await courseNotes()).replace('nota 1', 'nota 1 editada no curso'),
    });

    expect((await app.notebook.getLessonNote(lesson('Aula 1').id)).markdown).toBe(
      'nota 1 editada no curso',
    );
    expect((await app.notebook.getLessonNote(lesson('Aula 2').id)).markdown).toBe('nota 2');
    expect(
      (await app.notebook.lessonNotesHistory({ courseId })).map((entry) => entry.markdown),
    ).toEqual(['nota 1 editada no curso', 'nota 2']);
  });

  it('o notas.md editado fora do app também aparece na nota da aula', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 2').id, markdown: 'antes' });

    writeFileSync(notesFile, notesOnDisk().replace('antes', 'depois, no editor de texto'));

    expect((await app.notebook.getLessonNote(lesson('Aula 2').id)).markdown).toBe(
      'depois, no editor de texto',
    );
  });

  it('apagar a nota da aula remove a seção dela do notas.md', async () => {
    await app.notebook.saveNotes({ courseId, markdown: '# Web Hacking\n' });
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'nota 1' });

    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: '' });

    expect(await courseNotes()).toBe('# Web Hacking\n');
  });

  it('esvaziar a seção no notas.md apaga a nota da aula', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'nota 1' });

    await app.notebook.saveNotes({
      courseId,
      markdown: (await courseNotes()).replace('nota 1', ''),
    });

    expect(await app.notebook.getLessonNote(lesson('Aula 1').id)).toMatchObject({
      markdown: '',
      exists: false,
    });
  });

  it('tirar a seção inteira do notas.md não apaga a nota da aula', async () => {
    await app.notebook.saveLessonNote({ lessonId: lesson('Aula 1').id, markdown: 'nota 1' });

    await app.notebook.saveNotes({ courseId, markdown: '# Só o curso\n' });

    expect((await app.notebook.getLessonNote(lesson('Aula 1').id)).markdown).toBe('nota 1');
  });

  it('seções de aulas de outro curso ou inexistentes são ignoradas', async () => {
    const other = lesson('Aula X');
    await app.notebook.saveLessonNote({ lessonId: other.id, markdown: 'nota do outro curso' });

    await app.notebook.saveNotes({
      courseId,
      markdown: [
        `<!-- midoteca:aula:${other.id} -->`,
        'invasão',
        `<!-- /midoteca:aula:${other.id} -->`,
        '<!-- midoteca:aula:nao-existe -->',
        'nada',
        '<!-- /midoteca:aula:nao-existe -->',
        '',
      ].join('\n'),
    });

    expect((await app.notebook.getLessonNote(other.id)).markdown).toBe('nota do outro curso');
    expect(await app.notebook.lessonNotesHistory({ courseId })).toEqual([]);
  });
});
