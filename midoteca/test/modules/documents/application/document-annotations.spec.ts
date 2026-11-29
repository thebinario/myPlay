import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../../src/index';
import { NotFoundError, ValidationError } from '../../../../src/core/errors';
import { createTempDatabase, type TempDatabase } from '../../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');

/**
 * Anotações sobre PDFs (marcação, texto, caneta): ficam no banco e o arquivo
 * original nunca é alterado.
 */
describe('documents — anotações do PDF', () => {
  let temp: TempDatabase;
  let app: Midoteca;
  let library: TempLibrary;
  let pdfPath: string;
  let documentId: string;

  beforeEach(async () => {
    temp = createTempDatabase();
    app = createMidoteca({ databaseFile: temp.file });
    library = createTempLibrary();
    library.write('Curso/Módulo 1/Aula 1.mp4', 'a1', MTIME);
    pdfPath = library.write('Curso/Módulo 1/Exercícios.pdf', '%PDF-1.4 exercícios', MTIME);
    const source = await app.sources.addSource({ rootPath: library.root });
    await app.indexer.runScan({ sourceId: source.id });
    documentId = (await app.documents.list())[0].id;
  });

  afterEach(() => {
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  it('salva marcação, texto e caneta por página sem tocar no PDF', async () => {
    const before = readFileSync(pdfPath);
    const highlight = await app.annotations.save({
      documentId,
      page: 2,
      kind: 'highlight',
      color: '#FACC15',
      data: { x: 0.1, y: 0.2, width: 0.5, height: 0.05 },
    });
    await app.annotations.save({
      documentId,
      page: 2,
      kind: 'text',
      color: '#2563EB',
      data: { x: 0.12, y: 0.4, text: 'Resposta: 42' },
    });
    await app.annotations.save({
      documentId,
      page: 3,
      kind: 'ink',
      color: '#DC2626',
      data: {
        points: [
          [0.1, 0.1],
          [0.2, 0.15],
          [0.3, 0.1],
        ],
        width: 0.004,
      },
    });

    expect(highlight).toMatchObject({ documentId, page: 2, kind: 'highlight' });
    expect(await app.annotations.list({ documentId, page: 2 })).toMatchObject([
      { kind: 'highlight', data: { x: 0.1, y: 0.2, width: 0.5, height: 0.05 } },
      { kind: 'text', data: { text: 'Resposta: 42' } },
    ]);
    expect(await app.annotations.list({ documentId })).toHaveLength(3);
    expect(readFileSync(pdfPath)).toEqual(before);
  });

  it('edita o texto e remove uma anotação', async () => {
    const note = await app.annotations.save({
      documentId,
      page: 1,
      kind: 'text',
      color: '#2563EB',
      data: { x: 0.5, y: 0.5, text: 'rascunho' },
    });

    await app.annotations.save({ ...note, data: { x: 0.5, y: 0.5, text: 'final' } });
    expect((await app.annotations.list({ documentId, page: 1 }))[0].data).toMatchObject({
      text: 'final',
    });

    await app.annotations.remove(note.id);
    expect(await app.annotations.list({ documentId, page: 1 })).toEqual([]);
  });

  it('as anotações sobrevivem a reabrir o app', async () => {
    await app.annotations.save({
      documentId,
      page: 1,
      kind: 'highlight',
      color: '#FACC15',
      data: { x: 0, y: 0, width: 1, height: 0.1 },
    });
    app.close();
    app = createMidoteca({ databaseFile: temp.file });

    expect(await app.annotations.list({ documentId, page: 1 })).toHaveLength(1);
  });

  it('recusa coordenadas fora da página, tipo inválido e documento inexistente', async () => {
    const base = { documentId, page: 1, color: '#FACC15' };
    await expect(
      app.annotations.save({
        ...base,
        kind: 'highlight',
        data: { x: 0.9, y: 0, width: 0.5, height: 0.1 },
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      app.annotations.save({ ...base, kind: 'text', data: { x: 0.1, y: 0.1, text: '  ' } }),
    ).rejects.toThrow(ValidationError);
    await expect(
      app.annotations.save({ ...base, kind: 'circle' as never, data: {} }),
    ).rejects.toThrow(ValidationError);
    await expect(
      app.annotations.save({
        ...base,
        page: 0,
        kind: 'ink',
        data: {
          points: [
            [0, 0],
            [1, 1],
          ],
          width: 0.01,
        },
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      app.annotations.save({
        ...base,
        documentId: 'nope',
        kind: 'highlight',
        data: { x: 0, y: 0, width: 0.1, height: 0.1 },
      }),
    ).rejects.toThrow(NotFoundError);
  });
});
