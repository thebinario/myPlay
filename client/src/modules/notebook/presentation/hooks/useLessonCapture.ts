import { useState } from 'react';
import type { LessonCaptureView } from '@/modules/notebook/domain/notebook';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';

/** Quadro atual da aula (PNG em base64) e a posição do vídeo, ou null sem vídeo. */
export type CaptureFrame = () => Promise<{ pngBase64: string; positionSeconds: number } | null>;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Captura da aula: salvar na pasta do curso (o núcleo grava em `capturas/`)
 * ou copiar para a área de transferência.
 */
export function useLessonCapture(lessonId: string, captureFrame: CaptureFrame | undefined) {
  const repository = useNotebookRepository();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function withFrame<T>(
    action: (frame: { pngBase64: string; positionSeconds: number }) => Promise<T>,
  ) {
    if (!captureFrame) return null;
    setBusy(true);
    setStatus(null);
    setError(null);
    try {
      const frame = await captureFrame();
      if (!frame) {
        setError('O vídeo ainda não tem um quadro para capturar');
        return null;
      }
      return await action(frame);
    } catch (cause) {
      setError(message(cause));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const saveToCourse = (): Promise<LessonCaptureView | null> =>
    withFrame(async (frame) => {
      const capture = await repository.saveLessonCapture(
        lessonId,
        frame.positionSeconds,
        frame.pngBase64,
      );
      setStatus(`Captura salva em ${capture.relativePath}`);
      return capture;
    });

  const copy = () =>
    withFrame(async (frame) => {
      await repository.copyCapture(frame.pngBase64);
      setStatus('Captura copiada para a área de transferência');
      return true;
    });

  return { available: Boolean(captureFrame), busy, status, error, saveToCourse, copy };
}
