import React, { useEffect, useState, type RefObject } from 'react';
import type {
  AnnotationDraft,
  DocumentAnnotationView,
} from '@/modules/documents/domain/annotations';
import type { AnnotationTool } from '../PdfAnnotationToolbar';
import type { TextEditing } from '../PdfTextAnnotationInput';

export const INK_WIDTH = 0.003;
const MIN_HIGHLIGHT = 0.005;

export type Point = [number, number];
export type Gesture =
  { kind: 'highlight'; start: Point; end: Point } | { kind: 'ink'; points: Point[] } | null;

interface GestureCallbacks {
  onCreate: (draft: AnnotationDraft) => void;
  onUpdateText: (annotation: DocumentAnnotationView, text: string) => void;
  onRemove: (annotation: DocumentAnnotationView) => void;
}

/**
 * Converte ponteiro → coordenadas 0..1 da página e os gestos da ferramenta ativa
 * em rascunhos de anotação (arrastar = marcação, traço = caneta, clique = texto).
 */
export function useAnnotationGestures(
  layerRef: RefObject<HTMLDivElement | null>,
  page: number,
  tool: AnnotationTool,
  { onCreate, onUpdateText, onRemove }: GestureCallbacks,
) {
  const [gesture, setGesture] = useState<Gesture>(null);
  const [editing, setEditing] = useState<TextEditing | null>(null);

  useEffect(() => setEditing(null), [page, tool]);

  const pointOf = (event: React.PointerEvent | React.MouseEvent): Point => {
    const rect = layerRef.current!.getBoundingClientRect();
    return [
      round((event.clientX - rect.left) / (rect.width || 1)),
      round((event.clientY - rect.top) / (rect.height || 1)),
    ];
  };

  const commitText = (current: TextEditing) => {
    setEditing(null);
    const text = current.text.trim();
    if (current.annotation) {
      if (!text) onRemove(current.annotation);
      else if (current.annotation.kind === 'text' && text !== current.annotation.data.text) {
        onUpdateText(current.annotation, text);
      }
    } else if (text) {
      onCreate({ kind: 'text', data: { x: current.x, y: current.y, text } });
    }
  };

  const layerHandlers = {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      // Escrever abre no clique (onClick), depois do foco do mousedown.
      if (tool !== 'highlight' && tool !== 'ink') return;
      const point = pointOf(event);
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setGesture(
        tool === 'highlight'
          ? { kind: 'highlight', start: point, end: point }
          : { kind: 'ink', points: [point] },
      );
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      if (!gesture) return;
      const point = pointOf(event);
      setGesture(
        gesture.kind === 'highlight'
          ? { ...gesture, end: point }
          : { kind: 'ink', points: [...gesture.points, point] },
      );
    },
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
      if (!gesture) return;
      const point = pointOf(event);
      setGesture(null);
      if (gesture.kind === 'highlight') {
        const box = boxOf(gesture.start, point);
        if (box.width >= MIN_HIGHLIGHT && box.height >= MIN_HIGHLIGHT) {
          onCreate({ kind: 'highlight', data: box });
        }
        return;
      }
      const last = gesture.points.at(-1);
      const points =
        last && last[0] === point[0] && last[1] === point[1]
          ? gesture.points
          : [...gesture.points, point];
      if (points.length >= 2) onCreate({ kind: 'ink', data: { points, width: INK_WIDTH } });
    },
    /** Escrever: o clique na página abre uma caixa de texto (ou salva a aberta). */
    onClick: (event: React.MouseEvent<HTMLDivElement>) => {
      if (tool !== 'text') return;
      if (editing) return commitText(editing);
      const point = pointOf(event);
      setEditing({ x: point[0], y: point[1], text: '', annotation: null });
    },
  };

  /** Clique numa anotação salva: a borracha apaga; Escrever edita um texto. */
  const annotationHandlers = (annotation: DocumentAnnotationView) => {
    const handles = tool === 'eraser' || (tool === 'text' && annotation.kind === 'text');
    return {
      onPointerDown: (event: React.PointerEvent) => handles && event.stopPropagation(),
      onClick: (event: React.MouseEvent) => {
        if (!handles) return;
        event.stopPropagation();
        if (tool === 'eraser') onRemove(annotation);
        else if (annotation.kind === 'text') setEditing({ ...annotation.data, annotation });
      },
    };
  };

  return {
    gesture,
    draftBox: gesture?.kind === 'highlight' ? boxOf(gesture.start, gesture.end) : null,
    editing,
    setEditing,
    commitText,
    layerHandlers,
    annotationHandlers,
  };
}

function round(value: number) {
  return Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
}

function boxOf(start: Point, end: Point) {
  return {
    x: Math.min(start[0], end[0]),
    y: Math.min(start[1], end[1]),
    width: round(Math.abs(end[0] - start[0])),
    height: round(Math.abs(end[1] - start[1])),
  };
}
