// @ts-check
/**
 * Captura da aula → área de transferência.
 *
 * O Electron 44 trocou `clipboard.writeImage` pela API assíncrona do W3C:
 * `clipboard.write([new ClipboardItem({ 'image/png': Blob })])`. As dependências
 * são injetadas para o comportamento ser testável fora do Electron.
 */
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * @param {{ clipboard: { write: (items: any[]) => Promise<void> }, ClipboardItem: new (items: Record<string, Blob>) => any }} deps
 * @param {unknown} pngBase64
 */
async function writePngToClipboard({ clipboard, ClipboardItem }, pngBase64) {
  if (typeof pngBase64 !== 'string' || !pngBase64) throw new Error('Imagem vazia');
  const bytes = Buffer.from(pngBase64, 'base64');
  if (bytes.length <= PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Imagem inválida');
  }
  await clipboard.write([
    new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) }),
  ]);
}

module.exports = { writePngToClipboard };
