import { fileNameOf, fileStemOf } from '../../../../core/file-name';
import {
  TRANSCRIPTION_WINDOW_MS,
  planTranscription,
  shiftSegments,
  transcriptionWindows,
  type AudioDecoder,
  type Transcriber,
  type TranscriptStore,
  type TranscriptionCandidate,
} from '../../domain/transcription';

export interface TranscribeSourceMediaDependencies {
  store: TranscriptStore;
  audio: AudioDecoder;
  transcriber: Transcriber;
}

export interface TranscriptionPacing {
  /** Waits while media is playing: transcription never competes with playback. */
  waitForIdle(): Promise<void>;
  /** Publishes progress to the activity panel. */
  reportProgress?(progress: { done: number; total: number | null; detail: string | null }): void;
  /** Final state of each video, for the activity history (with the failure reason). */
  reportItem?(item: {
    subjectId: string | null;
    fallbackName: string;
    outcome: 'completed' | 'failed';
    error?: string | null;
  }): void;
  signal?: AbortSignal;
}

const BATCH_SIZE = 5;

/**
 * Transcribes, window by window, the videos of a source that have no subtitle.
 * Each window is persisted with its checkpoint, so an interruption resumes at
 * the last finished window. Identical copies (same sha256) reuse a finished
 * transcript instead of spending CPU again. The spoken language is detected
 * from the first window (when the transcriber can); an older transcript in
 * another language is redone, one in the right language is only confirmed.
 * `language` is the fallback when there is no detection. Media files are only read.
 */
export class TranscribeSourceMedia {
  constructor(private readonly deps: TranscribeSourceMediaDependencies) {}

  async execute(sourceId: string, language: string, pacing: TranscriptionPacing): Promise<number> {
    const { store, audio, transcriber } = this.deps;
    let transcribed = 0;
    const verify = typeof transcriber.detectLanguage === 'function';
    const total = await store.countPending(sourceId, { verify });
    for (;;) {
      const batch = await store.listPending(sourceId, BATCH_SIZE, { verify });
      if (batch.length === 0) {
        pacing.reportProgress?.({
          done: transcribed,
          total: Math.max(total, transcribed),
          detail: null,
        });
        return transcribed;
      }
      for (const candidate of batch) {
        if (pacing.signal?.aborted) return transcribed;
        pacing.reportProgress?.({
          done: transcribed,
          total: Math.max(total, transcribed + 1),
          detail: fileNameOf(candidate.absolutePath),
        });

        const twin =
          candidate.processedMs === 0 && !candidate.transcribed
            ? await store.findTranscribedTwin(candidate.mediaFileId)
            : null;
        const report = (outcome: 'completed' | 'failed', error?: string) =>
          pacing.reportItem?.({
            subjectId: candidate.mediaFileId,
            fallbackName: fileStemOf(candidate.absolutePath),
            outcome,
            error: error ?? null,
          });
        if (twin) {
          await store.copyFrom(twin, candidate);
          transcribed += 1;
          report('completed');
          continue;
        }

        try {
          const detected = await this.detect(candidate, pacing);
          const plan = planTranscription(candidate, detected, language);
          if (plan.action === 'confirm') {
            await store.confirmLanguage(candidate.mediaFileId, plan.language);
            continue;
          }
          const startMs = await store.begin(
            { ...candidate, processedMs: plan.fromMs },
            transcriber.modelId,
            plan.language,
            plan.confirmed,
          );
          for (const window of transcriptionWindows(candidate.durationMs, startMs)) {
            if (pacing.signal?.aborted) return transcribed;
            await pacing.waitForIdle();
            const samples = await audio.decodeWindow(
              candidate.absolutePath,
              window.offsetMs,
              window.lengthMs,
            );
            const segments = await transcriber.transcribe(samples, { language: plan.language });
            await store.appendWindow(
              candidate.mediaFileId,
              shiftSegments(segments, window.offsetMs, window.lengthMs),
              window.offsetMs + window.lengthMs,
            );
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (await store.noteError(candidate.mediaFileId, message)) {
            report('failed', message);
            continue;
          }
          throw error;
        }
        await store.complete(candidate.mediaFileId);
        transcribed += 1;
        report('completed');
      }
    }
  }

  /** Spoken language from the first window; null when the transcriber cannot tell. */
  private async detect(
    candidate: TranscriptionCandidate,
    pacing: TranscriptionPacing,
  ): Promise<string | null> {
    const { audio, transcriber } = this.deps;
    if (!transcriber.detectLanguage || candidate.languageConfirmed) return null;
    await pacing.waitForIdle();
    const sample = await audio.decodeWindow(
      candidate.absolutePath,
      0,
      Math.min(TRANSCRIPTION_WINDOW_MS, candidate.durationMs),
    );
    return transcriber.detectLanguage(sample);
  }
}
