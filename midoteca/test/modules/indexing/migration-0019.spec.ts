import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMidoteca } from '../../../src/index';
import {
  MIGRATIONS,
  SqliteDatabase,
  runMigrations,
} from '../../../src/platform/persistence/sqlite';
import { createTempDatabase, type TempDatabase } from '../../helpers/temp-db';

/**
 * Organizações da IA aplicadas antes da 0019 passam a ser reconhecidas como da
 * IA (secundárias), sem perder nada; as das pastas e as do usuário ficam como estão.
 */
describe('migration 0019 - organização da IA', () => {
  let temp: TempDatabase;

  beforeEach(() => {
    temp = createTempDatabase();
  });

  afterEach(() => temp.cleanup());

  it('marca os módulos e aulas da IA e mantém o resto', () => {
    const legacy = new SqliteDatabase({ file: temp.file });
    runMigrations(
      legacy,
      MIGRATIONS.filter((migration) => migration.id <= 18),
    );
    const now = new Date().toISOString();
    legacy.exec(`
      INSERT INTO courses (id, title, created_at, updated_at) VALUES ('c1', 'Curso', '${now}', '${now}');
      -- módulo de pasta (escaneamento) e módulo criado pela IA (sem pasta, ordem manual)
      INSERT INTO course_modules (id, course_id, title, relative_path, sort_source)
        VALUES ('pasta', 'c1', 'Módulo 01', 'Módulo 01', 'detected'),
               ('ia', 'c1', 'Lives', NULL, 'manual');
      INSERT INTO lessons (id, module_id, title, relative_path, sort_source) VALUES
        ('na-pasta', 'pasta', 'A', 'Módulo 01/a.mp4', 'detected'),
        ('reordenada', 'pasta', 'B', 'Módulo 01/b.mp4', 'manual'),
        ('na-ia', 'ia', 'C', 'c.mp4', 'manual');
    `);
    legacy.close();

    createMidoteca({ databaseFile: temp.file }).close();

    const db = new Database(temp.file, { readonly: true });
    expect(db.prepare(`SELECT id, suggested_by_ai FROM course_modules ORDER BY id`).all()).toEqual([
      { id: 'ia', suggested_by_ai: 1 },
      { id: 'pasta', suggested_by_ai: 0 },
    ]);
    expect(db.prepare(`SELECT id, ai_placed_path FROM lessons ORDER BY id`).all()).toEqual([
      { id: 'na-ia', ai_placed_path: 'c.mp4' },
      { id: 'na-pasta', ai_placed_path: null },
      { id: 'reordenada', ai_placed_path: null },
    ]);
    db.close();
  });
});
