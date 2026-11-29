import type { Midoteca } from '../../app/composition-root';
import { ValidationError } from '../../core/errors';
import type { DesktopMethod, DesktopParams } from './contract';

type NotebookMethod = Extract<DesktopMethod, `notebook.${string}`>;

/** Thin translation of the `notebook.*` RPC methods to the course notebook. */
export async function dispatchNotebook(
  midoteca: Midoteca,
  method: DesktopMethod,
  params: unknown,
): Promise<unknown> {
  const { notebook } = midoteca;
  switch (method as NotebookMethod) {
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
    default:
      throw new ValidationError(`Unknown desktop method: ${String(method)}`);
  }
}
