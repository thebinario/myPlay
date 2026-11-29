import React from 'react';
import { FileText } from 'lucide-react';
import { notebookColors } from './notebook.styles';

export interface NotebookDocument {
  id: string;
  title: string;
}

interface ModuleDocumentsListProps {
  documents: NotebookDocument[];
  onOpen: (documentId: string) => void;
}

/** PDFs do módulo da aula: abrem aqui no caderno, ao lado da aula, para marcar e escrever. */
export const ModuleDocumentsList: React.FC<ModuleDocumentsListProps> = ({ documents, onOpen }) => (
  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
    <p style={{ margin: 0, fontSize: '12px', color: notebookColors.faint }}>
      PDFs deste módulo. No leitor você pode marcar, escrever e desenhar; o arquivo original não é
      alterado.
    </p>
    {documents.length === 0 ? (
      <p style={{ margin: 0, fontSize: '13px', color: notebookColors.muted }}>
        Este módulo não tem PDFs.
      </p>
    ) : (
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        {documents.map((document) => (
          <li key={document.id}>
            <button
              type="button"
              aria-label={`Abrir ${document.title}`}
              onClick={() => onOpen(document.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                width: '100%',
                textAlign: 'left',
                background: notebookColors.surface,
                border: `1px solid ${notebookColors.border}`,
                borderRadius: '6px',
                color: notebookColors.text,
                cursor: 'pointer',
                fontSize: '13px',
                padding: '8px 10px',
              }}
            >
              <FileText size={15} color={notebookColors.accent} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{document.title}</span>
            </button>
          </li>
        ))}
      </ul>
    )}
  </div>
);
