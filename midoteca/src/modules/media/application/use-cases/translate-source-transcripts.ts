import { fileNameOf, fileStemOf } from '../../../../core/file-name';
import type { TranscriptTranslationStore } from '../../domain/transcript-translation';
import type { TranscriptTranslator } from '../../domain/transcription';
import type { TranscriptionPacing } from './transcribe-source-media';

export interface TranslateSourceTranscriptsDependencies {
  store: TranscriptTranslationStore;
  translator: TranscriptTranslator;
}

const MEDIA_BATCH = 5;
/** Phrases per request: enough context for the model, small enough to resume. */
const PHRASE_BATCH = 20;

/**
 * Translates the finished transcripts of a source that are in another language
 * to the app language, phrase by phrase (each phrase keeps the original
 * timing). Every batch is saved, so an interruption resumes where it stopped.
 */
export class TranslateSourceTranscripts {
  constructor(private readonly deps: TranslateSourceTranscriptsDependencies) {}

  async execute(sourceId: string, target: string, pacing: TranscriptionPacing): Promise<number> {
    const { store, translator } = this.deps;
    let translated = 0;
    for (;;) {
      const batch = await store.listPending(sourceId, target, MEDIA_BATCH);
      if (batch.length === 0) return translated;
      for (const candidate of batch) {
        if (pacing.signal?.aborted) return translated;
        pacing.reportProgress?.({
          done: translated,
          total: null,
          detail: fileNameOf(candidate.absolutePath),
        });
        await store.begin(candidate.mediaFileId, target, translator.modelId);
        try {
          for (;;) {
            if (pacing.signal?.aborted) return translated;
            await pacing.waitForIdle();
            const segments = await store.untranslated(candidate.mediaFileId, target, PHRASE_BATCH);
            if (segments.length === 0) break;
            const texts = await translator.translate(
              segments.map((segment) => segment.text),
              { from: candidate.from, to: target, signal: pacing.signal },
            );
            if (texts.length !== segments.length) {
              throw new Error(`tradução com ${texts.length} frases para ${segments.length}`);
            }
            await store.save(
              target,
              segments.map((segment, index) => ({
                segmentId: segment.segmentId,
                text: texts[index].trim() || segment.text,
              })),
            );
          }
          await store.complete(candidate.mediaFileId, target);
          translated += 1;
          pacing.reportItem?.({
            subjectId: candidate.mediaFileId,
            fallbackName: fileStemOf(candidate.absolutePath),
            outcome: 'completed',
          });
        } catch (error) {
          if (pacing.signal?.aborted) return translated;
          const message = error instanceof Error ? error.message : String(error);
          await store.fail(candidate.mediaFileId, target, message);
          pacing.reportItem?.({
            subjectId: candidate.mediaFileId,
            fallbackName: fileStemOf(candidate.absolutePath),
            outcome: 'failed',
            error: message,
          });
        }
      }
    }
  }
}
