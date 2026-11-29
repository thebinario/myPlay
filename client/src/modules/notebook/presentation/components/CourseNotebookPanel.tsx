import React, { useId, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { CaptureFrame } from '@/modules/notebook/presentation/hooks/useLessonCapture';
import { MethodologyChecklist } from './MethodologyChecklist';
import { NotesTab, type NotebookLesson } from './NotesTab';
import { ModuleDocumentsList, type NotebookDocument } from './ModuleDocumentsList';
import { iconButtonStyle, notebookColors } from './notebook.styles';

type NotebookTab = 'methodology' | 'notes' | 'documents';

export interface CourseNotebookPanelProps {
  courseId: string;
  /** Aula atual: a aba Notas ganha a nota da aula, o histórico e as capturas. */
  lesson?: NotebookLesson;
  /** Captura o quadro atual do vídeo. */
  captureFrame?: CaptureFrame;
  /** PDFs do módulo da aula: habilita a aba PDFs. */
  moduleDocuments?: NotebookDocument[];
  /** Leitor do PDF aberto dentro da aba PDFs (fornecido pela composição do app). */
  renderDocument?: (documentId: string, onClose: () => void) => ReactNode;
  /** Caderno expandido (mais largo) ao lado da aula. */
  expanded?: boolean;
  onToggleExpanded?: () => void;
  /** Espera do salvamento automático das notas (ms). */
  autosaveDelayMs?: number;
}

/** Caderno do curso ao lado da aula: abas Metodologia | Notas | PDFs. */
export const CourseNotebookPanel: React.FC<CourseNotebookPanelProps> = ({
  courseId,
  lesson,
  captureFrame,
  moduleDocuments,
  renderDocument,
  expanded = false,
  onToggleExpanded,
  autosaveDelayMs,
}) => {
  const tabs: { id: NotebookTab; label: string }[] = [
    { id: 'methodology', label: 'Metodologia' },
    { id: 'notes', label: 'Notas' },
    ...(moduleDocuments && renderDocument ? [{ id: 'documents' as const, label: 'PDFs' }] : []),
  ];
  const [selected, setSelected] = useState<NotebookTab>(lesson ? 'notes' : 'methodology');
  const tab = tabs.some((entry) => entry.id === selected) ? selected : tabs[0].id;
  const baseId = useId();
  // PDF aberto na aba: continua aberto ao trocar de aba; some se a aula mudar de módulo.
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
  const openDocument = moduleDocuments?.find((document) => document.id === openDocumentId);
  const openPdf = (documentId: string) => {
    setOpenDocumentId(documentId);
    // Ler o PDF ao lado da aula pede mais espaço.
    if (!expanded) onToggleExpanded?.();
  };

  return (
    <aside
      aria-label="Caderno do curso"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        backgroundColor: notebookColors.panel,
        borderLeft: `1px solid ${notebookColors.border}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'stretch',
          borderBottom: `1px solid ${notebookColors.border}`,
        }}
      >
        <div
          role="tablist"
          aria-label="Caderno do curso"
          style={{ display: 'flex', flex: 1, minWidth: 0 }}
        >
          {tabs.map(({ id, label }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`${baseId}-${id}-tab`}
                aria-selected={active}
                aria-controls={`${baseId}-${id}-panel`}
                onClick={() => setSelected(id)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  borderBottom: `2px solid ${active ? notebookColors.accent : 'transparent'}`,
                  color: active ? notebookColors.text : notebookColors.muted,
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  padding: '12px 6px',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        {onToggleExpanded && (
          <button
            type="button"
            aria-label="Expandir o caderno"
            aria-pressed={expanded}
            title={expanded ? 'Recolher o caderno' : 'Expandir o caderno'}
            onClick={onToggleExpanded}
            style={{ ...iconButtonStyle, padding: '0 10px' }}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        )}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-${tab}-panel`}
        aria-labelledby={`${baseId}-${tab}-tab`}
        style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
      >
        {tab === 'methodology' && <MethodologyChecklist key={courseId} courseId={courseId} />}
        {tab === 'notes' && (
          <NotesTab
            key={courseId}
            courseId={courseId}
            lesson={lesson}
            captureFrame={captureFrame}
            autosaveDelayMs={autosaveDelayMs}
          />
        )}
        {tab === 'documents' &&
          moduleDocuments &&
          renderDocument &&
          (openDocument ? (
            <div key={openDocument.id} style={{ flex: 1, minHeight: 0, display: 'flex' }}>
              {renderDocument(openDocument.id, () => setOpenDocumentId(null))}
            </div>
          ) : (
            <ModuleDocumentsList documents={moduleDocuments} onOpen={openPdf} />
          ))}
      </div>
    </aside>
  );
};
