import type { Cue } from '../../../core/domain/subtitles';

/** Audio is transcribed in windows of this length (Whisper's native context). */
export const TRANSCRIPTION_WINDOW_MS = 30_000;
/** Language used when nothing better is known (product language). */
export const DEFAULT_TRANSCRIPTION_LANGUAGE = 'portuguese';

export interface TranscriptionWindow {
  offsetMs: number;
  lengthMs: number;
}

/** Remaining windows from the checkpoint (`processedMs`) to the end. */
export function transcriptionWindows(
  durationMs: number,
  processedMs: number,
  windowMs = TRANSCRIPTION_WINDOW_MS,
): TranscriptionWindow[] {
  const windows: TranscriptionWindow[] = [];
  for (let offsetMs = Math.max(0, processedMs); offsetMs < durationMs; offsetMs += windowMs) {
    windows.push({ offsetMs, lengthMs: Math.min(windowMs, durationMs - offsetMs) });
  }
  return windows;
}

/** Moves window-relative segments to media time, clamped to the window. */
export function shiftSegments(segments: Cue[], offsetMs: number, lengthMs: number): Cue[] {
  return segments
    .map((segment) => ({
      startMs: offsetMs + Math.max(0, Math.min(segment.startMs, lengthMs)),
      endMs: offsetMs + Math.max(0, Math.min(segment.endMs, lengthMs)),
      text: segment.text.replace(/\s+/g, ' ').trim(),
    }))
    .filter((segment) => segment.text.length > 0);
}

/** ISO-639-1 code for the Whisper language name used to transcribe. */
export function languageCode(whisperLanguage: string): string {
  const codes: Record<string, string> = {
    portuguese: 'pt',
    english: 'en',
    spanish: 'es',
    french: 'fr',
    german: 'de',
    italian: 'it',
  };
  return codes[whisperLanguage.toLowerCase()] ?? whisperLanguage.slice(0, 2).toLowerCase();
}

/** Decodes a window of a media file as 16 kHz mono float32 samples. Read-only. */
export interface AudioDecoder {
  decodeWindow(absolutePath: string, offsetMs: number, lengthMs: number): Promise<Float32Array>;
}

/** Speech-to-text over 16 kHz mono audio; segments are relative to the audio. */
export interface Transcriber {
  readonly modelId: string;
  transcribe(audio: Float32Array, options: { language: string }): Promise<Cue[]>;
  /**
   * Spoken language of a window (ISO-639-1, e.g. `en`). Without it, the
   * configured language is used (and old transcripts are not re-checked).
   */
  detectLanguage?(audio: Float32Array): Promise<string>;
}

/** Translates transcript phrases, keeping their order and count. */
export interface TranscriptTranslator {
  readonly modelId: string;
  translate(
    texts: readonly string[],
    options: { from: string; to: string; signal?: AbortSignal },
  ): Promise<string[]>;
}

/** Where a video stands in local transcription, as the catalog shows it. */
export type MediaTranscriptionState = 'transcribing' | 'transcribed' | 'failed';

const STATE_BY_STATUS: Record<string, MediaTranscriptionState> = {
  in_progress: 'transcribing',
  done: 'transcribed',
  failed: 'failed',
};

/** Maps the persisted transcript status; unknown/absent → not transcribed (null). */
export function transcriptionStateOf(status: string | null): MediaTranscriptionState | null {
  return status ? (STATE_BY_STATUS[status] ?? null) : null;
}

export interface TranscriptionCandidate {
  mediaFileId: string;
  sourceId: string;
  absolutePath: string;
  durationMs: number;
  sha256: string | null;
  /** Identity of the file version; a change restarts the transcript. */
  fingerprint: string;
  /** Checkpoint of an interrupted transcription, in ms. */
  processedMs: number;
  /** Language of the existing transcript of this same file version, if any. */
  previousLanguage: string | null;
  /** True when that language was detected from the audio (not just configured). */
  languageConfirmed: boolean;
  /** The existing transcript of this file version is finished (only re-checked). */
  transcribed: boolean;
}

/** What to do with a candidate once the spoken language is known. */
export type TranscriptionPlan =
  | { action: 'confirm'; language: string }
  | { action: 'transcribe'; language: string; fromMs: number; confirmed: boolean };

