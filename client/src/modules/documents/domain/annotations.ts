/**
 * Anotações sobre o PDF como o núcleo entrega (`documents.annotations.*`):
 * marcação, texto e caneta, em coordenadas da página normalizadas (0..1).
 * O arquivo PDF nunca é alterado; validação e persistência ficam no backend.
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
  /** Espessura, como fração da largura da página. */
  width: number;
}

interface AnnotationBase {
  id: string;
  documentId: string;
  page: number;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export type DocumentAnnotationView =
  | (AnnotationBase & { kind: 'highlight'; data: HighlightData })
  | (AnnotationBase & { kind: 'text'; data: TextData })
  | (AnnotationBase & { kind: 'ink'; data: InkData });

export type AnnotationDraft =
  | { kind: 'highlight'; data: HighlightData }
  | { kind: 'text'; data: TextData }
  | { kind: 'ink'; data: InkData };

export type SaveAnnotationCommand = AnnotationDraft & {
  /** Presente para atualizar uma anotação existente. */
  id?: string;
  documentId: string;
  page: number;
  color: string;
};

export interface DocumentAnnotationsRepository {
  readonly available: boolean;
  list(documentId: string, page: number): Promise<DocumentAnnotationView[]>;
  save(command: SaveAnnotationCommand): Promise<DocumentAnnotationView>;
  remove(annotationId: string): Promise<void>;
}

const unavailable = async (): Promise<never> => {
  throw new Error('As anotações do PDF só estão disponíveis no aplicativo desktop');
};

/** Sem núcleo (web/Storybook sem fake): o leitor abre sem ferramentas de anotação. */
export const unavailableAnnotations: DocumentAnnotationsRepository = {
  available: false,
  list: async () => [],
  save: unavailable,
  remove: unavailable,
};
