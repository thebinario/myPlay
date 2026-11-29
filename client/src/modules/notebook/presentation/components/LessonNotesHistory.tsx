import React, { useEffect, useState } from 'react';
import type { LessonNoteHistoryEntryView } from '@/modules/notebook/domain/notebook';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';
import { MarkdownPreview } from './MarkdownPreview';
import { errorStyle, notebookColors } from './notebook.styles';

interface LessonNotesHistoryProps {
  courseId: string;
  /** A aula atual, que já está no editor. */
  excludeLessonId: string;
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Notas das outras aulas do curso, na ordem do curso (decidida pelo núcleo). */
export const LessonNotesHistory: React.FC<LessonNotesHistoryProps> = ({
  courseId,
  excludeLessonId,
}) => {
  const repository = useNotebookRepository();
  const [entries, setEntries] = useState<LessonNoteHistoryEntryView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setEntries(null);
    repository
      .lessonNotesHistory(courseId, excludeLessonId)
      .then((list) => active && setEntries(list))
      .catch((cause: unknown) => active && setError(String((cause as Error)?.message ?? cause)));
    return () => {
      active = false;
    };
  }, [repository, courseId, excludeLessonId]);

  if (error)
    return (
      <p role="alert" style={{ ...errorStyle, padding: '16px' }}>
        {error}
      </p>
    );
  if (entries === null) {
    return (
      <p style={{ margin: 0, padding: '16px', fontSize: '13px', color: notebookColors.muted }}>
        Carregando…
      </p>
    );
  }
  if (entries.length === 0) {
    return (
      <p style={{ margin: 0, padding: '16px', fontSize: '13px', color: notebookColors.muted }}>
        Nenhuma outra aula deste curso tem notas ainda.
      </p>
    );
  }

  return (
    <ul
      aria-label="Notas de outras aulas"
      style={{
        listStyle: 'none',
        margin: 0,
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        overflowY: 'auto',
        flex: 1,
        minHeight: 0,
      }}
    >
      {entries.map((entry) => (
        <li
          key={entry.lessonId}
          style={{
            border: `1px solid ${notebookColors.border}`,
            borderRadius: '8px',
            padding: '10px 12px',
            backgroundColor: notebookColors.surface,
          }}
        >
          <div style={{ fontSize: '11px', color: notebookColors.faint }}>
            {entry.moduleTitle} · {dateFormat.format(new Date(entry.updatedAt))}
          </div>
          <h4 style={{ margin: '2px 0 8px', fontSize: '13px', color: notebookColors.accent }}>
            {entry.lessonTitle}
          </h4>
          <MarkdownPreview markdown={entry.markdown} />
        </li>
      ))}
    </ul>
  );
};
