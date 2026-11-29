import React, { useState } from 'react';
import type { CaptureFrame } from '@/modules/notebook/presentation/hooks/useLessonCapture';
import { CourseNotesEditor } from './CourseNotesEditor';
import { LessonNoteEditor } from './LessonNoteEditor';
import { LessonNotesHistory } from './LessonNotesHistory';
import { iconButtonStyle, notebookColors } from './notebook.styles';

export interface NotebookLesson {
  id: string;
  title: string;
}

interface NotesTabProps {
  courseId: string;
  /** Aula atual: habilita a nota da aula, o histórico e as capturas. */
  lesson?: NotebookLesson;
  captureFrame?: CaptureFrame;
  autosaveDelayMs?: number;
}

type View = 'lesson' | 'history' | 'course';

const VIEWS: { id: View; label: string }[] = [
  { id: 'lesson', label: 'Esta aula' },
  { id: 'history', label: 'Histórico' },
  { id: 'course', label: 'Curso' },
];

/**
 * Aba Notas: a nota da aula atual (com capturas), o histórico das outras aulas
 * e as notas do curso (`notas.md`). Fora de uma aula, só as notas do curso.
 */
export const NotesTab: React.FC<NotesTabProps> = ({
  courseId,
  lesson,
  captureFrame,
  autosaveDelayMs,
}) => {
  const [selected, setSelected] = useState<View>('lesson');
  const view = lesson ? selected : 'course';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {lesson && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '10px 12px 0',
          }}
        >
          <span
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: notebookColors.text,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {view === 'course' ? 'Notas do curso' : lesson.title}
          </span>
          <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
            {VIEWS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setSelected(id)}
                style={{
                  ...iconButtonStyle,
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '4px 8px',
                  color: view === id ? notebookColors.accent : notebookColors.muted,
                  backgroundColor: view === id ? 'rgba(165, 148, 255, 0.14)' : 'transparent',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {view === 'lesson' && lesson && (
        <LessonNoteEditor
          lessonId={lesson.id}
          captureFrame={captureFrame}
          autosaveDelayMs={autosaveDelayMs}
        />
      )}
      {view === 'history' && lesson && (
        <LessonNotesHistory courseId={courseId} excludeLessonId={lesson.id} />
      )}
      {view === 'course' && (
        <CourseNotesEditor key={courseId} courseId={courseId} autosaveDelayMs={autosaveDelayMs} />
      )}
    </div>
  );
};
