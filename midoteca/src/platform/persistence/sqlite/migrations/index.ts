import { migration0001InitialSchema } from './0001-initial-schema';
import { migration0002Indexing } from './0002-indexing';
import { migration0003CourseOrganization } from './0003-course-organization';
import { migration0004LibraryType } from './0004-library-type';
import { migration0005Collections } from './0005-collections';
import { migration0006WatchCoverage } from './0006-watch-coverage';
import { migration0007MediaAnalysis } from './0007-media-analysis';
import { migration0008ContentSearch } from './0008-content-search';
import { migration0009Transcripts } from './0009-transcripts';
import { migration0010ChunkEmbeddings } from './0010-chunk-embeddings';
import { migration0011MediaPlayability } from './0011-media-playability';
import { migration0012OrganizationSuggestions } from './0012-organization-suggestions';
import { migration0013StudyPlanner } from './0013-study-planner';
import { migration0014StudyLibraryTracks } from './0014-study-library-tracks';
import { migration0015CourseMethodology } from './0015-course-methodology';
import { migration0016LessonNotes } from './0016-lesson-notes';
import { migration0017DocumentAnnotations } from './0017-document-annotations';
import { migration0018ModuleAudios } from './0018-module-audios';
import { migration0019AiPlacement } from './0019-ai-placement';
import { migration0020CourseFiles } from './0020-course-files';
import { migration0021TranscriptLanguages } from './0021-transcript-languages';
import type { Migration } from './types';

/** Ordered, append-only list. Never reorder or renumber existing entries. */
export const MIGRATIONS: readonly Migration[] = [
  migration0001InitialSchema,
  migration0002Indexing,
  migration0003CourseOrganization,
  migration0004LibraryType,
  migration0005Collections,
  migration0006WatchCoverage,
  migration0007MediaAnalysis,
  migration0008ContentSearch,
  migration0009Transcripts,
  migration0010ChunkEmbeddings,
  migration0011MediaPlayability,
  migration0012OrganizationSuggestions,
  migration0013StudyPlanner,
  migration0014StudyLibraryTracks,
  migration0015CourseMethodology,
  migration0016LessonNotes,
  migration0017DocumentAnnotations,
  migration0018ModuleAudios,
  migration0019AiPlacement,
  migration0020CourseFiles,
  migration0021TranscriptLanguages,
];
