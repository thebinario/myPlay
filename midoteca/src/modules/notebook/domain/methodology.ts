import { ValidationError } from '../../../core/errors';

export const MAX_METHODOLOGY_TEXT = 500;

/** Trimmed text of a methodology item; rejects empty or oversized text. */
export function methodologyText(value: unknown): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new ValidationError('Descreva o item da metodologia');
  if (text.length > MAX_METHODOLOGY_TEXT) {
    throw new ValidationError(`O item pode ter até ${MAX_METHODOLOGY_TEXT} caracteres`);
  }
  return text;
}
