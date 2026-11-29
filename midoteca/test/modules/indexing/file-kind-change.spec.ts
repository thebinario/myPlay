import { renameSync } from 'node:fs';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../src/index';
import { createTempDatabase, type TempDatabase } from '../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');

/**
 * Um vídeo que só tinha áudio, renomeado para .m4a, deixa de ser aula e passa a
 * ser áudio do módulo (mostrado abaixo da aula com o mesmo nome).
 */
describe('indexing — arquivo que muda de tipo ao ser renomeado (SQLite + arquivos reais)', () => {
  let temp: TempDatabase;
  let library: TempLibrary;
  let app: Midoteca;
  let sourceId: string;

  beforeEach(async () => {
    temp = createTempDatabase();
    library = createTempLibrary();
    library.write('Módulo 1/01 - Ep.3 - O ciclo.mp4', 'video-longo', MTIME);
    library.write('Módulo 1/02 - Ep.3 - O ciclo - audio.mp4', 'audio', MTIME);
    app = createMidoteca({ databaseFile: temp.file });
    sourceId = (await app.sources.addSource({ rootPath: library.root })).id;
    await app.indexer.runScan({ sourceId });
  });

  afterEach(() => {
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  async function tree() {
    const [course] = await app.courses.listBySource(sourceId);
    return (await app.courses.getTree(course.id))!;
  }

  it('vira áudio da aula e a aula antiga do arquivo sai da lista', async () => {
    expect((await tree()).modules[0].lessons).toHaveLength(2);

    renameSync(
      join(library.root, 'Módulo 1/02 - Ep.3 - O ciclo - audio.mp4'),
      join(library.root, 'Módulo 1/Ep.3 - O ciclo.m4a'),
    );
    await app.indexer.runScan({ sourceId });

    const [module] = (await tree()).modules;
    expect(module.lessons.map((lesson) => lesson.title)).toEqual(['Ep.3 - O ciclo']);
    expect(module.audioCount).toBe(1);
    const audios = await app.audio.listForLesson(module.lessons[0].id);
    expect(audios.lessonAudios.map((audio) => audio.title)).toEqual(['Ep.3 - O ciclo']);
    const [media] = (await app.media.listBySource(sourceId)).filter((file) =>
      file.relativePath.endsWith('.m4a'),
    );
    expect(media.mediaType).toBe('audio');
  });

  it('corrige também o que um escaneamento antigo deixou com o tipo errado', async () => {
    renameSync(
      join(library.root, 'Módulo 1/02 - Ep.3 - O ciclo - audio.mp4'),
      join(library.root, 'Módulo 1/Ep.3 - O ciclo.m4a'),
    );
    await app.indexer.runScan({ sourceId });
    // Estado deixado pela versão anterior: o arquivo movido ficou como vídeo.
    const db = new Database(temp.file);
    db.prepare(
      `UPDATE media_files SET media_type = 'video' WHERE relative_path LIKE '%.m4a'`,
    ).run();
    db.close();

    await app.indexer.runScan({ sourceId });

    const [media] = (await app.media.listBySource(sourceId)).filter((file) =>
      file.relativePath.endsWith('.m4a'),
    );
    expect(media.mediaType).toBe('audio');
  });

  it('mantém a aula antiga se ela tinha progresso ou nota (nada se perde)', async () => {
    const stale = (await tree()).modules[0].lessons[1];
    await app.progress.savePlayback({ lessonId: stale.id, positionMs: 5_000 });

    renameSync(
      join(library.root, 'Módulo 1/02 - Ep.3 - O ciclo - audio.mp4'),
      join(library.root, 'Módulo 1/Ep.3 - O ciclo.m4a'),
    );
    await app.indexer.runScan({ sourceId });

    expect((await tree()).modules[0].lessons.map((lesson) => lesson.id)).toContain(stale.id);
  });
});
