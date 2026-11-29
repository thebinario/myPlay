import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarkdownPreview } from '@/modules/notebook/presentation/components/MarkdownPreview';

const lessonSection = [
  '# Notas do curso',
  '',
  '### Instruções do Módulo 02',
  '<!-- midoteca:aula:9aa0f995-ea80-4296-ae7e-27b6b60e311c -->',
  'Ler o enunciado antes.',
  '<!-- /midoteca:aula:9aa0f995-ea80-4296-ae7e-27b6b60e311c -->',
  '',
].join('\n');

describe('notebook/presentation — pré-visualização do Markdown', () => {
  it('não mostra os marcadores das seções das aulas (comentários HTML)', () => {
    const { container } = render(<MarkdownPreview markdown={lessonSection} />);

    expect(container.textContent).not.toContain('midoteca:aula');
    expect(container.textContent).not.toContain('<!--');
    expect(screen.getByRole('heading', { name: 'Instruções do Módulo 02' })).toBeInTheDocument();
    expect(screen.getByText('Ler o enunciado antes.')).toBeInTheDocument();
  });

  it('esconde também comentários dentro de um parágrafo', () => {
    const { container } = render(<MarkdownPreview markdown={'antes <!-- oculto --> depois'} />);

    expect(container.textContent).not.toContain('oculto');
    expect(container.textContent).toContain('antes');
    expect(container.textContent).toContain('depois');
  });

  it('outro HTML bruto continua aparecendo como texto, sem ser interpretado', () => {
    const { container } = render(<MarkdownPreview markdown={'<b onclick="x()">negrito</b>'} />);

    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<b onclick="x()">');
  });
});
