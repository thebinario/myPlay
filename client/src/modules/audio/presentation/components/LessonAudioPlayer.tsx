import React, { useRef, useState } from 'react';
import { Repeat } from 'lucide-react';
import { activeCueIndex, type LessonAudioView } from '@/modules/audio/domain/lesson-audio';
import { useAudioElement } from '@/modules/audio/presentation/hooks/useAudioElement';
import { useAudioTranscript } from '@/modules/audio/presentation/hooks/useAudioTranscript';
import { AudioTranscript } from './AudioTranscript';
import { TranscriptControls } from './TranscriptControls';
import { audioColors } from './audio.styles';

interface LessonAudioPlayerProps {
  audio: LessonAudioView;
  onCompleted: (audioId: string) => void;
}

/** Um áudio: reprodução, repetição, contador (do núcleo) e transcrição. */
export const LessonAudioPlayer: React.FC<LessonAudioPlayerProps> = ({ audio, onCompleted }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [language, setLanguage] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const transcript = useAudioTranscript(audio.id, language);
  const { currentTime, seek } = useAudioElement(audioRef, {
    repeat,
    onCompleted: () => onCompleted(audio.id),
  });
  const activeIndex = transcript ? activeCueIndex(transcript.cues, currentTime) : -1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <audio
          ref={audioRef}
          data-testid="lesson-audio"
          src={audio.url}
          controls
          preload="metadata"
          style={{ flex: '1 1 260px', minWidth: 0, height: '36px', colorScheme: 'dark' }}
        />
        <button
          type="button"
          aria-pressed={repeat}
          aria-label="Repetir áudio"
          title={repeat ? 'Parar de repetir' : 'Repetir o áudio sem parar'}
          onClick={() => setRepeat((value) => !value)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 10px',
            borderRadius: '6px',
            border: `1px solid ${audioColors.border}`,
            backgroundColor: repeat ? audioColors.activeBackground : 'transparent',
            color: repeat ? audioColors.accent : audioColors.muted,
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 600,
          }}
        >
          <Repeat size={14} />
          Repetir
        </button>
        <span
          data-testid="audio-play-count"
          style={{ fontSize: '12px', color: audioColors.muted, whiteSpace: 'nowrap' }}
        >
          {playCountLabel(audio.playCount)}
        </span>
      </div>
      {!audio.available && (
        <p role="alert" style={{ margin: 0, fontSize: '12px', color: '#F87171' }}>
          O arquivo deste áudio não está acessível agora.
        </p>
      )}
      <TranscriptControls
        transcript={transcript}
        hidden={hidden}
        onSelectLanguage={setLanguage}
        onToggleHidden={() => setHidden((value) => !value)}
      />
      {!hidden && (
        <AudioTranscript transcript={transcript} activeIndex={activeIndex} onSeek={seek} />
      )}
    </div>
  );
};

function playCountLabel(count: number): string {
  if (count === 0) return 'Ainda não ouvido';
  return count === 1 ? 'Ouvido 1 vez' : `Ouvido ${count} vezes`;
}
