import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { NotesFile, NotesFileStore } from '../domain/ports';

/**
 * Notes file on disk. Writes go to a temporary file first and are renamed over
 * the notes, so a crash never leaves half-written notes.
 */
export class FsNotesFileStore implements NotesFileStore {
  async folderReachable(folder: string): Promise<boolean> {
    try {
      return (await stat(folder)).isDirectory();
    } catch {
      return false;
    }
  }

  async read(folder: string, fileName: string): Promise<NotesFile | null> {
    const path = join(folder, fileName);
    try {
      const [content, info] = await Promise.all([readFile(path, 'utf8'), stat(path)]);
      return { content, modifiedAt: info.mtime.toISOString() };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async write(folder: string, fileName: string, content: string): Promise<NotesFile> {
    const path = join(folder, fileName);
    const temporary = join(folder, `.${fileName}.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, content, 'utf8');
      await rename(temporary, path);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
    return { content, modifiedAt: (await stat(path)).mtime.toISOString() };
  }
}
