import { describe, expect, it } from 'vitest';
import {
  audioMatchesLesson,
  splitAudiosByLesson,
} from '../../../../src/modules/audio/domain/lesson-audios';

describe('audio — áudios conforme a aula', () => {
  it('reconhece o áudio com o nome da aula, ignorando acentos, caixa e numeração', () => {
    const lesson = 'M02V10 - Instruções do Módulo 02';

    expect(audioMatchesLesson('M02V10 - Instruções do Módulo 02', lesson)).toBe(true);
    expect(audioMatchesLesson('instrucoes do modulo 02', lesson)).toBe(true);
    expect(audioMatchesLesson('Instruções do Módulo 02 (áudio)', lesson)).toBe(true);
    expect(audioMatchesLesson('M02V10', lesson)).toBe(true);
    expect(audioMatchesLesson('10 - Instruções do Módulo 02', lesson)).toBe(true);
  });

  it('reconhece o áudio que traz o nome da aula com o locutor junto', () => {
    const lesson = 'M01V04 - Jack Hannaford 01';

    expect(audioMatchesLesson('AUDIO Jack Hannaford 01 Jake', lesson)).toBe(true);
    expect(audioMatchesLesson('AUDIO Jack Hannaford 01 John', lesson)).toBe(true);
    expect(audioMatchesLesson('AUDIO Jack Hannaford 01 Moira', lesson)).toBe(true);
    expect(audioMatchesLesson('AUDIO Jack Hannaford 01 Natalie', lesson)).toBe(true);
    expect(audioMatchesLesson('AUDIO Jack Hannaford 02 Jake', lesson)).toBe(false);
  });

  it('não casa áudios de outra aula', () => {
    expect(audioMatchesLesson('Instruções do Módulo 03', 'Instruções do Módulo 02')).toBe(false);
    expect(audioMatchesLesson('Aula 1', 'Aula 10')).toBe(false);
    expect(audioMatchesLesson('M02V11 - Exercícios', 'M02V10 - Instruções')).toBe(false);
    expect(audioMatchesLesson('Resumo', 'Introdução')).toBe(false);
  });

  it('separa os áudios da aula dos áudios gerais do módulo', () => {
    const lessons = [
      { id: 'l1', title: '01 - Introdução' },
      { id: 'l2', title: '02 - Configuração' },
    ];
    const audios = [
      { id: 'a1', title: 'Introdução' },
      { id: 'a2', title: '02 - Configuração' },
      { id: 'a3', title: 'Glossário do módulo' },
    ];

    expect(splitAudiosByLesson('l1', lessons, audios)).toEqual({
      lessonAudios: [{ id: 'a1', title: 'Introdução' }],
      moduleAudios: [{ id: 'a3', title: 'Glossário do módulo' }],
    });
    expect(splitAudiosByLesson('l2', lessons, audios).lessonAudios).toEqual([
      { id: 'a2', title: '02 - Configuração' },
    ]);
  });

  it('coloca os áudios de uma pasta profunda do módulo sob a aula certa', () => {
    const lessons = [
      { id: 'l1', title: 'M01V03 - A técnica do estudo de textos com áudio' },
      { id: 'l2', title: 'M01V04 - Jack Hannaford 01' },
    ];
    const audios = [
      { id: 'jake', title: 'AUDIO Jack Hannaford 01 Jake' },
      { id: 'john', title: 'AUDIO Jack Hannaford 01 John' },
      { id: 'complete', title: 'Jack Hannaford Jake Complete Audio' },
    ];

    expect(splitAudiosByLesson('l2', lessons, audios)).toEqual({
      lessonAudios: [
        { id: 'jake', title: 'AUDIO Jack Hannaford 01 Jake' },
        { id: 'john', title: 'AUDIO Jack Hannaford 01 John' },
      ],
      moduleAudios: [{ id: 'complete', title: 'Jack Hannaford Jake Complete Audio' }],
    });
    // Os áudios da aula não aparecem duplicados nas outras aulas do módulo.
    expect(splitAudiosByLesson('l1', lessons, audios)).toEqual({
      lessonAudios: [],
      moduleAudios: [{ id: 'complete', title: 'Jack Hannaford Jake Complete Audio' }],
    });
  });

  it('um áudio que casa com várias aulas fica com a de nome mais parecido', () => {
    const lessons = [
      { id: 'l1', title: 'Aula 1 - Redes' },
      { id: 'l2', title: 'Aula 1 - Redes (parte 2)' },
    ];
    const audios = [{ id: 'a', title: 'Aula 1 - Redes (parte 2)' }];

    expect(splitAudiosByLesson('l2', lessons, audios).lessonAudios).toHaveLength(1);
    expect(splitAudiosByLesson('l1', lessons, audios)).toEqual({
      lessonAudios: [],
      moduleAudios: [],
    });
  });
});
