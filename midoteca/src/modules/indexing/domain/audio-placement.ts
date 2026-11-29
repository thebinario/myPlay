import type { DiscoveredFile } from './types';

/** An audio file placed in the module whose folder contains it. */
export interface PlannedModuleAudio {
  relativePath: string;
  modulePath: string;
  /** File name without the extension. */
  title: string;
  /** Position among the audios of the same module (natural name order). */
  order: number;
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/**
 * Places each audio in the deepest module folder that contains it (subfolders
 * such as `Módulo 1/Áudios/` included). Audios outside every module are left
 * out. Pure rule: paths are POSIX, relative to the source root.
 */
export function placeModuleAudios(
  audios: readonly DiscoveredFile[],
  modulePaths: readonly string[],
): PlannedModuleAudio[] {
  const byModule = new Map<string, DiscoveredFile[]>();
  for (const audio of audios) {
    const modulePath = deepestContainingModule(audio.relativePath, modulePaths);
    if (modulePath === null) continue;
    byModule.set(modulePath, [...(byModule.get(modulePath) ?? []), audio]);
  }

  const placed: PlannedModuleAudio[] = [];
  for (const modulePath of [...byModule.keys()].sort(collator.compare)) {
    const files = byModule
      .get(modulePath)!
      .sort((a, b) => collator.compare(a.fileName, b.fileName));
    files.forEach((file, order) =>
      placed.push({
        relativePath: file.relativePath,
        modulePath,
        title: stemOf(file.fileName),
        order,
      }),
    );
  }
  return placed.sort((a, b) => collator.compare(a.modulePath, b.modulePath) || a.order - b.order);
}

function deepestContainingModule(
  relativePath: string,
  modulePaths: readonly string[],
): string | null {
  let best: string | null = null;
  for (const modulePath of modulePaths) {
    const contains = modulePath === '' || relativePath.startsWith(`${modulePath}/`);
    if (contains && (best === null || modulePath.length > best.length)) best = modulePath;
  }
  return best;
}

function stemOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}
