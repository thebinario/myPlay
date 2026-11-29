import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../../src/index';
import type {
  AudioDecoder,
  Transcriber,
  TranscriptTranslator,
} from '../../../../src/modules/media';
import { createTempDatabase, type TempDatabase } from '../../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../../helpers/temp-library';

const prober = { probe: async () => ({ durationMs: 40_000 }) };
const sampler = { sampleHashes: async () => [] };

/** The fake decoder tells the fake Whisper which language the file speaks. */
const decoder: AudioDecoder = {
  decodeWindow: async (path, offsetMs) =>
    Float32Array.from([offsetMs, /english/i.test(path) ? 1 : 0]),
};

function fakeWhisper(options: { detects: boolean }) {
  const calls: Array<{ offsetMs: number; language: string }> = [];
  const detections: number[] = [];
  const transcriber: Transcriber = {
    modelId: 'fake-whisper',
    transcribe: async (audio, { language }) => {
      calls.push({ offsetMs: audio[0], language });
      const english = language === 'en';
      return [
        {
          startMs: 1_000,
          endMs: 4_000,
          text: english ? `hello at ${audio[0] / 1000}` : `olá no ${audio[0] / 1000}`,
        },
      ];
    },
    ...(options.detects
      ? {
          detectLanguage: async (audio: Float32Array) => {
            detections.push(audio[0]);
            return audio[1] === 1 ? 'en' : 'pt';
          },
        }
      : {}),
  };
  return { transcriber, calls, detections };
}

function fakeTranslator() {
  const calls: Array<{ texts: string[]; from: string; to: string }> = [];
  const translator: TranscriptTranslator = {
    modelId: 'fake-llm',
    translate: async (texts, { from, to }) => {
      calls.push({ texts: [...texts], from, to });
      return texts.map((text) => text.replace('hello at', 'olá em'));
    },
  };
  return { translator, calls };
}

