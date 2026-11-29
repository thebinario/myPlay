import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

interface Options {
  repeat: boolean;
  /** Chamado a cada vez que o áudio chega ao fim (cada volta, repetindo). */
  onCompleted: () => void;
}

/**
 * Encaminha os eventos do <audio>: instante atual (para destacar a frase) e o
 * fim da reprodução. A repetição é feita aqui (e não com `loop`) para que cada
 * volta dispare `ended` e seja contada pelo núcleo.
 */
export function useAudioElement(audioRef: RefObject<HTMLAudioElement | null>, options: Options) {
  const [currentTime, setCurrentTime] = useState(0);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      latest.current.onCompleted();
      if (latest.current.repeat) {
        audio.currentTime = 0;
        setCurrentTime(0);
        void audio.play()?.catch(() => undefined);
      }
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('seeked', onTime);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('seeked', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audioRef]);

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.currentTime = seconds;
      setCurrentTime(seconds);
    },
    [audioRef],
  );

  return { currentTime, seek };
}
