import React from 'react';
import { Camera, Copy } from 'lucide-react';
import { useLessonNote } from '@/modules/notebook/presentation/hooks/useLessonNote';
import {
  useLessonCapture,
  type CaptureFrame,
} from '@/modules/notebook/presentation/hooks/useLessonCapture';
import { appendCapture } from './capture-markdown';
import { MarkdownEditorPane } from './MarkdownEditorPane';
import { errorStyle, iconButtonStyle, notebookColors } from './notebook.styles';

interface LessonNoteEditorProps {
  lessonId: string;
  captureFrame?: CaptureFrame;
  autosaveDelayMs?: number;
}

/** Nota da aula atual, com captura para a pasta do curso ou a área de transferência. */
export const LessonNoteEditor: React.FC<LessonNoteEditorProps> = ({
  lessonId,
  captureFrame,
  autosaveDelayMs,
}) => {
  const notes = useLessonNote(lessonId, autosaveDelayMs);
  const capture = useLessonCapture(lessonId, captureFrame);

  const saveCapture = async () => {
    const saved = await capture.saveToCourse();
    if (saved) notes.setDraft(appendCapture(notes.draft, saved));
  };

  const captureActions = capture.available && (
    <>
      <button
        type="button"
        aria-label="Salvar captura na pasta do curso"
        title="Capturar a aula e salvar em capturas/ na pasta do curso"
        disabled={capture.busy || notes.state === 'loading'}
        onClick={() => void saveCapture()}
        style={iconButtonStyle}
      >
        <Camera size={14} />
      </button>
      <button
        type="button"
        aria-label="Copiar captura"
        title="Capturar a aula e copiar para a área de transferência"
        disabled={capture.busy}
        onClick={() => void capture.copy()}
        style={iconButtonStyle}
      >
        <Copy size={14} />
      </button>
    </>
  );

  return (
    <>
      <MarkdownEditorPane
        label="Anotações da aula"
        placeholder={'Anote enquanto assiste…\n\nUse a câmera para capturar a aula.'}
        draft={notes.draft}
        onChange={notes.setDraft}
        onSave={() => void notes.save()}
        state={notes.state}
        savedText={notes.note?.exists ? 'Nota da aula salva' : 'Nenhuma nota nesta aula'}
        error={notes.error}
        folderPath={notes.note?.folderPath ?? null}
        actions={captureActions}
      />
      {(capture.status || capture.error) && (
        <p
          role={capture.error ? 'alert' : 'status'}
          style={
            capture.error
              ? { ...errorStyle, padding: '8px 12px' }
              : { margin: 0, padding: '8px 12px', fontSize: '12px', color: notebookColors.success }
          }
        >
          {capture.error ?? capture.status}
        </p>
      )}
    </>
  );
};