describe('transcrição no idioma do áudio + tradução para o português (SQLite + fakes)', () => {
  let temp: TempDatabase;
  let library: TempLibrary;
  let app: Midoteca;
  let whisper: ReturnType<typeof fakeWhisper>;
  let translation: ReturnType<typeof fakeTranslator>;

  function open(options: { detects: boolean; translates?: boolean }) {
    whisper = fakeWhisper(options);
    translation = fakeTranslator();
    app = createMidoteca({
      databaseFile: temp.file,
      mediaTools: { prober, sampler },
      aiTools: {
        transcriber: whisper.transcriber,
        audio: decoder,
        ...(options.translates === false ? {} : { translator: translation.translator }),
      },
    });
  }

  async function reopen(options: { detects: boolean }) {
    await app.jobRunner.stop();
    app.close();
    open(options);
  }

  beforeEach(() => {
    temp = createTempDatabase();
    library = createTempLibrary();
    library.write('Curso/Módulo 1/01 - Aula.mp4', 'video');
    library.write('Curso/Módulo 1/Dialogo English.mp3', 'audio-en');
    library.write('Curso/Módulo 1/Resumo.mp3', 'audio-pt');
  });

  afterEach(async () => {
    await app.jobRunner.stop();
    if (app.database.isOpen) app.close();
    temp.cleanup();
    library.cleanup();
  });

  async function scanAndProcess(): Promise<void> {
    const sources = await app.sources.listSources();
    const source = sources[0] ?? (await app.sources.addSource({ rootPath: library.root }));
    await app.indexer.runScan({ sourceId: source.id });
    await app.jobRunner.drain();
  }

  async function audioId(title: string): Promise<string> {
    const [course] = (await app.queries.listCourses({ limit: 10, offset: 0 })).items;
    const lesson = (await app.courses.getTree(course.id))!.modules[0].lessons[0];
    const audios = await app.audio.listForLesson(lesson.id);
    return [...audios.lessonAudios, ...audios.moduleAudios].find((a) => a.title === title)!
      .mediaFileId;
  }

  it('transcreve no idioma detectado e traduz para o português, com os mesmos tempos', async () => {
    open({ detects: true });
    await scanAndProcess();
    const id = await audioId('Dialogo English');

    const original = await app.audio.transcript(id);
    expect(original).toMatchObject({
      status: 'done',
      language: 'en',
      originalLanguage: 'en',
      languages: [
        { code: 'en', original: true, status: 'done' },
        { code: 'pt', original: false, status: 'done' },
      ],
    });
    expect(original.cues[0]).toEqual({ startMs: 1_000, endMs: 4_000, text: 'hello at 0' });

    const translated = await app.audio.transcript(id, 'pt');
    expect(translated.language).toBe('pt');
    expect(translated.cues[0]).toEqual({ startMs: 1_000, endMs: 4_000, text: 'olá em 0' });
    expect(translation.calls.every((call) => call.from === 'en' && call.to === 'pt')).toBe(true);
  });

  it('áudio já em português não é traduzido', async () => {
    open({ detects: true });
    await scanAndProcess();

    const transcript = await app.audio.transcript(await audioId('Resumo'));
    expect(transcript).toMatchObject({ language: 'pt', originalLanguage: 'pt' });
    expect(transcript.languages).toEqual([{ code: 'pt', original: true, status: 'done' }]);
    expect(translation.calls.flatMap((call) => call.texts)).not.toContain('olá no 0');
  });

  it('sem a tradução pronta, o português aparece como pendente e o original continua', async () => {
    open({ detects: true, translates: false });
    await scanAndProcess();
    const id = await audioId('Dialogo English');

    const transcript = await app.audio.transcript(id, 'pt');
    expect(transcript.languages).toEqual([
      { code: 'en', original: true, status: 'done' },
      { code: 'pt', original: false, status: 'pending' },
    ]);
    expect(transcript).toMatchObject({ language: 'pt', cues: [] });
  });

  it('refaz a transcrição antiga feita em português num áudio em inglês', async () => {
    open({ detects: false });
    await scanAndProcess();
    expect(whisper.calls.every((call) => call.language === 'portuguese')).toBe(true);

    await reopen({ detects: true });
    await scanAndProcess();
    const id = await audioId('Dialogo English');

    expect(whisper.calls.filter((call) => call.language === 'en')).not.toHaveLength(0);
    expect(whisper.calls.some((call) => call.language === 'pt')).toBe(false);
    const transcript = await app.audio.transcript(id);
    expect(transcript).toMatchObject({ originalLanguage: 'en' });
    expect(transcript.cues[0].text).toBe('hello at 0');
    expect((await app.audio.transcript(id, 'pt')).cues[0].text).toBe('olá em 0');
  });

  it('a transcrição antiga que já estava no idioma certo só é confirmada', async () => {
    open({ detects: false });
    await scanAndProcess();
    await reopen({ detects: true });
    await scanAndProcess();

    // Só detectou (uma janela por arquivo) e retranscreveu apenas o áudio em inglês.
    expect(whisper.calls.map((call) => call.language)).toEqual(['en', 'en']);
    const db = new Database(temp.file, { readonly: true });
    expect(
      db
        .prepare(`SELECT language FROM media_transcripts ORDER BY language`)
        .all()
        .map((row) => (row as { language: string }).language),
    ).toEqual(['en', 'pt', 'pt']);
    db.close();
  });

  it('o vídeo ganha a legenda original e a traduzida no player', async () => {
    library.write('Curso/Módulo 1/02 - Lesson English.mp4', 'video-en');
    open({ detects: true });
    await scanAndProcess();
    const [course] = (await app.queries.listCourses({ limit: 10, offset: 0 })).items;
    const lesson = (await app.courses.getTree(course.id))!.modules[0].lessons.find((l) =>
      l.title.includes('English'),
    )!;

    const tracks = await app.subtitles.forLesson(lesson.id);
    expect(tracks.map((track) => [track.language, track.generated, track.cues[0]?.text])).toEqual([
      ['en', true, 'hello at 0'],
      ['pt', true, 'olá em 0'],
    ]);
  });
});
