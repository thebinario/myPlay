import React, { useState } from 'react';
import { Headphones } from 'lucide-react';
import type { LessonAudioView } from '@/modules/audio/domain/lesson-audio';
import { useLessonAudios } from '@/modules/audio/presentation/hooks/useLessonAudios';
import { LessonAudioPlayer } from './LessonAudioPlayer';
import { audioColors } from './audio.styles';

interface LessonAudioPanelProps {
  lessonId: string;
}

/**
 * Áudios abaixo do vídeo: primeiro os que têm o nome da aula, depois os gerais
 * do módulo. Sem áudios (ou sem núcleo), não aparece.
 */
export const LessonAudioPanel: React.FC<LessonAudioPanelProps> = ({ lessonId }) => {
  const { available, lessonAudios, moduleAudios, error, recordPlay } = useLessonAudios(lessonId);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const all = [...lessonAudios, ...moduleAudios];
  if (!available || all.length === 0) return null;
  const selected = all.find((audio) => audio.id === chosenId) ?? all[0];

  return (
    <section
      aria-label="Áudios da aula"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px 14px',
        borderRadius: '10px',
        border: `1px solid ${audioColors.border}`,
        backgroundColor: audioColors.surface,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <span style={{ ...groupLabel, color: audioColors.text, display: 'inline-flex', gap: 6 }}>
          <Headphones size={14} color={audioColors.accent} /> Áudios
        </span>
        <AudioGroup
          label="Desta aula"
          audios={lessonAudios}
          selectedId={selected.id}
          onSelect={setChosenId}
        />
        <AudioGroup
          label="Do módulo"
          audios={moduleAudios}
          selectedId={selected.id}
          onSelect={setChosenId}
        />
      </div>
      {error && (
        <p role="alert" style={{ margin: 0, fontSize: '12px', color: '#F87171' }}>
          {error}
        </p>
      )}
      <LessonAudioPlayer key={selected.id} audio={selected} onCompleted={recordPlay} />
    </section>
  );
};

function AudioGroup({
  label,
  audios,
  selectedId,
  onSelect,
}: {
  label: string;
  audios: LessonAudioView[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  if (audios.length === 0) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
      <span style={groupLabel}>{label}</span>
      {audios.map((audio) => {
        const pressed = audio.id === selectedId;
        return (
          <button
            key={audio.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onSelect(audio.id)}
            style={{
              padding: '4px 10px',
              borderRadius: '999px',
              border: `1px solid ${pressed ? audioColors.accent : audioColors.border}`,
              backgroundColor: pressed ? audioColors.activeBackground : 'transparent',
              color: pressed ? audioColors.text : audioColors.muted,
              cursor: 'pointer',
              fontSize: '12px',
              maxWidth: '240px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {audio.title}
          </button>
        );
      })}
    </div>
  );
}

const groupLabel: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  color: audioColors.muted,
  alignItems: 'center',
};
