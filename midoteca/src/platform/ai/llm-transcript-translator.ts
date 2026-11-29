import type { StructuredLlm } from '../../core/structured-llm';
import type { TranscriptTranslator } from '../../modules/media/domain/transcription';

const LANGUAGE_NAMES: Record<string, string> = {
  pt: 'Brazilian Portuguese',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  ja: 'Japanese',
  zh: 'Chinese',
};

function languageName(code: string): string {
  return LANGUAGE_NAMES[code] ?? code;
}

/**
 * Translates transcript phrases with the local language model. The answer is
 * constrained to a JSON array with exactly one translation per phrase, so the
 * timing of each original phrase is kept.
 */
export class LlmTranscriptTranslator implements TranscriptTranslator {
  constructor(private readonly llm: StructuredLlm) {}

  get modelId(): string {
    return this.llm.modelId;
  }

  async translate(
    texts: readonly string[],
    options: { from: string; to: string; signal?: AbortSignal },
  ): Promise<string[]> {
    if (texts.length === 0) return [];
    const from = languageName(options.from);
    const to = languageName(options.to);
    const schema = {
      type: 'object',
      properties: {
        translations: {
          type: 'array',
          items: { type: 'string' },
          minItems: texts.length,
          maxItems: texts.length,
        },
      },
      required: ['translations'],
    };
    const answer = (await this.llm.generateJson(
      {
        system:
          `You translate subtitles of a lesson from ${from} to ${to}. ` +
          'Translate every line faithfully and naturally, one translation per line, in the same order. ' +
          'Lines may be fragments of a sentence that continues in the next line: translate each ' +
          'fragment on its own line, never merge or split lines. Keep names and technical terms. ' +
          'Answer only with the JSON.',
        user: JSON.stringify(texts.map((text, index) => ({ line: index + 1, text }))),
      },
      schema,
      { maxTokens: 200 + texts.join(' ').length * 3, signal: options.signal },
    )) as { translations?: unknown };
    const translations = Array.isArray(answer?.translations) ? answer.translations : [];
    return translations.map((value) => (typeof value === 'string' ? value : ''));
  }
}
