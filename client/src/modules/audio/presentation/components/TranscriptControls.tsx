import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { AudioTranscriptView } from '@/modules/audio/domain/lesson-audio';
import { languageButtonLabel } from './transcript-language';
import { audioColors } from './audio.styles';

interface TranscriptControlsProps {
  transcript: AudioTranscriptView | null;
  hidden: boolean;
  /** \`null\` volta ao idioma falado. */
  onSelectLanguage: (language: string | null) => void;
  onToggleHidden: () => void;
}

/** Troca do idioma da transcrição (original ou tradução) e opção de ouvir sem ela. */
export const TranscriptControls: React.FC<TranscriptControlsProps> = ({
  transcript,
  hidden,
  onSelectLanguage,
  onToggleHidden,
}) => {
  const languages = transcript?.languages ?? [];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
      {!hidden && languages.length > 1 && (
        <div
          role="group"
          aria-label="Idioma da transcrição"
          style={{ display: 'flex', gap: '6px' }}
        >
          {languages.map((entry) => {
            const selected = entry.code === transcript?.language;
            return (
              <button
                key={entry.code}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectLanguage(entry.original ? null : entry.code)}
                style={chip(selected)}
              >
                {languageButtonLabel(entry.code, entry.original, entry.status)}
              </button>
            );
          })}
        </div>
      )}
      <button
        type="button"
        onClick={onToggleHidden}
        title={hidden ? 'Mostrar as frases do áudio' : 'Ouvir só o áudio, sem a transcrição'}
        style={{ ...chip(false), marginLeft: 'auto', display: 'inline-flex', gap: '6px' }}
      >
        {hidden ? <Eye size={13} /> : <EyeOff size={13} />}
        {hidden ? 'Mostrar transcrição' : 'Ocultar transcrição'}
      </button>
    </div>
  );
};

function chip(selected: boolean): React.CSSProperties {
  return {
    alignItems: 'center',
    padding: '4px 10px',
    borderRadius: '6px',
    border: `1px solid ${audioColors.border}`,
    backgroundColor: selected ? audioColors.activeBackground : 'transparent',
    color: selected ? audioColors.accent : audioColors.muted,
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
  };
}
