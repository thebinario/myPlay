/** One step of the study methodology the user keeps for a course. */
export interface MethodologyItem {
  id: string;
  courseId: string;
  text: string;
  done: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Markdown notes of a course. They live in a file at the course root folder
 * (`fileName`), so they travel with the course and can be edited elsewhere.
 * `available` is false for courses without a folder (manual courses) or when
 * the folder cannot be reached (e.g. an unplugged drive).
 */
export interface CourseNotes {
  courseId: string;
  available: boolean;
  fileName: string;
  markdown: string;
  /** Whether the notes file already exists on disk. */
  exists: boolean;
  /** Last modification of the file (ISO), null when it does not exist. */
  updatedAt: string | null;
  /** Course folder (resolves captures referenced as `capturas/…png`). */
  folderPath: string | null;
}

/** Notes the user takes on one lesson (Markdown, stored in the catalog). */
export interface LessonNote {
  lessonId: string;
  markdown: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonNoteView {
  lessonId: string;
  courseId: string;
  markdown: string;
  exists: boolean;
  updatedAt: string | null;
  /**
   * Course folder, to resolve captures referenced by the notes
   * (`capturas/…png`); null when the course has no folder.
   */
  folderPath: string | null;
}

/** A note of another lesson of the course, for the history. */
export interface LessonNoteHistoryEntry {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  markdown: string;
  updatedAt: string;
}

/** Screenshot of a lesson saved in the course folder. */
export interface LessonCapture {
  lessonId: string;
  fileName: string;
  /** Relative to the course folder, with `/` (ready for Markdown links). */
  relativePath: string;
  absolutePath: string;
  positionSeconds: number;
}
