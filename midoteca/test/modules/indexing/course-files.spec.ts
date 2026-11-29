import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../src/index';
import { createTempDatabase, type TempDatabase } from '../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../helpers/temp-library';

/**
 * Todo arquivo das pastas do curso aparece na listagem; o que o app não abre
 * vem marcado como sem suporte (decisão do núcleo).
 */
describe('indexing — todos os arquivos do curso na árvore (SQLite + arquivos reais)', () => {
  let temp: TempDatabase;
  let library: TempLibrary;
  let app: Midoteca;
  let sourceId: string;

  beforeEach(async () => {
    temp = createTempDatabase();
    library = createTempLibrary();
    library.write('Módulo 01/01 - Aula.mp4', 'v1');
    library.write('Módulo 01/Apostila.pdf', 'pdf');
    library.write('Módulo 01/Materiais/Planilha de Valuation.xlsx', 'xlsx');
    library.write('Módulo 01/Materiais/Ninja/Footprint.zip', 'zip');
    library.write('Módulo 02/02 - Outra.mp4', 'v2');
    library.write('senha rest.txt', 'txt');
    library.write('notas.md', '# notas do app');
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

  it('lista os arquivos sem suporte em cada módulo e os soltos no curso', async () => {
    const current = await tree();
    const [first, second] = current.modules;

    expect(first.otherFiles).toMatchObject([
      {
        fileName: 'Footprint.zip',
        extension: '.zip',
        relativePath: 'Módulo 01/Materiais/Ninja/Footprint.zip',
        supported: false,
      },
      { fileName: 'Planilha de Valuation.xlsx', extension: '.xlsx', supported: false },
    ]);
    expect(second.otherFiles).toEqual([]);
    expect(current.otherFiles.map((file) => file.fileName)).toEqual(['senha rest.txt']);
    // Aulas e PDFs continuam onde estavam; o notas.md do app não aparece.
    expect(first.lessons).toHaveLength(1);
    expect(first.documents.map((document) => document.title)).toEqual(['Apostila']);
  });

  it('reescanear não duplica e acompanha arquivo removido', async () => {
    rmSync(join(library.root, 'Módulo 01/Materiais/Ninja/Footprint.zip'));
    await app.indexer.runScan({ sourceId });

    expect((await tree()).modules[0].otherFiles.map((file) => file.fileName)).toEqual([
      'Planilha de Valuation.xlsx',
    ]);
  });
});
