import { mkdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca, type Midoteca } from '../../../src/index';
import type { LlmClient } from '../../../src/modules/assistant/domain/ports';
import type { StructuredLlm } from '../../../src/core/structured-llm';
import { createTempDatabase, type TempDatabase } from '../../helpers/temp-db';
import { createTempLibrary, type TempLibrary } from '../../helpers/temp-library';

const MTIME = new Date('2024-01-01T00:00:00.000Z');

const FLAT = [
  '001 - Clube - Live 01-09-2023.mp4',
  '002 - Clube - Aula 01 - Boas-vindas.mp4',
  '003 - Clube - Aula 02 - Instalação.mp4',
  '004 - Clube - Aula 03 - Valuation.mp4',
];
/** A mesma biblioteca depois de organizada em pastas (ex.: conforme a ementa). */
const FOLDERS: Record<string, string> = {
  [FLAT[0]]: 'Módulo 00 - Ao vivo/01 - Live 01-09-2023.mp4',
  [FLAT[1]]: 'Módulo 01 - Fundamentos/01 - Boas-vindas.mp4',
  [FLAT[2]]: 'Módulo 01 - Fundamentos/02 - Instalação.mp4',
  [FLAT[3]]: 'Módulo 02 - Valuation/03 - Valuation.mp4',
};

const llm: LlmClient & StructuredLlm = {
  modelId: 'fake-qwen',
  generate: async () => '',
  generateJson: async () => ({
    modules: [
      { title: 'Lives (IA)', start: 1 },
      { title: 'Introdução (IA)', start: 2 },
    ],
  }),
};

/**
 * A organização das pastas (feita pelo escaneamento) é a primária; a da IA é
 * secundária: vale enquanto os arquivos não forem reorganizados e é reescrita
 * pelas pastas quando forem. A aula mantém o id, o progresso e a nota.
 */
