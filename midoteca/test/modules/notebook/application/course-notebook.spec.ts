import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../../src/index';
import { NotFoundError, ValidationError } from '../../../../src/core/errors';
import { COURSE_NOTES_FILE } from '../../../../src/modules/notebook';
import { createTempDatabase, type TempDatabase } from '../../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');

/**
 * Caderno do curso: checklist de metodologia (SQLite) e notas em Markdown
 * salvas na raiz do curso (`notas.md`), com escaneamento e filesystem reais.
 */
describe('notebook — caderno do curso', () => {
  let temp: TempDatabase;
  let app: Midoteca;
  let library: TempLibrary;
  let courseId: string;

  beforeEach(async () => {
    temp = createTempDatabase();
    app = createMidoteca({ databaseFile: temp.file });
    library = createTempLibrary();
    library.write('Web Hacking/Módulo 1/Aula 1.mp4', 'w1', MTIME);
    library.write('Web Hacking/Módulo 1/Aula 2.mp4', 'w2', MTIME);
    library.write('Android/Módulo 1/Aula 1.mp4', 'a1', MTIME);
    const source = await app.sources.addSource({ rootPath: library.root, displayName: 'Hacking' });
    await app.indexer.runScan({ sourceId: source.id });
    const courses = await app.courses.listBySource(source.id);
    courseId = courses.find((c) => c.title === 'Web Hacking')!.id;
  });

  afterEach(() => {
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  describe('metodologia', () => {
    it('adiciona itens em ordem, marca, edita e remove', async () => {
      const recon = await app.notebook.addMethodologyItem({ courseId, text: '  Recon passivo ' });
      const scan = await app.notebook.addMethodologyItem({ courseId, text: 'Scan de portas' });

      expect(recon).toMatchObject({ courseId, text: 'Recon passivo', done: false });
      expect((await app.notebook.listMethodology(courseId)).map((i) => i.text)).toEqual([
        'Recon passivo',
        'Scan de portas',
      ]);

      await app.notebook.updateMethodologyItem({ itemId: recon.id, done: true });
      await app.notebook.updateMethodologyItem({ itemId: scan.id, text: 'Scan de portas (nmap)' });
      expect(await app.notebook.listMethodology(courseId)).toMatchObject([
        { id: recon.id, text: 'Recon passivo', done: true },
        { id: scan.id, text: 'Scan de portas (nmap)', done: false },
      ]);

      await app.notebook.removeMethodologyItem(recon.id);
      expect((await app.notebook.listMethodology(courseId)).map((i) => i.id)).toEqual([scan.id]);
    });

    it('mantém a metodologia de cada curso separada', async () => {
      await app.notebook.addMethodologyItem({ courseId, text: 'Recon' });
      const sourceCourses = await app.courses.listBySource(
        (await app.courses.findById(courseId))!.sourceId!,
      );
      const android = sourceCourses.find((c) => c.title === 'Android')!;

      expect(await app.notebook.listMethodology(android.id)).toEqual([]);
    });

    it('recusa item vazio, curso inexistente e item inexistente', async () => {
      await expect(app.notebook.addMethodologyItem({ courseId, text: '   ' })).rejects.toThrow(
        ValidationError,
      );
      await expect(
        app.notebook.addMethodologyItem({ courseId: 'nope', text: 'Recon' }),
      ).rejects.toThrow(NotFoundError);
      await expect(
        app.notebook.updateMethodologyItem({ itemId: 'nope', done: true }),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('notas', () => {
    const notesPath = () => join(library.root, 'Web Hacking', COURSE_NOTES_FILE);

    it('começa vazia e salva o Markdown na raiz do curso', async () => {
      expect(await app.notebook.getNotes(courseId)).toMatchObject({
        courseId,
        available: true,
        fileName: COURSE_NOTES_FILE,
        markdown: '',
        exists: false,
      });

      const saved = await app.notebook.saveNotes({ courseId, markdown: '# Web\n\n- [ ] XSS\n' });

      expect(readFileSync(notesPath(), 'utf8')).toBe('# Web\n\n- [ ] XSS\n');
      expect(saved).toMatchObject({ markdown: '# Web\n\n- [ ] XSS\n', exists: true });
      expect(await app.notebook.getNotes(courseId)).toMatchObject({
        markdown: '# Web\n\n- [ ] XSS\n',
      });
    });

    it('lê as notas editadas fora do app', async () => {
      writeFileSync(notesPath(), 'escrito no editor');

      expect((await app.notebook.getNotes(courseId)).markdown).toBe('escrito no editor');
    });

    it('não vira conteúdo do curso ao reescanear', async () => {
      await app.notebook.saveNotes({ courseId, markdown: '# notas' });
      const sourceId = (await app.courses.findById(courseId))!.sourceId!;
      await app.indexer.runScan({ sourceId });

      const titles = (await app.courses.listBySource(sourceId)).map((c) => c.title).sort();
      expect(titles).toEqual(['Android', 'Web Hacking']);
      expect(existsSync(notesPath())).toBe(true);
    });

    it('indisponível para curso criado manualmente (sem pasta)', async () => {
      const manual = await app.courses.create({ title: 'Manual' });

      expect(await app.notebook.getNotes(manual.id)).toMatchObject({
        available: false,
        markdown: '',
      });
      await expect(app.notebook.saveNotes({ courseId: manual.id, markdown: 'x' })).rejects.toThrow(
        ValidationError,
      );
    });
  });
});
