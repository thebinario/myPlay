import { describe, expect, it } from 'vitest';
import { writePngToClipboard } from '../../electron/clipboard-image.cjs';

const PNG_1x1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** ClipboardItem do Electron 44 (assíncrono, modelado no W3C). */
class FakeClipboardItem {
  constructor(readonly items: Record<string, Blob>) {}
  get types() {
    return Object.keys(this.items);
  }
}

/** O Blob do jsdom não tem arrayBuffer(); FileReader lê o conteúdo. */
function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function fakeClipboard() {
  const written: FakeClipboardItem[][] = [];
  return {
    written,
    clipboard: { write: async (items: FakeClipboardItem[]) => void written.push(items) },
  };
}

describe('writePngToClipboard', () => {
  it('grava o PNG como image/png pela API assíncrona do clipboard', async () => {
    const { written, clipboard } = fakeClipboard();

    await writePngToClipboard({ clipboard, ClipboardItem: FakeClipboardItem }, PNG_1x1);

    expect(written).toHaveLength(1);
    const [item] = written[0];
    expect(item.types).toEqual(['image/png']);
    const bytes = Buffer.from(await readBlob(item.items['image/png']));
    expect(bytes).toEqual(Buffer.from(PNG_1x1, 'base64'));
  });

  it('recusa conteúdo vazio ou que não é PNG', async () => {
    const { written, clipboard } = fakeClipboard();
    const deps = { clipboard, ClipboardItem: FakeClipboardItem };

    await expect(writePngToClipboard(deps, '')).rejects.toThrow('Imagem vazia');
    await expect(
      writePngToClipboard(deps, Buffer.from('não é png').toString('base64')),
    ).rejects.toThrow('Imagem inválida');
    expect(written).toEqual([]);
  });
});
