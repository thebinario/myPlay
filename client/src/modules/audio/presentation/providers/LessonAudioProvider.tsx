import { createContext, useContext, type ReactNode } from 'react';
import {
  unavailableLessonAudio,
  type LessonAudioRepository,
} from '@/modules/audio/domain/lesson-audio';

const LessonAudioContext = createContext<LessonAudioRepository>(unavailableLessonAudio);

/** Seam de DI dos áudios da aula. Sem provider, a seção não aparece. */
export function LessonAudioProvider({
  repository,
  children,
}: {
  repository?: LessonAudioRepository;
  children: ReactNode;
}) {
  return (
    <LessonAudioContext.Provider value={repository ?? unavailableLessonAudio}>
      {children}
    </LessonAudioContext.Provider>
  );
}

export function useLessonAudioRepository(): LessonAudioRepository {
  return useContext(LessonAudioContext);
}
