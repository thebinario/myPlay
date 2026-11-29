import React from 'react';
import { useCourseNotes } from '@/modules/notebook/presentation/hooks/useCourseNotes';
import { MarkdownEditorPane } from './MarkdownEditorPane';
import { notebookColors } from './notebook.styles';

interface CourseNotesEditorProps {
  courseId: string;
  autosaveDelayMs?: number;
}

/** Notas do curso em Markdown, no `notas.md` da pasta do curso. */
export const CourseNotesEditor: React.FC<CourseNotesEditorProps> = ({
  courseId,
  autosaveDelayMs,
}) => {
  const { notes, draft, setDraft, save, state, error } = useCourseNotes(courseId, autosaveDelayMs);

  if (notes && !notes.available) {
    return (
      <p style={{ margin: 0, padding: '16px', fontSize: '13px', color: notebookColors.muted }}>
        As notas ficam no arquivo {notes.fileName} da pasta do curso, e este curso não tem uma pasta
        acessível agora (curso criado manualmente ou disco desconectado).
      </p>
    );
  }

  return (
    <MarkdownEditorPane
      label="Notas em Markdown"
      placeholder={'# Minhas notas\n\n- [ ] Revisar a aula…'}
      draft={draft}
      onChange={setDraft}
      onSave={() => void save()}
      state={state}
      savedText={`Salvo em ${notes?.fileName ?? 'notas.md'} na pasta do curso`}
      error={error}
      folderPath={notes?.folderPath ?? null}
    />
  );
};
