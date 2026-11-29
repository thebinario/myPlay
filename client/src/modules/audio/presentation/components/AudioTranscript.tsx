import React, { useEffect, useRef } from 'react';
import type { AudioTranscriptView } from '@/modules/audio/domain/lesson-audio';
import { audioColors } from './audio.styles';
import { translationStatusText } from './transcript-language';

interface AudioTranscriptProps {
  transcript: AudioTranscriptView | null;
  activeIndex: number;
  onSeek: (seconds: number) => void;
}

const STATUS_TEXT = {
  pending: 'Este áudio está na fila da transcrição local.',
  in_progress: 'Transcrevendo o áudio localmente…',
  failed: 'Não foi possível transcrever este áudio.',
} as const;

/** Transcrição frase a frase; a frase tocando fica destacada e visível. */
export const AudioTranscript: React.FC<AudioTranscriptProps> = ({
  transcript,
  activeIndex,
  onSeek,
}) => {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [activeIndex]);

  if (!transcript) return <p style={muted}>Carregando a transcrição…</p>;
  if (transcript.status !== 'done') return <p style={muted}>{STATUS_TEXT[transcript.status]}</p>;
  const shown = transcript.languages.find((entry) => entry.code === transcript.language);
  if (shown && !shown.original && shown.status !== 'done') {
    return <p style={muted}>{translationStatusText(shown.code, shown.status)}</p>;
  }
  if (transcript.cues.length === 0) return <p style={muted}>Nenhuma fala reconhecida no áudio.</p>;

  return (
    <ol
      aria-label="Transcrição do áudio"
      style={{ listStyle: 'none', margin: 0, padding: 0, overflowY: 'auto', maxHeight: '160px' }}
    >
      {transcript.cues.map((cue, index) => {
        const active = index === activeIndex;
        return (
          <li key={`${cue.startMs}-${index}`}>
            <button
              type="button"
              ref={active ? activeRef : undefined}
              aria-current={active ? 'true' : undefined}
              onClick={() => onSeek(cue.startMs / 1000)}
              style={{
                display: 'flex',
                gap: '10px',
                width: '100%',
                textAlign: 'left',
                border: 'none',
                borderRadius: '6px',
                padding: '5px 8px',
                cursor: 'pointer',
                fontSize: '13px',
                lineHeight: 1.5,
                backgroundColor: active ? audioColors.activeBackground : 'transparent',
                color: active ? audioColors.text : audioColors.muted,
                fontWeight: active ? 600 : 400,
              }}
            >
              <span style={{ color: audioColors.accent, fontVariantNumeric: 'tabular-nums' }}>
                {formatClock(cue.startMs)}
              </span>
              <span>{cue.text}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
};

const muted: React.CSSProperties = { color: audioColors.muted, fontSize: '12px', margin: 0 };

function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
