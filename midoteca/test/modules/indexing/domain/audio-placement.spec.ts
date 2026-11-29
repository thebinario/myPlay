import { describe, expect, it } from 'vitest';
import { placeModuleAudios } from '../../../../src/modules/indexing/domain/audio-placement';
import type { DiscoveredFile } from '../../../../src/modules/indexing/domain/types';

const audio = (relativePath: string): DiscoveredFile => ({
  absolutePath: `/lib/${relativePath}`,
  relativePath,
  fileName: relativePath.split('/').pop()!,
  extension: '.mp3',
  kind: 'audio',
  size: 1,
  modifiedAt: '2024-01-01T00:00:00.000Z',
});

describe('indexing — áudios dos módulos', () => {
  it('coloca o áudio no módulo cuja pasta o contém, inclusive em subpastas', () => {
    const placed = placeModuleAudios(
      [
        audio('Curso/Módulo 1/Aula 1.mp3'),
        audio('Curso/Módulo 1/Áudios/02 - Aula 2.mp3'),
        audio('Curso/Módulo 2/Resumo.mp3'),
      ],
      ['Curso/Módulo 1', 'Curso/Módulo 2'],
    );

    // Ordem natural pelo nome do arquivo: "02 - Aula 2" vem antes de "Aula 1".
    expect(placed).toEqual([
      {
        relativePath: 'Curso/Módulo 1/Áudios/02 - Aula 2.mp3',
        modulePath: 'Curso/Módulo 1',
        title: '02 - Aula 2',
        order: 0,
      },
      {
        relativePath: 'Curso/Módulo 1/Aula 1.mp3',
        modulePath: 'Curso/Módulo 1',
        title: 'Aula 1',
        order: 1,
      },
      {
        relativePath: 'Curso/Módulo 2/Resumo.mp3',
        modulePath: 'Curso/Módulo 2',
        title: 'Resumo',
        order: 0,
      },
    ]);
  });

  it('encontra o áudio em pastas profundas com nomes de material repetidos', () => {
    const relativePath =
      'Curso/01 - Fundação/Módulo 01/Materiais do Modulo 01/Materiais do Módulo 01/Jack Hannaford 1/AUDIO Jack Hannaford 01 Jake.mp3';
    const placed = placeModuleAudios([audio(relativePath)], ['Curso/01 - Fundação/Módulo 01']);

    expect(placed).toEqual([
      {
        relativePath,
        modulePath: 'Curso/01 - Fundação/Módulo 01',
        title: 'AUDIO Jack Hannaford 01 Jake',
        order: 0,
      },
    ]);
  });

  it('escolhe o módulo mais profundo e não confunde pastas com prefixo parecido', () => {
    const placed = placeModuleAudios(
      [audio('Curso/Módulo 10/a.mp3'), audio('Curso/Módulo 1/Parte B/b.mp3')],
      ['Curso', 'Curso/Módulo 1', 'Curso/Módulo 1/Parte B'],
    );

    expect(placed.map((entry) => [entry.title, entry.modulePath])).toEqual([
      ['a', 'Curso'],
      ['b', 'Curso/Módulo 1/Parte B'],
    ]);
  });

  it('áudio fora de qualquer módulo fica de fora', () => {
    expect(placeModuleAudios([audio('Solto/x.mp3')], ['Curso/Módulo 1'])).toEqual([]);
  });

  it('o módulo implícito na raiz da biblioteca recebe os áudios da raiz', () => {
    expect(placeModuleAudios([audio('x.mp3')], [''])).toMatchObject([
      { modulePath: '', title: 'x' },
    ]);
  });

  it('ordena os áudios do módulo pelo nome, com números em ordem natural', () => {
    const placed = placeModuleAudios(
      [audio('C/M/10 - Fim.mp3'), audio('C/M/2 - Meio.mp3'), audio('C/M/1 - Início.mp3')],
      ['C/M'],
    );

    expect(placed.map((entry) => [entry.title, entry.order])).toEqual([
      ['1 - Início', 0],
      ['2 - Meio', 1],
      ['10 - Fim', 2],
    ]);
  });
});
