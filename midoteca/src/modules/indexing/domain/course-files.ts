import type { DiscoveredFile } from './types';

/** A file the app does not open, placed in its module (or in the course). */
export interface PlannedCourseFile {
  relativePath: string;
  coursePath: string;
  /** Deepest module folder that contains it; null when it sits outside modules. */
  modulePath: string | null;
  fileName: string;
  extension: string;
  /** Position among the files of the same module/course (natural name order). */
  order: number;
}

/** Files the app itself writes in the course folder (notebook). */
const APP_FILES = new Set(['notas.md']);
const APP_FOLDERS = ['capturas/'];

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/**
 * Places every other (unsupported) file: in the deepest module folder that
 * contains it, else at its course level. Files outside every course, and the
 * notebook files the app writes at the course root, are left out. Pure rule.
 */
export function placeCourseFiles(
  files: readonly DiscoveredFile[],
  modulePaths: readonly string[],
  coursePaths: readonly string[],
): PlannedCourseFile[] {
  const groups = new Map<string, PlannedCourseFile[]>();
  for (const file of files) {
    const coursePath = deepestContaining(file.relativePath, coursePaths);
    if (coursePath === null || isAppFile(file.relativePath, coursePath)) continue;
    const modulePath = deepestContaining(file.relativePath, modulePaths);
    const key = `${coursePath}\u0000${modulePath ?? ''}`;
    groups.set(key, [
      ...(groups.get(key) ?? []),
      {
        relativePath: file.relativePath,
        coursePath,
        modulePath,
        fileName: file.fileName,
        extension: file.extension,
        order: 0,
      },
    ]);
  }

  const placed: PlannedCourseFile[] = [];
  for (const group of groups.values()) {
    group
      .sort((a, b) => collator.compare(a.relativePath, b.relativePath))
      .forEach((file, order) => placed.push({ ...file, order }));
  }
  return placed.sort(
    (a, b) =>
      collator.compare(a.coursePath, b.coursePath) ||
      collator.compare(a.modulePath ?? '', b.modulePath ?? '') ||
      a.order - b.order,
  );
}

function isAppFile(relativePath: string, coursePath: string): boolean {
  const inside = coursePath === '' ? relativePath : relativePath.slice(coursePath.length + 1);
  return APP_FILES.has(inside) || APP_FOLDERS.some((folder) => inside.startsWith(folder));
}

function deepestContaining(relativePath: string, folders: readonly string[]): string | null {
  let best: string | null = null;
  for (const folder of folders) {
    const contains = folder === '' || relativePath.startsWith(`${folder}/`);
    if (contains && (best === null || folder.length > best.length)) best = folder;
  }
  return best;
}
