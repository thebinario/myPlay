import React from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { resolveNoteImage } from './capture-markdown';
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
.notebook-markdown img { max-width: 100%; border-radius: 6px; border: 1px solid ${notebookColors.border}; }
.notebook-markdown code { background: ${notebookColors.surface}; border-radius: 4px; padding: 1px 5px; font-size: 12px; }
.notebook-markdown pre { background: ${notebookColors.surface}; border-radius: 6px; padding: 10px; overflow-x: auto; }
.notebook-markdown pre code { padding: 0; }
.notebook-markdown blockquote { margin: 0 0 10px; padding-left: 12px; border-left: 3px solid ${notebookColors.accent}; color: ${notebookColors.muted}; }
.notebook-markdown table { border-collapse: collapse; margin-bottom: 10px; }
.notebook-markdown th, .notebook-markdown td { border: 1px solid ${notebookColors.border}; padding: 4px 8px; }
`;

interface MarkdownNode {
  type: string;
  value?: string;
  children?: MarkdownNode[];
}

const HTML_COMMENT = /^\s*<!--[\s\S]*?-->\s*$/;

/**
 * Comentários HTML não aparecem na pré-visualização (como em qualquer leitor de
 * Markdown): é neles que ficam os marcadores das seções das aulas no notas.md.
 */
function remarkHideHtmlComments() {
  const prune = (node: MarkdownNode) => {
    if (!node.children) return;
    node.children = node.children.filter(
      (child) => !(child.type === 'html' && HTML_COMMENT.test(child.value ?? '')),
    );
    node.children.forEach(prune);
  };
  return prune;
}

interface MarkdownPreviewProps {
  markdown: string;
  /** Pasta do curso: resolve imagens relativas (capturas da aula). */
  folderPath?: string | null;
}

/**
 * Renderiza as notas em Markdown (GFM: tabelas, listas de tarefas). HTML bruto
 * do arquivo não é interpretado (aparece como texto), então a nota não executa
 * nada na tela; comentários HTML ficam ocultos.
 */
export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  markdown,
  folderPath = null,
}) => (
  <div className="notebook-markdown">
    <style>{css}</style>
    {markdown.trim() ? (
      <Markdown
        remarkPlugins={[remarkGfm, remarkHideHtmlComments]}
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
          img: ({ node: _node, src, alt, ...props }) => (
            <img
              {...props}
              alt={alt ?? ''}
              src={resolveNoteImage(typeof src === 'string' ? src : undefined, folderPath)}
            />
          ),
        }}
      >
        {markdown}
      </Markdown>
    ) : (
      <p style={{ color: notebookColors.muted }}>Nada escrito ainda.</p>
    )}
  </div>
);
