import { describe, expect, it } from 'vitest';
import { placeCourseFiles } from '../../../../src/modules/indexing/domain/course-files';
import type { DiscoveredFile } from '../../../../src/modules/indexing/domain/types';

const other = (relativePath: string): DiscoveredFile => {
  const fileName = relativePath.split('/').pop()!;
  const dot = fileName.lastIndexOf('.');
  return {
    absolutePath: `/lib/${relativePath}`,
    relativePath,
    fileName,
    extension: dot > 0 ? fileName.slice(dot).toLowerCase() : '',
    kind: 'other',
    size: 1,
    modifiedAt: '2024-01-01T00:00:00.000Z',
  };
};

describe('indexing — outros arquivos do curso (sem suporte)', () => {
  it('cada arquivo vai para o módulo mais profundo; fora dos módulos, fica no curso', () => {
    const placed = placeCourseFiles(
      [
        other('Curso/Módulo 1/Materiais/Planilha.xlsx'),
        other('Curso/Módulo 1/Links.txt'),
        other('Curso/Módulo 2/Ninja/Indicadores/Footprint.zip'),
        other('Curso/senha.txt'),
      ],
      ['Curso/Módulo 1', 'Curso/Módulo 2'],
      ['Curso'],
    );

    expect(placed).toEqual([
      {
        relativePath: 'Curso/senha.txt',
        coursePath: 'Curso',
        modulePath: null,
        fileName: 'senha.txt',
        extension: '.txt',
        order: 0,
      },
      {
        relativePath: 'Curso/Módulo 1/Links.txt',
        coursePath: 'Curso',
        modulePath: 'Curso/Módulo 1',
        fileName: 'Links.txt',
        extension: '.txt',
        order: 0,
      },
      {
        relativePath: 'Curso/Módulo 1/Materiais/Planilha.xlsx',
        coursePath: 'Curso',
        modulePath: 'Curso/Módulo 1',
        fileName: 'Planilha.xlsx',
        extension: '.xlsx',
        order: 1,
      },
      {
        relativePath: 'Curso/Módulo 2/Ninja/Indicadores/Footprint.zip',
        coursePath: 'Curso',
        modulePath: 'Curso/Módulo 2',
        fileName: 'Footprint.zip',
        extension: '.zip',
        order: 0,
      },
    ]);
  });

  it('deixa de fora os arquivos do próprio app (notas.md e capturas/ do curso)', () => {
    const placed = placeCourseFiles(
      [
        other('Curso/notas.md'),
        other('Curso/capturas/Aula 1 - 05m12s.png'),
        other('Curso/Módulo 1/notas.md'),
      ],
      ['Curso/Módulo 1'],
      ['Curso'],
    );

    expect(placed.map((file) => file.relativePath)).toEqual(['Curso/Módulo 1/notas.md']);
  });

  it('o curso na raiz da biblioteca também recebe os arquivos soltos da raiz', () => {
    expect(placeCourseFiles([other('Leia-me.txt')], ['Módulo 1'], [''])).toMatchObject([
      { coursePath: '', modulePath: null, fileName: 'Leia-me.txt' },
    ]);
  });

  it('arquivo fora de qualquer curso fica de fora', () => {
    expect(placeCourseFiles([other('Solto/x.txt')], [], ['Curso'])).toEqual([]);
  });
});
