import { ValidationError } from '../../../core/errors';

/**
 * Annotations drawn over a PDF page. Coordinates are fractions of the page
 * (0..1, origin at the top-left), so they survive any zoom or screen size.
 * The PDF file itself is never written.
 */
export type AnnotationKind = 'highlight' | 'text' | 'ink';

export interface HighlightData {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextData {
  x: number;
  y: number;
  text: string;
}

export interface InkData {
  points: [number, number][];
  /** Stroke width, as a fraction of the page width. */
  width: number;
}

export type AnnotationData = HighlightData | TextData | InkData;

export interface DocumentAnnotation {
  id: string;
  documentId: string;
  page: number;
  kind: AnnotationKind;
  color: string;
  data: AnnotationData;
  createdAt: string;
  updatedAt: string;
}

export interface SaveAnnotationInput {
  /** Present to update an existing annotation. */
  id?: string;
  documentId: string;
  page: number;
  kind: AnnotationKind;
  color: string;
  data: unknown;
}

export const MAX_ANNOTATION_TEXT = 2000;
export const MAX_INK_POINTS = 5000;

const COLOR_RE = /^#[0-9a-f]{6}$/i;

export interface ValidAnnotation {
  page: number;
  kind: AnnotationKind;
  color: string;
  data: AnnotationData;
}

/** Validates an annotation and returns its normalized form. */
export function validateAnnotation(input: SaveAnnotationInput): ValidAnnotation {
  const page = input?.page;
  if (!Number.isInteger(page) || page < 1) throw new ValidationError('Página inválida');
  if (typeof input.color !== 'string' || !COLOR_RE.test(input.color)) {
    throw new ValidationError('Cor inválida');
  }
  const color = input.color.toUpperCase();
  switch (input.kind) {
    case 'highlight':
      return { page, kind: 'highlight', color, data: highlight(input.data) };
    case 'text':
      return { page, kind: 'text', color, data: text(input.data) };
    case 'ink':
      return { page, kind: 'ink', color, data: ink(input.data) };
    default:
      throw new ValidationError('Tipo de anotação inválido');
  }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new ValidationError('Dados da anotação inválidos');
  return value as Record<string, unknown>;
}

function fraction(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new ValidationError('A anotação precisa ficar dentro da página');
  }
  return value;
}

function highlight(value: unknown): HighlightData {
  const data = record(value);
  const box = {
    x: fraction(data.x),
    y: fraction(data.y),
    width: fraction(data.width),
    height: fraction(data.height),
  };
  if (box.width <= 0 || box.height <= 0) throw new ValidationError('Marcação vazia');
  // Tolerância de arredondamento do ponteiro na borda da página.
  if (box.x + box.width > 1.000001 || box.y + box.height > 1.000001) {
    throw new ValidationError('A anotação precisa ficar dentro da página');
  }
  return box;
}

function text(value: unknown): TextData {
  const data = record(value);
  const content = typeof data.text === 'string' ? data.text.trim() : '';
  if (!content) throw new ValidationError('Escreva o texto da anotação');
  if (content.length > MAX_ANNOTATION_TEXT) {
    throw new ValidationError(`O texto pode ter até ${MAX_ANNOTATION_TEXT} caracteres`);
  }
  return { x: fraction(data.x), y: fraction(data.y), text: content };
}

function ink(value: unknown): InkData {
  const data = record(value);
  if (!Array.isArray(data.points) || data.points.length < 2) {
    throw new ValidationError('Traço da caneta vazio');
  }
  if (data.points.length > MAX_INK_POINTS) throw new ValidationError('Traço longo demais');
  const points = data.points.map((point): [number, number] => {
    if (!Array.isArray(point) || point.length !== 2) {
      throw new ValidationError('Traço da caneta inválido');
    }
    return [fraction(point[0]), fraction(point[1])];
  });
  const width = fraction(data.width);
  if (width <= 0) throw new ValidationError('Espessura da caneta inválida');
  return { points, width };
}
