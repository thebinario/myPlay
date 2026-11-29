import { useCallback, useEffect, useState } from 'react';
import type { LessonAudiosView } from '@/modules/audio/domain/lesson-audio';
import { useLessonAudioRepository } from '@/modules/audio/presentation/providers/LessonAudioProvider';

const EMPTY: LessonAudiosView = { lessonAudios: [], moduleAudios: [] };

/**
 * Áudios do módulo para a aula (separação por nome feita no núcleo) e o
 * contador de reproduções, sempre o total devolvido pelo núcleo.
 */
export function useLessonAudios(lessonId: string) {
  const repository = useLessonAudioRepository();
  const [audios, setAudios] = useState<LessonAudiosView>(EMPTY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!repository.available) return;
    let active = true;
    setAudios(EMPTY);
    setError(null);
    repository
      .listForLesson(lessonId)
      .then((result) => active && setAudios(result))
      .catch((reason: unknown) => active && setError(messageOf(reason)));
    return () => {
      active = false;
    };
  }, [repository, lessonId]);

  const recordPlay = useCallback(
    async (audioId: string) => {
      try {
        const playCount = await repository.recordPlay(audioId);
        const update = (list: LessonAudiosView['lessonAudios']) =>
          list.map((audio) => (audio.id === audioId ? { ...audio, playCount } : audio));
        setAudios((current) => ({
          lessonAudios: update(current.lessonAudios),
          moduleAudios: update(current.moduleAudios),
        }));
      } catch (reason) {
        setError(messageOf(reason));
      }
    },
    [repository],
  );

  return { available: repository.available, ...audios, error, recordPlay };
}

function messageOf(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}
