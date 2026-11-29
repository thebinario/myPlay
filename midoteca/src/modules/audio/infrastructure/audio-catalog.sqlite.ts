import type { SqliteDatabase } from '../../../platform/persistence/sqlite/database';
import type { AudioTranscriptStatus, ModuleAudioView } from '../domain/entities';
import type { AudioCatalog, LessonAudioContext } from '../domain/ports';

interface AudioRow {
  media_file_id: string;
  title: string;
  root_path: string;
  relative_path: string;
  duration_ms: number | null;
  availability: string;
  play_count: number | null;
  last_played_at: string | null;
}

interface LessonRow {
  id: string;
  title: string;
  detected_title: string | null;
  relative_path: string | null;
}

/** Module audios and their play counters (SQLite). The audio files are only read. */
export class SqliteAudioCatalog implements AudioCatalog {
  constructor(private readonly db: SqliteDatabase) {}

  async lessonContext(lessonId: string): Promise<LessonAudioContext | null> {
    const lesson = this.db
      .prepare(`SELECT module_id AS moduleId FROM lessons WHERE id = ?`)
      .get(lessonId) as { moduleId: string } | undefined;
    if (!lesson) return null;

    const lessons = this.db
      .prepare(
        `SELECT id, title, detected_title, relative_path FROM lessons
          WHERE module_id = ? ORDER BY sort_order, title`,
      )
      .all(lesson.moduleId) as LessonRow[];
    const audios = this.db
      .prepare(
        `SELECT a.media_file_id, a.title, s.root_path, mf.relative_path, mf.duration_ms,
                mf.availability, l.play_count, l.last_played_at
           FROM module_audios a
           JOIN media_files mf ON mf.id = a.media_file_id
           JOIN library_sources s ON s.id = mf.source_id
           LEFT JOIN audio_listens l ON l.media_file_id = a.media_file_id
          WHERE a.module_id = ?
          ORDER BY a.sort_order, a.title`,
      )
      .all(lesson.moduleId) as AudioRow[];

    return {
      lessonId,
      moduleLessons: lessons.map((row) => ({
        id: row.id,
        title: row.title,
        aliases: [row.detected_title, fileStem(row.relative_path)].filter(
          (name): name is string => !!name,
        ),
      })),
      audios: audios.map(mapAudio),
    };
  }

  async isModuleAudio(mediaFileId: string): Promise<boolean> {
    return !!this.db
      .prepare(`SELECT 1 FROM module_audios WHERE media_file_id = ?`)
      .get(mediaFileId);
  }

  async incrementPlayCount(mediaFileId: string, playedAt: string): Promise<number> {
    const row = this.db
      .prepare(
        `INSERT INTO audio_listens (media_file_id, play_count, last_played_at) VALUES (?, 1, ?)
         ON CONFLICT(media_file_id) DO UPDATE
           SET play_count = play_count + 1, last_played_at = excluded.last_played_at
         RETURNING play_count AS playCount`,
      )
      .get(mediaFileId, playedAt) as { playCount: number };
    return row.playCount;
  }

  async transcriptStatus(mediaFileId: string): Promise<AudioTranscriptStatus> {
    const row = this.db
      .prepare(`SELECT status FROM media_transcripts WHERE media_file_id = ?`)
      .get(mediaFileId) as { status: AudioTranscriptStatus } | undefined;
    return row?.status ?? 'pending';
  }
}

function mapAudio(row: AudioRow): ModuleAudioView {
  return {
    mediaFileId: row.media_file_id,
    title: row.title,
    rootPath: row.root_path,
    relativePath: row.relative_path,
    durationMs: row.duration_ms,
    available: row.availability === 'available',
    playCount: row.play_count ?? 0,
    lastPlayedAt: row.last_played_at,
  };
}

function fileStem(relativePath: string | null): string | null {
  if (!relativePath) return null;
  const name = relativePath.split('/').pop() ?? '';
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name || null;
}
