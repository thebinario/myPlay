import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../../src/index';
import { NotFoundError, ValidationError } from '../../../../src/core/errors';
import type { AudioDecoder, Transcriber } from '../../../../src/modules/media';
import { createTempDatabase, type TempDatabase } from '../../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');
const mediaTools = {
  prober: { probe: async () => ({ durationMs: 30_000 }) },
  sampler: { sampleHashes: async () => [] },
};
const transcriber: Transcriber = {
  modelId: 'fake-whisper',
  transcribe: async () => [
    { startMs: 0, endMs: 4_000, text: 'Bem-vindo à introdução.' },
    { startMs: 4_000, endMs: 9_000, text: 'Hoje vamos configurar o ambiente.' },
  ],
};
const audioDecoder: AudioDecoder = { decodeWindow: async () => Float32Array.from([0]) };

/**
 * Áudios dos módulos: aparecem conforme a aula (pelo nome), contam quantas
 * vezes foram ouvidos e trazem a transcrição com o tempo de cada frase.
 */
describe('audio — áudios da aula (SQLite + arquivos reais)', () => {
  let temp: TempDatabase;
  let library: TempLibrary;
  let app: Midoteca;
  let sourceId: string;
  let rootPath: string;
  let lessons: Record<string, string>;

  const open = () =>
    createMidoteca({
      databaseFile: temp.file,
      mediaTools,
      aiTools: { transcriber, audio: audioDecoder },
    });

  beforeEach(async () => {
    temp = createTempDatabase();
    library = createTempLibrary();
    library.write('Curso/Módulo 1/01 - Introdução.mp4', 'v1', MTIME);
    library.write('Curso/Módulo 1/02 - Configuração.mp4', 'v2', MTIME);
    library.write('Curso/Módulo 1/04 - Jack Hannaford 01.mp4', 'v4', MTIME);
    library.write('Curso/Módulo 1/Áudios/Introdução.mp3', 'a1', MTIME);
    library.write('Curso/Módulo 1/Glossário do módulo.mp3', 'a2', MTIME);
    library.write(
      'Curso/Módulo 1/Materiais do Modulo 01/Materiais do Módulo 01/Jack Hannaford 1/AUDIO Jack Hannaford 01 Jake.mp3',
      'a4',
      MTIME,
    );
    library.write('Curso/Módulo 2/03 - Rede.mp4', 'v3', MTIME);
    library.write('Curso/Módulo 2/03 - Rede.m4a', 'a3', MTIME);
    app = open();
    const source = await app.sources.addSource({ rootPath: library.root });
    sourceId = source.id;
    rootPath = source.rootPath;
    await app.indexer.runScan({ sourceId });
    lessons = {};
    for (const course of await app.courses.listBySource(sourceId)) {
      for (const module of await app.courses.listModules(course.id)) {
        for (const lesson of await app.courses.listLessons(module.id)) {
          lessons[lesson.title] = lesson.id;
        }
      }
    }
  });

  afterEach(async () => {
    await app.jobRunner.stop();
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  it('mostra o áudio com o nome da aula e os áudios gerais do módulo', async () => {
    const intro = await app.audio.listForLesson(lessons['Introdução']);

    expect(intro.lessonAudios).toMatchObject([
      {
        title: 'Introdução',
        relativePath: 'Curso/Módulo 1/Áudios/Introdução.mp3',
        rootPath,
        playCount: 0,
      },
    ]);
    expect(intro.moduleAudios.map((audio) => audio.title)).toEqual(['Glossário do módulo']);

    const config = await app.audio.listForLesson(lessons['Configuração']);
    expect(config.lessonAudios).toEqual([]);
    expect(config.moduleAudios.map((audio) => audio.title)).toEqual(['Glossário do módulo']);

    const rede = await app.audio.listForLesson(lessons['Rede']);
    expect(rede.lessonAudios.map((audio) => audio.title)).toEqual(['03 - Rede']);
    expect(rede.moduleAudios).toEqual([]);
  });

  it('encontra o áudio em pasta profunda do módulo e o coloca na aula certa', async () => {
    const jack = await app.audio.listForLesson(lessons['Jack Hannaford 01']);

    expect(jack.lessonAudios).toMatchObject([
      {
        title: 'AUDIO Jack Hannaford 01 Jake',
        relativePath:
          'Curso/Módulo 1/Materiais do Modulo 01/Materiais do Módulo 01/Jack Hannaford 1/AUDIO Jack Hannaford 01 Jake.mp3',
      },
    ]);
    expect(jack.moduleAudios.map((audio) => audio.title)).toEqual(['Glossário do módulo']);

    // O áudio da aula não aparece duplicado nas demais aulas do módulo.
    const intro = await app.audio.listForLesson(lessons['Introdução']);
    expect(intro.lessonAudios.map((audio) => audio.title)).toEqual(['Introdução']);
    expect(intro.moduleAudios.map((audio) => audio.title)).toEqual(['Glossário do módulo']);
  });

  it('a árvore do curso informa quantos áudios cada módulo tem', async () => {
    const [course] = await app.courses.listBySource(sourceId);
    const tree = (await app.courses.getTree(course.id))!;

    expect(tree.modules.map((module) => [module.title, module.audioCount])).toEqual([
      ['Módulo 1', 3],
      ['Módulo 2', 1],
    ]);
  });

  it('áudios não viram aulas nem documentos', async () => {
    // O indexador tira a numeração do título da aula.
    expect(Object.keys(lessons).sort()).toEqual([
      'Configuração',
      'Introdução',
      'Jack Hannaford 01',
      'Rede',
    ]);
  });

  it('conta cada vez que o áudio foi ouvido até o fim, e o contador persiste', async () => {
    const [audio] = (await app.audio.listForLesson(lessons['Introdução'])).lessonAudios;

    expect(await app.audio.recordPlay(audio.mediaFileId)).toEqual({
      mediaFileId: audio.mediaFileId,
      playCount: 1,
    });
    expect((await app.audio.recordPlay(audio.mediaFileId)).playCount).toBe(2);

    app.close();
    app = open();
    const [again] = (await app.audio.listForLesson(lessons['Introdução'])).lessonAudios;
    expect(again.playCount).toBe(2);
  });

  it('reescanear mantém os áudios e o contador, sem duplicar', async () => {
    const [audio] = (await app.audio.listForLesson(lessons['Introdução'])).lessonAudios;
    await app.audio.recordPlay(audio.mediaFileId);

    await app.indexer.runScan({ sourceId });

    const intro = await app.audio.listForLesson(lessons['Introdução']);
    expect(intro.lessonAudios).toMatchObject([{ mediaFileId: audio.mediaFileId, playCount: 1 }]);
    expect(intro.moduleAudios).toHaveLength(1);
  });

  it('transcreve o áudio localmente e entrega as frases com o tempo de cada uma', async () => {
    const [audio] = (await app.audio.listForLesson(lessons['Introdução'])).lessonAudios;
    expect(await app.audio.transcript(audio.mediaFileId)).toEqual({
      mediaFileId: audio.mediaFileId,
      status: 'pending',
      language: null,
      originalLanguage: null,
      languages: [],
      cues: [],
    });

    await app.jobRunner.drain();

    const [analyzed] = (await app.audio.listForLesson(lessons['Introdução'])).lessonAudios;
    expect(analyzed.durationMs).toBe(30_000);
    expect(await app.audio.transcript(audio.mediaFileId)).toEqual({
      mediaFileId: audio.mediaFileId,
      status: 'done',
      // Fake Whisper sem detecção: vale o idioma configurado (português).
      language: 'pt',
      originalLanguage: 'pt',
      languages: [{ code: 'pt', original: true, status: 'done' }],
      cues: [
        { startMs: 0, endMs: 4_000, text: 'Bem-vindo à introdução.' },
        { startMs: 4_000, endMs: 9_000, text: 'Hoje vamos configurar o ambiente.' },
      ],
    });
  });

  it('recusa aula ou áudio inexistente', async () => {
    await expect(app.audio.listForLesson('nao-existe')).rejects.toBeInstanceOf(NotFoundError);
    await expect(app.audio.recordPlay('nao-existe')).rejects.toBeInstanceOf(NotFoundError);
    await expect(app.audio.transcript('')).rejects.toBeInstanceOf(ValidationError);
  });
});
