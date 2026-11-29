import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { UnsupportedFileRow } from '@/modules/courses/presentation/UnsupportedFileRow';
import { moduleContentSummary } from '@/modules/courses/presentation/module-content-summary';

describe('UnsupportedFileRow', () => {
  it('lista o arquivo com o tipo, o tamanho e o aviso de que não há suporte', () => {
    render(
      <UnsupportedFileRow
        file={{
          id: 'x1',
          fileName: 'Planilha de Valuation.xlsx',
          extension: '.xlsx',
          sizeBytes: 2_621_440,
          supported: false,
        }}
      />,
    );

    const row = screen.getByTestId('unsupported-file');
    expect(row.textContent).toContain('Planilha de Valuation.xlsx');
    expect(row.textContent).toContain('XLSX');
    expect(row.textContent).toContain('2,5 MB');
    expect(row.textContent).toContain('Sem suporte');
    expect(row.getAttribute('title')).toBe('A Midoteca ainda não abre arquivos .xlsx');
  });

  it('arquivo sem extensão e sem tamanho conhecido', () => {
    render(
      <UnsupportedFileRow
        file={{ id: 'x2', fileName: 'LEIAME', extension: '', sizeBytes: null, supported: false }}
      />,
    );

    expect(screen.getByTestId('unsupported-file').textContent).toContain('ARQUIVO');
    expect(screen.getByTestId('unsupported-file').getAttribute('title')).toBe(
      'A Midoteca ainda não abre este tipo de arquivo',
    );
  });
});

describe('moduleContentSummary', () => {
  it('resume aulas, PDFs, áudios e outros arquivos do módulo, omitindo os zerados', () => {
    expect(moduleContentSummary({ completed: 1, lessons: 3, pdfs: 2, audios: 4, others: 1 })).toBe(
      '1/3 aulas · 2 PDFs · 4 áudios · 1 arquivo sem suporte',
    );
    expect(moduleContentSummary({ completed: 0, lessons: 1, pdfs: 0, audios: 1, others: 3 })).toBe(
      '0/1 aulas · 0 PDFs · 1 áudio · 3 arquivos sem suporte',
    );
    expect(moduleContentSummary({ completed: 0, lessons: 2, pdfs: 1, audios: 0, others: 0 })).toBe(
      '0/2 aulas · 1 PDFs',
    );
  });
});
