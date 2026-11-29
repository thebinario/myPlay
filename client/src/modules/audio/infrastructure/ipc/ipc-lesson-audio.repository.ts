import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import { buildMediaUrl } from '@/modules/library/infrastructure/ipc/map-catalog';
import type {
  AudioTranscriptView,
  LessonAudioRepository,
  LessonAudioView,
  LessonAudiosView,
} from '@/modules/audio/domain/lesson-audio';

interface CoreAudio {
  mediaFileId: string;
  title: string;
  rootPath: string;
  relativePath: string;
  durationMs: number | null;
  available: boolean;
  playCount: number;
}

function toView(audio: CoreAudio): LessonAudioView {
  return {
    id: audio.mediaFileId,
    title: audio.title,
    url: buildMediaUrl(audio.rootPath, audio.relativePath),
    durationMs: audio.durationMs,
    available: audio.available,
    playCount: audio.playCount,
  };
}

/** Adapter IPC dos áudios da aula (`audio.*`). */
export class IpcLessonAudioRepository implements LessonAudioRepository {
  readonly available = true;

  constructor(private readonly bridge: MidotecaBridge) {}

  async listForLesson(lessonId: string): Promise<LessonAudiosView> {
    const result = await this.bridge.invoke('audio.lesson.list', { lessonId });
    return {
      lessonAudios: result.lessonAudios.map(toView),
      moduleAudios: result.moduleAudios.map(toView),
    };
  }

  async recordPlay(audioId: string): Promise<number> {
    const result = await this.bridge.invoke('audio.plays.record', { mediaFileId: audioId });
    return result.playCount;
  }

  async transcript(audioId: string, language?: string): Promise<AudioTranscriptView> {
    const result = await this.bridge.invoke('audio.transcript.get', {
      mediaFileId: audioId,
      ...(language ? { language } : {}),
    });
    return {
      status: result.status,
      language: result.language,
      languages: result.languages,
      cues: result.cues,
    };
  }
}