/**
 * Pure rule: an existing transcript in the detected language is kept (only
 * confirmed, or resumed); one in another language starts over. Without
 * detection, the configured language is used as before.
 */
export function planTranscription(
  candidate: Pick<
    TranscriptionCandidate,
    'processedMs' | 'previousLanguage' | 'languageConfirmed' | 'transcribed'
  >,
  detected: string | null,
  configuredLanguage: string,
): TranscriptionPlan {
  if (candidate.languageConfirmed && candidate.previousLanguage) {
    return {
      action: 'transcribe',
      language: candidate.previousLanguage,
      fromMs: candidate.processedMs,
      confirmed: true,
    };
  }
  if (detected === null) {
    return {
      action: 'transcribe',
      language: configuredLanguage,
      fromMs: candidate.processedMs,
      confirmed: false,
    };
  }
  const sameLanguage =
    candidate.previousLanguage !== null && languageCode(candidate.previousLanguage) === detected;
  if (sameLanguage && candidate.transcribed) return { action: 'confirm', language: detected };
  return {
    action: 'transcribe',
    language: detected,
    fromMs: sameLanguage ? candidate.processedMs : 0,
    confirmed: true,
  };
}

export type TranscriptLanguageStatus = 'pending' | 'in_progress' | 'done' | 'failed';

/** One language a transcript can be read in: the spoken one or a translation. */
export interface TranscriptLanguage {
  code: string;
  original: boolean;
  status: TranscriptLanguageStatus;
}

/**
 * Languages offered for a transcript: the original (once detected) and the
 * app language when it differs (translated by the local AI).
 */
export function transcriptLanguages(
  original: { language: string; confirmed: boolean; status: TranscriptLanguageStatus } | null,
  target: string,
  translationStatus: TranscriptLanguageStatus | null,
): TranscriptLanguage[] {
  if (!original) return [];
  const code = languageCode(original.language);
  const languages: TranscriptLanguage[] = [{ code, original: true, status: original.status }];
  if (original.confirmed && original.status === 'done' && code !== languageCode(target)) {
    languages.push({
      code: languageCode(target),
      original: false,
      status: translationStatus ?? 'pending',
    });
  }
  return languages;
}

export interface TranscriptionStatus {
  pending: number;
  inProgress: number;
  done: number;
  failed: number;
}

/** Persistence of transcripts. Writes catalog rows only, never media files. */
export interface TranscriptStore {
  /**
   * Videos with a known duration, without subtitles, not yet (fully)
   * transcribed. With `verify`, also finished transcripts whose language was
   * never detected (re-checked once).
   */
  listPending(
    sourceId: string,
    limit: number,
    options?: { verify?: boolean },
  ): Promise<TranscriptionCandidate[]>;
  countPending(sourceId: string, options?: { verify?: boolean }): Promise<number>;
  /**
   * Starts (or restarts, from `candidate.processedMs` = 0) a transcript; a
   * restart drops its segments and translations.
   */
  begin(
    candidate: TranscriptionCandidate,
    model: string,
    language: string,
    confirmed?: boolean,
  ): Promise<number>;
  /** The finished transcript is in the detected language: keep it, marked confirmed. */
  confirmLanguage(mediaFileId: string, language: string): Promise<void>;
  /** Appends a window's segments and advances the checkpoint atomically. */
  appendWindow(mediaFileId: string, segments: Cue[], processedMs: number): Promise<void>;
  complete(mediaFileId: string): Promise<void>;
  fail(mediaFileId: string, error: string): Promise<void>;
  /**
   * Records an error. Returns true when the transcript already failed before
   * (it is then marked failed and skipped); false on the first error, so the
   * job can retry a transient failure and resume from the checkpoint.
   */
  noteError(mediaFileId: string, error: string): Promise<boolean>;
  /** A finished transcript of an identical file (same sha256), if any. */
  findTranscribedTwin(mediaFileId: string): Promise<string | null>;
  copyFrom(sourceMediaFileId: string, candidate: TranscriptionCandidate): Promise<void>;
  status(): Promise<TranscriptionStatus>;
}
