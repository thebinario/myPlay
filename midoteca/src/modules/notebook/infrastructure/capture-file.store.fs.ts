import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CaptureFileStore } from '../domain/ports';

const MAX_ATTEMPTS = 1000;

/** Saves screenshots as new files (`wx`): an existing capture is never replaced. */
export class FsCaptureFileStore implements CaptureFileStore {
  async writeNew(
    folder: string,
    subfolder: string,
    baseName: string,
    bytes: Buffer,
  ): Promise<{ fileName: string; absolutePath: string }> {
    const target = join(folder, subfolder);
    await mkdir(target, { recursive: true });
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const fileName = attempt === 1 ? `${baseName}.png` : `${baseName} (${attempt}).png`;
      const absolutePath = join(target, fileName);
      try {
        await writeFile(absolutePath, bytes, { flag: 'wx' });
        return { fileName, absolutePath };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
    }
    throw new Error(`Não foi possível criar um nome livre para a captura em ${target}`);
  }
}
