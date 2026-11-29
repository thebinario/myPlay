import { useEffect, useState } from 'react';
import type { AudioTranscriptView } from '@/modules/audio/domain/lesson-audio';
import { useLessonAudioRepository } from '@/modules/audio/presentation/providers/LessonAudioProvider';

/** Enquanto a transcrição local não termina, pergunta de novo ao núcleo. */
const REFRESH_MS = 15_000;

/** Transcrição no idioma falado (`language` null) ou na tradução escolhida. */
export function useAudioTranscript(audioId: string | null, language: string | null = null) {
  const repository = useLessonAudioRepository();
  const [transcript, setTranscript] = useState<AudioTranscriptView | null>(null);

  useEffect(() => {
    if (!audioId || !repository.available) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setTranscript(null);
    const load = () =>
      repository
        .transcript(audioId, language ?? undefined)
        .then((result) => {
          if (!active) return;
          setTranscript(result);
          if (isWaiting(shownStatus(result))) {
            timer = setTimeout(load, REFRESH_MS);
          }
        })
        .catch(
          () => active && setTranscript({ status: 'failed', language, languages: [], cues: [] }),
        );
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [repository, audioId, language]);

  return transcript;
}

/** Situação do idioma mostrado (o falado ou a tradução). */
export function shownStatus(transcript: AudioTranscriptView) {
  return (
    transcript.languages.find((entry) => entry.code === transcript.language)?.status ??
    transcript.status
  );
}

function isWaiting(status: AudioTranscriptView['status']): boolean {
  return status === 'pending' || status === 'in_progress';
}
