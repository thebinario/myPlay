/** A finished transcript still missing its translation to the app language. */
export interface TranslationCandidate {
  mediaFileId: string;
  absolutePath: string;
  /** Spoken language of the transcript (ISO-639-1). */
  from: string;
}

export interface UntranslatedSegment {
  segmentId: number;
  text: string;
}

/**
 * Persistence of transcript translations, phrase by phrase (same timing as the
 * original). Catalog rows only; media files are never touched.
 */
export interface TranscriptTranslationStore {
  /** Confirmed, finished transcripts in another language, not translated (or failed) yet. */
  listPending(sourceId: string, target: string, limit: number): Promise<TranslationCandidate[]>;
  begin(mediaFileId: string, target: string, model: string): Promise<void>;
  /** Next phrases without a translation, in order (the checkpoint is the data itself). */
  untranslated(mediaFileId: string, target: string, limit: number): Promise<UntranslatedSegment[]>;
  save(target: string, rows: ReadonlyArray<{ segmentId: number; text: string }>): Promise<void>;
  complete(mediaFileId: string, target: string): Promise<void>;
  fail(mediaFileId: string, target: string, error: string): Promise<void>;
}
