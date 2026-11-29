import type { Midoteca } from '../../app/composition-root';
import { ValidationError } from '../../core/errors';
import type { DesktopMethod, DesktopParams } from './contract';

type NotebookMethod = Extract<
  DesktopMethod,
  `notebook.${string}` | `documents.annotations.${string}` | `audio.${string}`
>;

/**
 * Thin translation of the `notebook.*` (course and lesson notes, captures) and
 * `documents.annotations.*` (PDF annotations) and `audio.*` (module audios
 * beside the lesson) RPC methods.
 */
export async function dispatchNotebook(
  midoteca: Midoteca,
  method: DesktopMethod,
  params: unknown,
): Promise<unknown> {
  const { notebook, annotations, audio } = midoteca;
  switch (method as NotebookMethod) {
    case 'audio.lesson.list':
      return audio.listForLesson((params as DesktopParams['audio.lesson.list'])?.lessonId);
    case 'audio.plays.record':
      return audio.recordPlay((params as DesktopParams['audio.plays.record'])?.mediaFileId);
    case 'audio.transcript.get': {
      const input = params as DesktopParams['audio.transcript.get'];
      return audio.transcript(input?.mediaFileId, input?.language);
    }
    case 'notebook.methodology.list':
      return notebook.listMethodology(
        (params as DesktopParams['notebook.methodology.list'])?.courseId,
      );
    case 'notebook.methodology.add':
      return notebook.addMethodologyItem(params as DesktopParams['notebook.methodology.add']);
    case 'notebook.methodology.update':
      return notebook.updateMethodologyItem(params as DesktopParams['notebook.methodology.update']);
    case 'notebook.methodology.remove':
      await notebook.removeMethodologyItem(
        (params as DesktopParams['notebook.methodology.remove'])?.itemId,
      );
      return null;
    case 'notebook.notes.get':
      return notebook.getNotes((params as DesktopParams['notebook.notes.get'])?.courseId);
    case 'notebook.notes.save':
      return notebook.saveNotes(params as DesktopParams['notebook.notes.save']);
    case 'notebook.lessonNotes.get':
      return notebook.getLessonNote(
        (params as DesktopParams['notebook.lessonNotes.get'])?.lessonId,
      );
    case 'notebook.lessonNotes.save':
      return notebook.saveLessonNote(params as DesktopParams['notebook.lessonNotes.save']);
    case 'notebook.lessonNotes.history':
      return notebook.lessonNotesHistory(params as DesktopParams['notebook.lessonNotes.history']);
    case 'notebook.captures.save':
      return notebook.saveLessonCapture(params as DesktopParams['notebook.captures.save']);
    case 'documents.annotations.list':
      return annotations.list(params as DesktopParams['documents.annotations.list']);
    case 'documents.annotations.save':
      return annotations.save(params as DesktopParams['documents.annotations.save']);
    case 'documents.annotations.remove':
      await annotations.remove(
        (params as DesktopParams['documents.annotations.remove'])?.annotationId,
      );
      return null;
    default:
      throw new ValidationError(`Unknown desktop method: ${String(method)}`);
  }
}