describe('indexing — pastas acima da organização da IA (SQLite + arquivos reais)', () => {
  let temp: TempDatabase;
  let library: TempLibrary;
  let app: Midoteca;
  let sourceId: string;
  let courseId: string;

  beforeEach(async () => {
    temp = createTempDatabase();
    library = createTempLibrary();
    // Tamanhos diferentes, como vídeos reais: é assim que o escaneamento
    // reconhece o arquivo movido.
    FLAT.forEach((path, index) => library.write(path, `video-${'x'.repeat(index + 1)}`, MTIME));
    app = createMidoteca({ databaseFile: temp.file, aiTools: { llm } });
    sourceId = (await app.sources.addSource({ rootPath: library.root })).id;
    await app.indexer.runScan({ sourceId });
    await app.jobRunner.drain();
    courseId = (await app.courses.listBySource(sourceId))[0].id;
    await app.organizationSuggestions.request(courseId);
    await app.jobRunner.drain();
    await app.organizationSuggestions.apply(courseId);
  });

  afterEach(async () => {
    await app.jobRunner.stop();
    app.close();
    temp.cleanup();
    library.cleanup();
  });

  async function layout() {
    const tree = (await app.courses.getTree(courseId))!;
    return tree.modules.map((module) => ({
      title: module.title,
      lessons: module.lessons.map((lesson) => lesson.relativePath),
    }));
  }

  async function lessonIdByPath(): Promise<Map<string, string>> {
    const tree = (await app.courses.getTree(courseId))!;
    return new Map(
      tree.modules.flatMap((module) => module.lessons.map((l) => [l.relativePath!, l.id])),
    );
  }

  function reorganizeFiles() {
    for (const [from, to] of Object.entries(FOLDERS)) {
      mkdirSync(dirname(join(library.root, to)), { recursive: true });
      renameSync(join(library.root, from), join(library.root, to));
    }
  }

  it('sem mexer nos arquivos, a organização da IA continua valendo', async () => {
    await app.indexer.runScan({ sourceId });

    expect((await layout()).map((module) => module.title)).toEqual([
      'Lives (IA)',
      'Introdução (IA)',
    ]);
  });

  it('reorganizar as pastas reescreve a da IA, mantendo id, progresso e nota da aula', async () => {
    const before = await lessonIdByPath();
    const boasVindas = before.get(FLAT[1])!;
    await app.progress.savePlayback({ lessonId: boasVindas, positionMs: 42_000 });
    await app.notebook.saveLessonNote({ lessonId: boasVindas, markdown: 'nota da aula' });

    reorganizeFiles();
    await app.indexer.runScan({ sourceId });

    expect(await layout()).toEqual([
      { title: 'Módulo 00 - Ao vivo', lessons: [FOLDERS[FLAT[0]]] },
      { title: 'Módulo 01 - Fundamentos', lessons: [FOLDERS[FLAT[1]], FOLDERS[FLAT[2]]] },
      { title: 'Módulo 02 - Valuation', lessons: [FOLDERS[FLAT[3]]] },
    ]);
    const after = await lessonIdByPath();
    for (const [flat, folder] of Object.entries(FOLDERS)) {
      expect(after.get(folder)).toBe(before.get(flat));
    }
    expect((await app.progress.getPlayback(boasVindas))?.positionMs).toBe(42_000);
    expect((await app.notebook.getLessonNote(boasVindas)).markdown).toBe('nota da aula');
  });

  it('o rearranjo dura: um novo reescaneamento não traz a IA de volta', async () => {
    reorganizeFiles();
    await app.indexer.runScan({ sourceId });
    const organized = await layout();

    await app.indexer.runScan({ sourceId });

    expect(await layout()).toEqual(organized);
  });

  it('aulas já duplicadas por um escaneamento antigo são unificadas na aula original', async () => {
    const before = await lessonIdByPath();
    const original = before.get(FLAT[1])!;
    await app.progress.savePlayback({ lessonId: original, positionMs: 42_000 });
    reorganizeFiles();
    // Estado deixado pela versão anterior: aulas novas nas pastas novas,
    // apontando para os mesmos arquivos, sem progresso; as antigas na IA.
    const db = new Database(temp.file);
    const duplicates = seedLegacyDuplicates(db, courseId);
    db.close();
    await app.notebook.saveLessonNote({
      lessonId: duplicates.get(original)!,
      markdown: 'escrita na aula duplicada',
    });

    await app.indexer.runScan({ sourceId });

    const after = await lessonIdByPath();
    expect([...after.keys()].sort()).toEqual(Object.values(FOLDERS).sort());
    expect(after.get(FOLDERS[FLAT[1]])).toBe(original);
    expect((await app.progress.getPlayback(original))?.positionMs).toBe(42_000);
    expect((await app.notebook.getLessonNote(original)).markdown).toBe('escrita na aula duplicada');
    expect((await layout()).map((module) => module.title)).toEqual([
      'Módulo 00 - Ao vivo',
      'Módulo 01 - Fundamentos',
      'Módulo 02 - Valuation',
    ]);
  });

  it('uma aula que o usuário moveu no app continua onde ele colocou', async () => {
    const tree = (await app.courses.getTree(courseId))!;
    const [lives, intro] = tree.modules;
    const moved = intro.lessons[0].id;
    await app.courses.saveOrganization({
      courseId,
      modules: [
        { id: lives.id, lessonIds: [...lives.lessons.map((l) => l.id), moved] },
        { id: intro.id, lessonIds: intro.lessons.slice(1).map((l) => l.id) },
      ],
    });

    reorganizeFiles();
    await app.indexer.runScan({ sourceId });

    const placed = (await app.courses.getTree(courseId))!.modules.find((module) =>
      module.lessons.some((lesson) => lesson.id === moved),
    );
    expect(placed?.title).toBe('Lives (IA)');
  });
});

/** Recria o que um escaneamento antigo fazia: uma aula nova por arquivo movido. */
function seedLegacyDuplicates(db: Database.Database, courseId: string): Map<string, string> {
  const created = new Map<string, string>();
  const rows = db
    .prepare(
      `SELECT l.id AS lessonId, lm.media_file_id AS mediaId, mf.relative_path AS oldPath
         FROM lessons l
         JOIN course_modules m ON m.id = l.module_id
         JOIN lesson_media lm ON lm.lesson_id = l.id AND lm.role = 'primary'
         JOIN media_files mf ON mf.id = lm.media_file_id
        WHERE m.course_id = ?`,
    )
    .all(courseId) as Array<{ lessonId: string; mediaId: string; oldPath: string }>;
  const modules = new Map<string, string>();
  rows.forEach((row, index) => {
    const newPath = FOLDERS[row.oldPath];
    const folder = newPath.split('/').slice(0, -1).join('/');
    let moduleId = modules.get(folder);
    if (!moduleId) {
      moduleId = `dup-module-${modules.size}`;
      db.prepare(
        `INSERT INTO course_modules (id, course_id, title, sort_order, relative_path, detected_title)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(moduleId, courseId, folder, 10 + modules.size, folder, folder);
      modules.set(folder, moduleId);
    }
    const lessonId = `dup-lesson-${index}`;
    db.prepare(
      `INSERT INTO lessons (id, module_id, title, sort_order, relative_path, detected_title)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(lessonId, moduleId, newPath, index, newPath, newPath);
    db.prepare(
      `INSERT INTO lesson_media (lesson_id, media_file_id, role) VALUES (?, ?, 'primary')`,
    ).run(lessonId, row.mediaId);
    created.set(row.lessonId, lessonId);
  });
  return created;
}
