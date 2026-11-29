import type { MethodologyItem } from './entities';

export interface MethodologyRepository {
  list(courseId: string): Promise<MethodologyItem[]>;
  find(itemId: string): Promise<MethodologyItem | null>;
  nextSortOrder(courseId: string): Promise<number>;
  save(item: MethodologyItem): Promise<MethodologyItem>;
  remove(itemId: string): Promise<void>;
}

/** Where a course lives on disk. */
export interface CourseFolderLocator {
  /** Whether the course exists in the catalog. */
  exists(courseId: string): Promise<boolean>;
  /** Absolute folder of the course; null for courses without a folder. */
  folderOf(courseId: string): Promise<string | null>;
}

export interface NotesFile {
  content: string;
  modifiedAt: string;
}

/** Reads and writes the notes file inside a course folder. */
export interface NotesFileStore {
  /** Whether the folder can be reached (exists and is a directory). */
  folderReachable(folder: string): Promise<boolean>;
  read(folder: string, fileName: string): Promise<NotesFile | null>;
  write(folder: string, fileName: string, content: string): Promise<NotesFile>;
}
