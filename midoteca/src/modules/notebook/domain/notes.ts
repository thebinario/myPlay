import { ValidationError } from '../../../core/errors';

/** Notes file kept at the root folder of each course. */
export const COURSE_NOTES_FILE = 'notas.md';

/** 1 MiB of text is far beyond hand-written notes and keeps writes cheap. */
export const MAX_NOTES_LENGTH = 1024 * 1024;

export function notesMarkdown(value: unknown): string {
  if (typeof value !== 'string') throw new ValidationError('As notas devem ser texto');
  if (value.length > MAX_NOTES_LENGTH) {
    throw new ValidationError('As notas passaram do limite de 1 MB');
  }
  return value;
}
