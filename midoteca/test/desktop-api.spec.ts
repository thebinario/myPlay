import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import { createMidoteca, type Midoteca } from '../src/index';
import { createDesktopApi, type DesktopApi, type DesktopResponse } from '../src/index';
import { createTempDatabase, type TempDatabase } from './helpers/temp-db';
import { createTempLibrary, type TempLibrary } from './helpers/temp-library';

const FIXED_MTIME = new Date('2024-01-01T00:00:00.000Z');

/** Unwraps a successful response or throws with the serialized error. */
function unwrap<T>(response: DesktopResponse): T {
  if (!response.ok) throw new Error(`RPC failed: ${response.error.kind} ${response.error.message}`);
  return response.data as T;
}

describe('desktop API — assistant streaming', () => {
  it('answers asynchronously, streaming tokens and the final answer as events', async () => {
    const temp = createTempDatabase();
    const library = createTempLibrary();
    const app = createMidoteca({
      databaseFile: temp.file,
      mediaTools: { prober: { probe: async () => ({ durationMs: null }) } },
      aiTools: {
        llm: {
          modelId: 'fake',
          generate: async (_prompt, { onToken }) => {
            onToken?.('Veja ');
            onToken?.('[1].');
            return 'Veja [1].';
          },
        },
      },
    });
    const api = createDesktopApi(app);
    try {
      library.write('Curso A/Modulo 1/01 - Intro.mp4', 'video', FIXED_MTIME);
      library.write(
        'Curso A/Modulo 1/01 - Intro.srt',
        ['1', '00:00:05,000 --> 00:00:07,000', 'Instalando o Kubernetes localmente', ''].join('\n'),
        FIXED_MTIME,
      );
      const source = unwrap<{ id: string }>(
        await api.handle({ method: 'sources.add', params: { rootPath: library.root } }),
      );
      unwrap(await api.handle({ method: 'indexing.scan', params: { sourceId: source.id } }));
      await app.jobRunner.drain();

      const events: Array<{ name: string; payload: Record<string, unknown> }> = [];
      app.events.on('assistant:token', (payload) => events.push({ name: 'token', payload }));
      const done = new Promise<Record<string, unknown>>((resolve) =>
        app.events.on('assistant:done', (payload) => resolve(payload)),
      );

      const { requestId } = unwrap<{ requestId: string }>(
        await api.handle({
          method: 'assistant.ask',
          params: { question: 'Como instalar o Kubernetes?' },
        }),
      );
      const final = await done;

      expect(final.requestId).toBe(requestId);
      expect(events.map((event) => event.payload.token)).toEqual(['Veja ', '[1].']);
      const answer = final.answer as { text: string; citations: Array<{ startMs: number }> };
      expect(answer.text).toBe('Veja [1].');
      expect(answer.citations[0].startMs).toBe(5_000);
    } finally {
      await app.jobRunner.stop();
      app.close();
      temp.cleanup();
      library.cleanup();
    }
  });
});

