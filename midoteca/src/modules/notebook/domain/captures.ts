import { ValidationError } from '../../../core/errors';

/** Folder, inside the course folder, where lesson screenshots are saved. */
export const LESSON_CAPTURES_FOLDER = 'capturas';

/** A single frame is a few hundred KB; 20 MB leaves room for 4K screens. */
export const MAX_CAPTURE_BYTES = 20 * 1024 * 1024;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Decodes the captured image; only PNG is accepted. */
export function capturePng(base64: unknown): Buffer {
  if (typeof base64 !== 'string' || !base64) throw new ValidationError('Captura vazia');
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > MAX_CAPTURE_BYTES) throw new ValidationError('A captura é grande demais');
  if (bytes.length < PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new ValidationError('A captura precisa ser uma imagem PNG');
  }
  return bytes;
}

export function capturePosition(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ValidationError('Posição da captura inválida');
  }
  return value;
}

/** `Aula 1 - 05m12s`: lesson title safe for any filesystem plus the video time. */
export function captureBaseName(lessonTitle: string, positionSeconds: number): string {
  const title =
    lessonTitle
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[. ]+$/, '')
      .slice(0, 80)
      .trim() || 'Aula';
  return `${title} - ${formatPosition(positionSeconds)}`;
}

function formatPosition(seconds: number): string {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${hours > 0 ? `${hours}h` : ''}${pad(minutes)}m${pad(secs)}s`;
}
