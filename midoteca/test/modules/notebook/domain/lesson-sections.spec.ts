import { describe, expect, it } from 'vitest';
import {
  lessonSectionStart,
  parseLessonSections,
  upsertLessonSection,
} from '../../../../src/modules/notebook/domain/lesson-sections';

const aula1 = { lessonId: 'l1', heading: 'Aula 1' };
const aula2 = { lessonId: 'l2', heading: 'Aula 2' };

/** Seções das aulas dentro do notas.md: a nota de cada aula, marcada por comentários. */
describe('notebook — seções das aulas no notas.md', () => {
  it('acrescenta a seção da aula ao fim das notas do curso, com um título visível', () => {
    const markdown = upsertLessonSection('# Web Hacking\n', { ...aula1, content: '- XSS' });

    expect(markdown).toBe(
      '# Web Hacking\n\n### Aula 1\n<!-- midoteca:aula:l1 -->\n- XSS\n<!-- /midoteca:aula:l1 -->\n',
    );
    expect(parseLessonSections(markdown)).toEqual(new Map([['l1', '- XSS']]));
  });

  it('atualiza a seção no mesmo lugar, sem mexer no resto nem nas outras aulas', () => {
    let markdown = upsertLessonSection('# Curso\n', { ...aula1, content: 'nota 1' });
    markdown = upsertLessonSection(markdown, { ...aula2, content: 'nota 2' });
    markdown += '\n## Minhas conclusões\n';

    const updated = upsertLessonSection(markdown, { ...aula1, content: 'nota 1 revisada\n\nmais' });

    expect(updated).toBe(markdown.replace('nota 1', 'nota 1 revisada\n\nmais'));
    expect(parseLessonSections(updated)).toEqual(
      new Map([
        ['l1', 'nota 1 revisada\n\nmais'],
        ['l2', 'nota 2'],
      ]),
    );
  });

  it('mantém o título editado pelo usuário ao atualizar a seção', () => {
    const markdown = upsertLessonSection('', { ...aula1, content: 'a' }).replace(
      '### Aula 1',
      '### Aula 1 — revisar!',
    );

    expect(upsertLessonSection(markdown, { ...aula1, content: 'b' })).toContain(
      '### Aula 1 — revisar!\n<!-- midoteca:aula:l1 -->\nb\n',
    );
  });

  it('nota vazia remove a seção e o título dela', () => {
    let markdown = upsertLessonSection('# Curso\n', { ...aula1, content: 'nota 1' });
    markdown = upsertLessonSection(markdown, { ...aula2, content: 'nota 2' });

    const removed = upsertLessonSection(markdown, { ...aula1, content: '  \n' });

    expect(removed).not.toContain('Aula 1');
    expect(removed).not.toContain(lessonSectionStart('l1'));
    expect(parseLessonSections(removed)).toEqual(new Map([['l2', 'nota 2']]));
    expect(removed.startsWith('# Curso\n')).toBe(true);
  });

  it('remover uma seção que não existe não altera as notas', () => {
    expect(upsertLessonSection('# Curso\n', { ...aula1, content: '' })).toBe('# Curso\n');
  });

  it('ignora a quebra de linha final ao comparar e escrever', () => {
    const markdown = upsertLessonSection('', { ...aula1, content: 'x\n\n' });

    expect(parseLessonSections(markdown).get('l1')).toBe('x');
  });

  it('seção sem marcador de fim não é lida (e não apaga nada)', () => {
    const broken = `${lessonSectionStart('l1')}\nnota sem fim\n`;

    expect(parseLessonSections(broken)).toEqual(new Map());
  });
});