describe('desktop API (RPC surface)', () => {
  let temp: TempDatabase;
  let app: Midoteca;
  let api: DesktopApi;
  let library: TempLibrary;

  beforeEach(() => {
    temp = createTempDatabase();
    app = createMidoteca({ databaseFile: temp.file });
    api = createDesktopApi(app);
    library = createTempLibrary();
  });

  afterEach(() => {
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  async function scanFixture(): Promise<string> {
    library.write('Curso A/Modulo 1/01 - Intro.mp4', 'intro', FIXED_MTIME);
    library.write('Curso A/Modulo 1/02 - Setup.mp4', 'setup', FIXED_MTIME);
    library.write('Curso A/Modulo 1/Apostila.pdf', 'pdf-1', FIXED_MTIME);
    const source = unwrap<{ id: string }>(
      await api.handle({ method: 'sources.add', params: { rootPath: library.root } }),
    );
    unwrap(await api.handle({ method: 'indexing.scan', params: { sourceId: source.id } }));
    return source.id;
  }

  it('reports system info without leaking Node objects', async () => {
    const info = unwrap<{ databaseFile: string; schemaVersion: number }>(
      await api.handle({ method: 'system.info' }),
    );
    expect(info.databaseFile).toBe(temp.file);
    expect(info.schemaVersion).toBeGreaterThan(0);
  });

  it('adds a source, scans it and exposes the catalog via queries', async () => {
    const sourceId = await scanFixture();

    const courses = unwrap<{ items: Array<{ id: string; title: string }>; total: number }>(
      await api.handle({ method: 'catalog.listCourses', params: { sourceId } }),
    );
    expect(courses.total).toBe(1);
    expect(courses.items[0].title).toBe('Curso A');

    const tree = unwrap<{ modules: Array<{ lessons: unknown[] }> }>(
      await api.handle({
        method: 'catalog.getCourseTree',
        params: { courseId: courses.items[0].id },
      }),
    );
    expect(tree.modules).toHaveLength(1);
    expect(tree.modules[0].lessons).toHaveLength(2);

    const documents = unwrap<{ total: number }>(
      await api.handle({ method: 'catalog.listDocuments', params: { sourceId } }),
    );
    expect(documents.total).toBe(1);

    const search = unwrap<Array<{ kind: string; title: string; filePath: string | null }>>(
      await api.handle({ method: 'catalog.search', params: { text: 'intro', filter: 'lesson' } }),
    );
    expect(search).toHaveLength(1);
    expect(search[0].kind).toBe('lesson');
    expect(search[0].filePath).toContain('01 - Intro.mp4');
  });

  it('persists playback and reading progress across calls', async () => {
    const sourceId = await scanFixture();
    const courses = unwrap<{ items: Array<{ id: string }> }>(
      await api.handle({ method: 'catalog.listCourses', params: { sourceId } }),
    );
    const tree = unwrap<{ modules: Array<{ lessons: Array<{ id: string }> }> }>(
      await api.handle({
        method: 'catalog.getCourseTree',
        params: { courseId: courses.items[0].id },
      }),
    );
    const lessonId = tree.modules[0].lessons[0].id;

    unwrap(
      await api.handle({
        method: 'progress.savePlayback',
        params: { lessonId, positionMs: 42_000, durationMs: 60_000 },
      }),
    );
    const playback = unwrap<{ positionMs: number }>(
      await api.handle({ method: 'progress.getPlayback', params: { lessonId } }),
    );
    expect(playback.positionMs).toBe(42_000);

    const documents = unwrap<{ items: Array<{ id: string }> }>(
      await api.handle({ method: 'catalog.listDocuments', params: { sourceId } }),
    );
    const documentId = documents.items[0].id;
    unwrap(
      await api.handle({
        method: 'progress.saveReading',
        params: { documentId, page: 7, scrollRatio: 0.4, zoom: 1.25 },
      }),
    );
    const reading = unwrap<{ page: number; zoom: number }>(
      await api.handle({ method: 'progress.getReading', params: { documentId } }),
    );
    expect(reading.page).toBe(7);
    expect(reading.zoom).toBe(1.25);
  });

  async function firstLessonId(): Promise<string> {
    const sourceId = await scanFixture();
    const courses = unwrap<{ items: Array<{ id: string }> }>(
      await api.handle({ method: 'catalog.listCourses', params: { sourceId } }),
    );
    const tree = unwrap<{ modules: Array<{ lessons: Array<{ id: string }> }> }>(
      await api.handle({
        method: 'catalog.getCourseTree',
        params: { courseId: courses.items[0].id },
      }),
    );
    return tree.modules[0].lessons[0].id;
  }

  it('ignores a completion sent by the renderer through savePlayback', async () => {
    const lessonId = await firstLessonId();
    const saved = unwrap<{ completedAt: string | null }>(
      await api.handle({
        method: 'progress.savePlayback',
        params: {
          lessonId,
          positionMs: 60_000,
          durationMs: 60_000,
          completedAt: '2026-10-15T12:00:00.000Z',
        },
      }),
    );
    expect(saved.completedAt).toBeNull();
  });

  it('decides completion in the backend from recorded segments', async () => {
    const lessonId = await firstLessonId();
    let last: { completedAt: string | null; watchedRatio: number | null } | null = null;
    for (let from = 0; from < 54_000; from += 9_000) {
      last = unwrap(
        await api.handle({
          method: 'progress.recordSegment',
          params: { lessonId, fromMs: from, toMs: from + 9_000, durationMs: 60_000 },
        }),
      );
    }
    expect(last?.watchedRatio).toBeCloseTo(0.9);
    expect(last?.completedAt).not.toBeNull();

    const cleared = unwrap<{ completedAt: string | null }>(
      await api.handle({
        method: 'progress.setLessonCompletion',
        params: { lessonId, completed: false },
      }),
    );
    expect(cleared.completedAt).toBeNull();
  });

  it('exposes the watched ratio per lesson in the course tree', async () => {
    const lessonId = await firstLessonId();
    unwrap(
      await api.handle({
        method: 'progress.recordSegment',
        params: { lessonId, fromMs: 0, toMs: 15_000, durationMs: 60_000 },
      }),
    );
    const courses = unwrap<{ items: Array<{ id: string }> }>(
      await api.handle({ method: 'catalog.listCourses', params: {} }),
    );
    const tree = unwrap<{
      modules: Array<{ lessons: Array<{ id: string; watchedRatio: number | null }> }>;
    }>(
      await api.handle({
        method: 'catalog.getCourseTree',
        params: { courseId: courses.items[0].id },
      }),
    );
    const lesson = tree.modules[0].lessons.find((item) => item.id === lessonId);
    expect(lesson?.watchedRatio).toBe(0.25);
  });

  it('exposes duplicate groups, analysis status and reuse of a watched duplicate', async () => {
    library.write('Curso A/Modulo 1/01 - Intro.mp4', 'same-bytes', FIXED_MTIME);
    library.write('Curso B/Modulo 1/01 - Intro.mp4', 'same-bytes', FIXED_MTIME);
    const source = unwrap<{ id: string }>(
      await api.handle({ method: 'sources.add', params: { rootPath: library.root } }),
    );
    unwrap(await api.handle({ method: 'indexing.scan', params: { sourceId: source.id } }));
    await app.jobRunner.drain();

    const status = unwrap<{ pending: number; analyzed: number }>(
      await api.handle({ method: 'media.analysisStatus', params: {} }),
    );
    expect(status.pending).toBe(0);
    const groups = unwrap<
      Array<{ kind: string; members: Array<{ lessons: Array<{ lessonId: string }> }> }>
    >(await api.handle({ method: 'media.listDuplicateGroups', params: {} }));
    expect(groups).toHaveLength(1);
    const [first, second] = groups[0].members.map((member) => member.lessons[0].lessonId);

    unwrap(
      await api.handle({
        method: 'progress.setLessonCompletion',
        params: { lessonId: first, completed: true },
      }),
    );
    const reused = unwrap<{ completionSource: string }>(
      await api.handle({
        method: 'progress.markDuplicateAsWatched',
        params: { lessonId: second, fromLessonId: first },
      }),
    );
    expect(reused.completionSource).toBe('duplicate');
  });

  it('lets the renderer signal active playback to back off background work', async () => {
    unwrap(await api.handle({ method: 'system.setPlaybackActive', params: { active: true } }));
    expect(app.governor.getSignals().playbackActive).toBe(true);
    unwrap(await api.handle({ method: 'system.setPlaybackActive', params: { active: false } }));
    expect(app.governor.getSignals().playbackActive).toBe(false);
  });

  it('searches subtitle text through the RPC surface', async () => {
    library.write('Curso A/Modulo 1/01 - Intro.mp4', 'video', FIXED_MTIME);
    library.write(
      'Curso A/Modulo 1/01 - Intro.srt',
      ['1', '00:00:10,000 --> 00:00:12,000', 'Configuração do Kubernetes', ''].join('\n'),
      FIXED_MTIME,
    );
    const source = unwrap<{ id: string }>(
      await api.handle({ method: 'sources.add', params: { rootPath: library.root } }),
    );
    unwrap(await api.handle({ method: 'indexing.scan', params: { sourceId: source.id } }));
    await app.jobRunner.drain();

    const hits = unwrap<Array<{ sourceKind: string; startMs: number; lessonId: string }>>(
      await api.handle({ method: 'search.content', params: { text: 'configuracao kube' } }),
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ sourceKind: 'subtitle', startMs: 10_000 });
    const status = unwrap<{ indexed: number }>(
      await api.handle({ method: 'search.contentStatus', params: {} }),
    );
    expect(status.indexed).toBe(1);
  });

  it('serves parsed subtitles per lesson and local AI status/controls', async () => {
    library.write('Curso A/Modulo 1/01 - Intro.mp4', 'video', FIXED_MTIME);
    library.write(
      'Curso A/Modulo 1/01 - Intro.pt-BR.srt',
      ['1', '00:00:01,000 --> 00:00:02,000', 'Olá', ''].join('\n'),
      FIXED_MTIME,
    );
    const lessonId = await firstLessonId();

    const tracks = unwrap<Array<{ language: string; generated: boolean; cues: unknown[] }>>(
      await api.handle({ method: 'subtitles.forLesson', params: { lessonId } }),
    );
    expect(tracks).toEqual([
      expect.objectContaining({
        language: 'pt',
        generated: false,
        cues: [{ startMs: 1_000, endMs: 2_000, text: 'Olá' }],
      }),
    ]);

    const status = unwrap<{ enabled: boolean; models: Array<{ id: string }> }>(
      await api.handle({ method: 'ai.status', params: {} }),
    );
    expect(status.enabled).toBe(true);
    expect(status.models.map((model) => model.id)).toContain('onnx-community/whisper-base');

    const disabled = unwrap<{ enabled: boolean }>(
      await api.handle({ method: 'ai.setEnabled', params: { enabled: false } }),
    );
    expect(disabled.enabled).toBe(false);
  });

  it('persists PDF page count discovered by the renderer', async () => {
    const sourceId = await scanFixture();
    const listed = unwrap<{ items: Array<{ id: string; pageCount: number | null }> }>(
      await api.handle({ method: 'catalog.listDocuments', params: { sourceId } }),
    );
    const documentId = listed.items[0].id;

    unwrap(
      await api.handle({
        method: 'documents.updatePageCount',
        params: { documentId, pageCount: 13 },
      }),
    );

    const updated = unwrap<{ items: Array<{ pageCount: number | null }> }>(
      await api.handle({ method: 'catalog.listDocuments', params: { sourceId } }),
    );
    expect(updated.items[0].pageCount).toBe(13);
  });

  it('stores settings as JSON values', async () => {
    unwrap(
      await api.handle({
        method: 'settings.set',
        params: { key: 'playback.speed', value: '1.5' },
      }),
    );
    const setting = unwrap<{ value: string }>(
      await api.handle({ method: 'settings.get', params: { key: 'playback.speed' } }),
    );
    expect(setting.value).toBe('1.5');

    const all = unwrap<unknown[]>(await api.handle({ method: 'settings.list' }));
    expect(all).toHaveLength(1);
  });

  it('marks a source offline when the drive disappears, keeping its catalog', async () => {
    const sourceId = await scanFixture();
    rmSync(library.root, { recursive: true, force: true });

    const checked = unwrap<{ status: string }>(
      await api.handle({ method: 'sources.check', params: { sourceId } }),
    );
    expect(checked.status).toBe('offline');

    const courses = unwrap<{ total: number }>(
      await api.handle({ method: 'catalog.listCourses', params: { sourceId } }),
    );
    expect(courses.total).toBe(1);
  });

  it('removes only the catalog entry, never the physical files', async () => {
    const sourceId = await scanFixture();
    const filesStillThere = existsSync(library.root);
    expect(filesStillThere).toBe(true);

    unwrap(await api.handle({ method: 'sources.remove', params: { sourceId } }));

    const sources = unwrap<unknown[]>(await api.handle({ method: 'sources.list' }));
    expect(sources).toHaveLength(0);
    expect(existsSync(library.root)).toBe(true);
  });

  it('returns serialized errors instead of throwing', async () => {
    const missing = await api.handle({
      method: 'sources.add',
      params: { rootPath: '/definitely/does/not/exist' },
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.kind).toBe('not_found');

    const unknown = await api.handle({ method: 'nope' as never });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.error.kind).toBe('validation');
  });
});

describe('desktop API — atividade em segundo plano', () => {
  it('expõe o retrato da atividade e encaminha activity:changed ao renderer', async () => {
    const temp = createTempDatabase();
    const app = createMidoteca({ databaseFile: temp.file });
    const api = createDesktopApi(app);
    try {
      const snapshot = unwrap<{ items: unknown[]; running: number; queued: number }>(
        await api.handle({ method: 'activity.list' }),
      );
      expect(snapshot).toEqual({ items: [], running: 0, queued: 0, recent: [] });
      const { DESKTOP_EVENTS, DESKTOP_METHODS } = await import('../src/index');
      expect(DESKTOP_METHODS).toContain('activity.list');
      expect(DESKTOP_EVENTS).toContain('activity:changed');
    } finally {
      app.close();
      temp.cleanup();
    }
  });
});

describe('desktop API — cronograma de estudos', () => {
  it('cria trilha, salva o cronograma, cronometra e devolve o dia e a semana', async () => {
    const temp = createTempDatabase();
    let now = new Date(2026, 10, 25, 19, 0);
    const app = createMidoteca({ databaseFile: temp.file, clock: () => now });
    const api = createDesktopApi(app);
    try {
      const { DESKTOP_METHODS } = await import('../src/index');
      expect(DESKTOP_METHODS).toEqual(
        expect.arrayContaining([
          'study.tracks.list',
          'study.courses',
          'study.tracks.save',
          'study.tracks.archive',
          'study.schedule.get',
          'study.schedule.save',
          'study.timer.start',
          'study.timer.stop',
          'study.sessions.log',
          'study.sessions.delete',
          'study.day',
          'study.week',
        ]),
      );

      const track = unwrap<{ id: string }>(
        await api.handle({
          method: 'study.tracks.save',
          params: { title: 'Hack The Box', kind: 'external', platform: 'Hack The Box' },
        }),
      );
      unwrap(
        await api.handle({
          method: 'study.schedule.save',
          params: {
            blocks: [{ trackId: track.id, weekday: 3, startMinute: 19 * 60, durationMinutes: 60 }],
          },
        }),
      );
      unwrap(await api.handle({ method: 'study.timer.start', params: { trackId: track.id } }));
      now = new Date(2026, 10, 25, 19, 40);
      const day = unwrap<{ focus: { kind: string }; timer: { elapsedMs: number } }>(
        await api.handle({ method: 'study.day', params: {} }),
      );
      expect(day.focus.kind).toBe('now');
      expect(day.timer.elapsedMs).toBe(40 * 60_000);

      const session = unwrap<{ id: string; durationMs: number }>(
        await api.handle({ method: 'study.timer.stop', params: {} }),
      );
      expect(session.durationMs).toBe(40 * 60_000);
      unwrap(
        await api.handle({ method: 'study.sessions.delete', params: { sessionId: session.id } }),
      );
      const week = unwrap<{ totalLoggedMinutes: number }>(
        await api.handle({ method: 'study.week', params: {} }),
      );
      expect(week.totalLoggedMinutes).toBe(0);

      const invalid = await api.handle({
        method: 'study.sessions.log',
        params: { trackId: track.id, date: '2026-12-01', minutes: 30 },
      });
      expect(invalid).toMatchObject({ ok: false, error: { kind: 'validation' } });
    } finally {
      app.close();
      temp.cleanup();
    }
  });
});

describe('desktop API — caderno do curso', () => {
  it('expõe a metodologia e as notas do curso', async () => {
    const temp = createTempDatabase();
    const library = createTempLibrary();
    const app = createMidoteca({ databaseFile: temp.file });
    const api = createDesktopApi(app);
    try {
      library.write('Curso/Módulo 1/Aula 1.mp4', 'a1');
      const source = await app.sources.addSource({ rootPath: library.root });
      await app.indexer.runScan({ sourceId: source.id });
      const [course] = await app.courses.listBySource(source.id);

      const added = await api.handle({
        method: 'notebook.methodology.add',
        params: { courseId: course.id, text: 'Recon' },
      });
      expect(added).toMatchObject({ ok: true, data: { text: 'Recon', done: false } });
      const itemId = (added as { data: { id: string } }).data.id;
      await api.handle({ method: 'notebook.methodology.update', params: { itemId, done: true } });
      expect(
        await api.handle({ method: 'notebook.methodology.list', params: { courseId: course.id } }),
      ).toMatchObject({ ok: true, data: [{ id: itemId, done: true }] });

      await api.handle({
        method: 'notebook.notes.save',
        params: { courseId: course.id, markdown: '# Notas' },
      });
      expect(
        await api.handle({ method: 'notebook.notes.get', params: { courseId: course.id } }),
      ).toMatchObject({ ok: true, data: { markdown: '# Notas', fileName: 'notas.md' } });

      expect(
        await api.handle({ method: 'notebook.methodology.remove', params: { itemId: 'nope' } }),
      ).toMatchObject({ ok: false, error: { kind: 'not_found' } });
    } finally {
      app.close();
      temp.cleanup();
      library.cleanup();
    }
  });
});

describe('desktop API — anotações da aula e do PDF', () => {
  it('expõe notas por aula, histórico, captura e anotações do PDF', async () => {
    const temp = createTempDatabase();
    const library = createTempLibrary();
    const app = createMidoteca({ databaseFile: temp.file });
    const api = createDesktopApi(app);
    try {
      library.write('Curso/Módulo 1/Aula 1.mp4', 'a1');
      library.write('Curso/Módulo 1/Aula 2.mp4', 'a2');
      library.write('Curso/Módulo 1/Lista.pdf', '%PDF-1.4');
      const source = await app.sources.addSource({ rootPath: library.root });
      await app.indexer.runScan({ sourceId: source.id });
      const [course] = await app.courses.listBySource(source.id);
      const [module] = await app.courses.listModules(course.id);
      const [first, second] = await app.courses.listLessons(module.id);

      unwrap(
        await api.handle({
          method: 'notebook.lessonNotes.save',
          params: { lessonId: first.id, markdown: 'nota da aula 1' },
        }),
      );
      expect(
        await api.handle({
          method: 'notebook.lessonNotes.history',
          params: { courseId: course.id, excludeLessonId: second.id },
        }),
      ).toMatchObject({ ok: true, data: [{ lessonId: first.id, markdown: 'nota da aula 1' }] });

      const capture = await api.handle({
        method: 'notebook.captures.save',
        params: {
          lessonId: second.id,
          positionSeconds: 65,
          pngBase64:
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        },
      });
      expect(capture).toMatchObject({
        ok: true,
        data: { relativePath: 'capturas/Aula 2 - 01m05s.png' },
      });

      const [document] = await app.documents.list();
      const saved = unwrap<{ id: string }>(
        await api.handle({
          method: 'documents.annotations.save',
          params: {
            documentId: document.id,
            page: 1,
            kind: 'text',
            color: '#2563eb',
            data: { x: 0.1, y: 0.1, text: 'x = 2' },
          },
        }),
      );
      expect(
        await api.handle({
          method: 'documents.annotations.list',
          params: { documentId: document.id, page: 1 },
        }),
      ).toMatchObject({ ok: true, data: [{ id: saved.id, color: '#2563EB' }] });
      expect(
        await api.handle({
          method: 'documents.annotations.remove',
          params: { annotationId: saved.id },
        }),
      ).toMatchObject({ ok: true });
    } finally {
      app.close();
      temp.cleanup();
      library.cleanup();
    }
  });
});

describe('desktop API — áudios da aula', () => {
  it('lista os áudios da aula, registra cada reprodução e entrega a transcrição', async () => {
    const temp = createTempDatabase();
    const library = createTempLibrary();
    library.write('Curso/Módulo 1/01 - Introdução.mp4', 'v1');
    library.write('Curso/Módulo 1/Introdução.mp3', 'a1');
    const app = createMidoteca({ databaseFile: temp.file });
    const api = createDesktopApi(app);
    try {
      const { DESKTOP_METHODS } = await import('../src/index');
      expect(DESKTOP_METHODS).toEqual(
        expect.arrayContaining(['audio.lesson.list', 'audio.plays.record', 'audio.transcript.get']),
      );
      const source = await app.sources.addSource({ rootPath: library.root });
      await app.indexer.runScan({ sourceId: source.id });
      const [course] = await app.courses.listBySource(source.id);
      const [module] = await app.courses.listModules(course.id);
      const [lesson] = await app.courses.listLessons(module.id);

      const listed = unwrap<{ lessonAudios: { mediaFileId: string; title: string }[] }>(
        await api.handle({ method: 'audio.lesson.list', params: { lessonId: lesson.id } }),
      );
      expect(listed.lessonAudios).toMatchObject([{ title: 'Introdução' }]);
      const [audio] = listed.lessonAudios;

      expect(
        await api.handle({
          method: 'audio.plays.record',
          params: { mediaFileId: audio.mediaFileId },
        }),
      ).toEqual({ ok: true, data: { mediaFileId: audio.mediaFileId, playCount: 1 } });
      expect(
        await api.handle({
          method: 'audio.transcript.get',
          params: { mediaFileId: audio.mediaFileId },
        }),
      ).toEqual({
        ok: true,
        data: {
          mediaFileId: audio.mediaFileId,
          status: 'pending',
          language: null,
          originalLanguage: null,
          languages: [],
          cues: [],
        },
      });
      expect(
        await api.handle({ method: 'audio.plays.record', params: { mediaFileId: 'nao-existe' } }),
      ).toMatchObject({ ok: false, error: { kind: 'not_found' } });
    } finally {
      app.close();
      temp.cleanup();
      library.cleanup();
    }
  });
});
