import React, { useId, useState } from 'react';
import { MethodologyChecklist } from './MethodologyChecklist';
import { CourseNotesEditor } from './CourseNotesEditor';
import { notebookColors } from './notebook.styles';

type NotebookTab = 'methodology' | 'notes';

const TABS: { id: NotebookTab; label: string }[] = [
  { id: 'methodology', label: 'Metodologia' },
  { id: 'notes', label: 'Notas' },
];

interface CourseNotebookPanelProps {
  courseId: string;
  /** Espera do salvamento automático das notas (ms). */
  autosaveDelayMs?: number;
}

/** Caderno do curso ao lado da aula: abas Metodologia | Notas. */
export const CourseNotebookPanel: React.FC<CourseNotebookPanelProps> = ({
  courseId,
  autosaveDelayMs,
}) => {
  const [tab, setTab] = useState<NotebookTab>('methodology');
  const baseId = useId();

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
        role="tablist"
        aria-label="Caderno do curso"
        style={{ display: 'flex', borderBottom: `1px solid ${notebookColors.border}` }}
      >
        {TABS.map(({ id, label }) => {
          const selected = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`${baseId}-${id}-tab`}
              aria-selected={selected}
              aria-controls={`${baseId}-${id}-panel`}
              onClick={() => setTab(id)}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                borderBottom: `2px solid ${selected ? notebookColors.accent : 'transparent'}`,
                color: selected ? notebookColors.text : notebookColors.muted,
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600,
                padding: '12px 8px',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${baseId}-${tab}-panel`}
        aria-labelledby={`${baseId}-${tab}-tab`}
        style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
      >
        {tab === 'methodology' ? (
          <MethodologyChecklist key={courseId} courseId={courseId} />
        ) : (
          <CourseNotesEditor key={courseId} courseId={courseId} autosaveDelayMs={autosaveDelayMs} />
        )}
      </div>
    </aside>
  );
};
