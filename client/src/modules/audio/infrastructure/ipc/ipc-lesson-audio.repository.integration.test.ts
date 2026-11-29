import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDesktopApi, createMidoteca, type Midoteca } from '@midoteca/core';
import type { MidotecaBridge } from '@/core/contracts/desktop-bridge';
import { IpcLessonAudioRepository } from '@/modules/audio/infrastructure/ipc/ipc-lesson-audio.repository';

/** Núcleo real; só o transporte do Electron é substituído. */
function createInProcessBridge(app: Midoteca): MidotecaBridge {
  const api = createDesktopApi(app);
  return {
    invoke: (async (method, params) => {
      const response = await api.handle({ method, params });
      if (!response.ok) throw new Error(response.error.message);
      return response.data;
    }) as MidotecaBridge['invoke'],
    onEvent: () => () => {},
    pickDirectory: async () => null,
  };
}

describe('IpcLessonAudioRepository (integração com o núcleo)', () => {
  let dir: string;
  let audioPath: string;
  let app: Midoteca;
  let lessonId: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'midoteca-audio-'));
    const module = join(dir, 'biblioteca', 'Curso', 'Módulo 1');
    mkdirSync(module, { recursive: true });
    writeFileSync(join(module, '01 - Introdução.mp4'), 'v1');
    audioPath = join(module, 'Introdução.mp3');
    writeFileSync(audioPath, 'a1');
    writeFileSync(join(module, 'Glossário.mp3'), 'a2');
    app = createMidoteca({ databaseFile: join(dir, 'db.sqlite') });
    const source = await app.sources.addSource({ rootPath: join(dir, 'biblioteca') });
    await app.indexer.runScan({ sourceId: source.id });
    const [course] = await app.courses.listBySource(source.id);
    const [module1] = await app.courses.listModules(course.id);
    lessonId = (await app.courses.listLessons(module1.id))[0].id;
  });

  afterEach(() => {
    app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('lista os áudios da aula com a URL de mídia, conta as reproduções e lê a transcrição', async () => {
    const repository = new IpcLessonAudioRepository(createInProcessBridge(app));
    const before = readFileSync(audioPath);

    const audios = await repository.listForLesson(lessonId);
    expect(audios.lessonAudios).toMatchObject([{ title: 'Introdução', playCount: 0 }]);
    expect(audios.lessonAudios[0].url).toMatch(/^midoteca-media:\/\/media\/.+Introdu/);
    expect(decodeURIComponent(audios.lessonAudios[0].url)).toContain('Módulo 1/Introdução.mp3');
    expect(audios.moduleAudios.map((audio) => audio.title)).toEqual(['Glossário']);

    const id = audios.lessonAudios[0].id;
    expect(await repository.recordPlay(id)).toBe(1);
    expect(await repository.recordPlay(id)).toBe(2);
    expect((await repository.listForLesson(lessonId)).lessonAudios[0].playCount).toBe(2);
    expect(await repository.transcript(id)).toEqual({
      status: 'pending',
      language: null,
      languages: [],
      cues: [],
    });
    expect(readFileSync(audioPath)).toEqual(before);
  });
});
