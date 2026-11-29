import type { LessonCaptureView } from '@/modules/notebook/domain/notebook';
import { buildMediaUrl } from '@/modules/library/infrastructure/ipc/map-catalog';

/** `05:12` / `1:05:12`: posição do vídeo no texto alternativo da captura. */
export function formatCapturePosition(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`;
}

/** Acrescenta a imagem da captura ao fim da nota (caminho entre `<>` aceita espaços). */
export function appendCapture(markdown: string, capture: LessonCaptureView): string {
  const image = `![Captura ${formatCapturePosition(capture.positionSeconds)}](<${capture.relativePath}>)\n`;
  if (!markdown) return image;
  const separator = markdown.endsWith('\n\n') ? '' : markdown.endsWith('\n') ? '\n' : '\n\n';
  return `${markdown}${separator}${image}`;
}

/**
 * Imagens relativas da nota (`capturas/…png`) apontam para a pasta do curso,
 * servida pelo protocolo de mídia do app; URLs absolutas ficam como estão.
 */
export function resolveNoteImage(src: string | undefined, folderPath: string | null): string {
  if (!src) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) || !folderPath) return src;
  let relative = src;
  try {
    relative = decodeURIComponent(src);
  } catch {
    // mantém o caminho como veio
  }
  return buildMediaUrl(folderPath, relative);
}
