import type { Cue } from '../../core/domain/subtitles';
import type { Transcriber } from '../../modules/media/domain/transcription';
import { localModelOptions, type LocalModelOptions } from './local-models';

interface AsrChunk {
  timestamp: [number, number | null];
  text: string;
}

interface WhisperTensor {
  data: ArrayLike<number>;
  dims: number[];
}

type AsrPipeline = ((
  audio: Float32Array,
  options: { return_timestamps: boolean; language: string; task: string },
) => Promise<{ text: string; chunks?: AsrChunk[] }>) & {
  processor: (audio: Float32Array) => Promise<{ input_features: unknown }>;
  model: ((inputs: {
    input_features: unknown;
    decoder_input_ids: unknown;
  }) => Promise<{ logits: WhisperTensor }>) & {
    generation_config: { decoder_start_token_id: number; lang_to_id: Record<string, number> };
  };
};

export const WHISPER_MODEL = 'onnx-community/whisper-base';

/**
 * Local speech-to-text with Whisper (transformers.js + onnxruntime-node). The
 * model is downloaded on first use into the app data folder and then works
 * offline. ONNX inference runs on native threads; only feature extraction
 * touches the JS thread, once per 30 s window.
 */
export class WhisperTranscriber implements Transcriber {
  readonly modelId = WHISPER_MODEL;
  private pipeline: Promise<AsrPipeline> | null = null;

  constructor(private readonly options: LocalModelOptions) {}

  async transcribe(audio: Float32Array, { language }: { language: string }): Promise<Cue[]> {
    if (audio.length === 0) return [];
    const asr = await this.load();
    const output = await asr(audio, { return_timestamps: true, language, task: 'transcribe' });
    const durationMs = Math.round((audio.length / 16_000) * 1000);
    const chunks = output.chunks?.length
      ? output.chunks
      : [{ timestamp: [0, durationMs / 1000] as [number, number], text: output.text }];
    return chunks.map((chunk) => ({
      startMs: Math.round(chunk.timestamp[0] * 1000),
      endMs: Math.round((chunk.timestamp[1] ?? durationMs / 1000) * 1000),
      text: chunk.text,
    }));
  }

  /**
   * Spoken language: one decoder step after <|startoftranscript|>, choosing the
   * most likely language token (what Whisper itself does when no language is
   * given; transformers.js would otherwise assume English).
   */
  async detectLanguage(audio: Float32Array): Promise<string> {
    const asr = await this.load();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Tensor } = require('@huggingface/transformers') as {
      Tensor: new (type: string, data: BigInt64Array, dims: number[]) => unknown;
    };
    const { input_features } = await asr.processor(audio);
    const config = asr.model.generation_config;
    const decoderInput = new Tensor(
      'int64',
      BigInt64Array.from([BigInt(config.decoder_start_token_id)]),
      [1, 1],
    );
    const { logits } = await asr.model({ input_features, decoder_input_ids: decoderInput });
    let best: { token: string; score: number } | null = null;
    for (const [token, id] of Object.entries(config.lang_to_id)) {
      const score = logits.data[id];
      if (!best || score > best.score) best = { token, score };
    }
    const match = best ? /^<\|([a-z]{2,3})\|>$/.exec(best.token) : null;
    return match ? match[1] : 'en';
  }

  private load(): Promise<AsrPipeline> {
    this.pipeline ??= (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { pipeline } = require('@huggingface/transformers') as {
        pipeline: (task: string, model: string, options: object) => Promise<AsrPipeline>;
      };
      return pipeline(
        'automatic-speech-recognition',
        WHISPER_MODEL,
        localModelOptions(this.options, WHISPER_MODEL, 'q8'),
      );
    })();
    this.pipeline.catch(() => {
      this.pipeline = null;
    });
    return this.pipeline;
  }
}
