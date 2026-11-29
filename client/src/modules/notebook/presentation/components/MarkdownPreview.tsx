import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { notebookColors } from './notebook.styles';

const css = `
.notebook-markdown { color: ${notebookColors.text}; font-size: 13px; line-height: 1.6; word-break: break-word; }
.notebook-markdown h1, .notebook-markdown h2, .notebook-markdown h3 { margin: 16px 0 8px; line-height: 1.3; }
.notebook-markdown h1 { font-size: 18px; }
.notebook-markdown h2 { font-size: 15px; }
.notebook-markdown h3 { font-size: 14px; }
.notebook-markdown > :first-child { margin-top: 0; }
.notebook-markdown p, .notebook-markdown ul, .notebook-markdown ol { margin: 0 0 10px; }
.notebook-markdown ul, .notebook-markdown ol { padding-left: 20px; }
.notebook-markdown li.task-list-item { list-style: none; margin-left: -20px; }
.notebook-markdown a { color: ${notebookColors.accent}; }
.notebook-markdown code { background: ${notebookColors.surface}; border-radius: 4px; padding: 1px 5px; font-size: 12px; }
.notebook-markdown pre { background: ${notebookColors.surface}; border-radius: 6px; padding: 10px; overflow-x: auto; }
.notebook-markdown pre code { padding: 0; }
.notebook-markdown blockquote { margin: 0 0 10px; padding-left: 12px; border-left: 3px solid ${notebookColors.accent}; color: ${notebookColors.muted}; }
.notebook-markdown table { border-collapse: collapse; margin-bottom: 10px; }
.notebook-markdown th, .notebook-markdown td { border: 1px solid ${notebookColors.border}; padding: 4px 8px; }
`;

/**
 * Renderiza as notas em Markdown (GFM: tabelas, listas de tarefas). HTML bruto
 * do arquivo não é interpretado, então o `notas.md` não executa nada na tela.
 */
export const MarkdownPreview: React.FC<{ markdown: string }> = ({ markdown }) => (
  <div className="notebook-markdown">
    <style>{css}</style>
    {markdown.trim() ? (
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
        }}
      >
        {markdown}
      </Markdown>
    ) : (
      <p style={{ color: notebookColors.muted }}>Nada escrito ainda.</p>
    )}
  </div>
);
