import { useEffect, useState, type RefObject } from 'react';

/** Margem lateral do leitor em volta da página (px), de cada lado. */
export const READER_GUTTER = 12;

/**
 * Largura disponível para a página dentro do leitor, atualizada ao redimensionar
 * (janela, caderno expandido/recolhido). 0 enquanto não há medida.
 */
export function useReaderWidth(containerRef: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const measure = () => setWidth(Math.max(0, element.clientWidth - 2 * READER_GUTTER));
    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [containerRef]);

  return width;
}
