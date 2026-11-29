import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDesktopApi, createMidoteca, type Midoteca } from '@midoteca/core';
import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import { IpcDocumentAnnotationsRepository } from '@/modules/documents/infrastructure/ipc/ipc-document-annotations.repository';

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

describe('IpcDocumentAnnotationsRepository (integração com o núcleo)', () => {
  let dir: string;
  let pdfPath: string;
  let app: Midoteca;
  let documentId: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'midoteca-annotations-'));
    const module = join(dir, 'biblioteca', 'Curso', 'Módulo 1');
    mkdirSync(module, { recursive: true });
    writeFileSync(join(module, 'Aula 1.mp4'), 'a1');
    pdfPath = join(module, 'Exercícios.pdf');
    writeFileSync(pdfPath, '%PDF-1.4 exercícios');
    app = createMidoteca({ databaseFile: join(dir, 'db.sqlite') });
    const source = await app.sources.addSource({ rootPath: join(dir, 'biblioteca') });
    await app.indexer.runScan({ sourceId: source.id });
    documentId = (await app.documents.list())[0].id;
  });

  afterEach(() => {
    app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('salva marcação e texto por página sem alterar o PDF', async () => {
    const repository = new IpcDocumentAnnotationsRepository(createInProcessBridge(app));
    const before = readFileSync(pdfPath);

    const text = await repository.save({
      documentId,
      page: 1,
      color: '#2563EB',
      kind: 'text',
      data: { x: 0.2, y: 0.3, text: 'x = 2' },
    });
    await repository.save({
      documentId,
      page: 1,
      color: '#FACC15',
      kind: 'highlight',
      data: { x: 0.1, y: 0.1, width: 0.4, height: 0.05 },
    });
    await repository.save({ ...text, data: { ...text.data, text: 'x = 3' } } as never);

    expect(await repository.list(documentId, 1)).toMatchObject([
      { kind: 'text', data: { text: 'x = 3' } },
      { kind: 'highlight' },
    ]);
    expect(await repository.list(documentId, 2)).toEqual([]);

    await repository.remove(text.id);
    expect(await repository.list(documentId, 1)).toHaveLength(1);
    expect(readFileSync(pdfPath)).toEqual(before);
  });
});
