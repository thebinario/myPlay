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
}
