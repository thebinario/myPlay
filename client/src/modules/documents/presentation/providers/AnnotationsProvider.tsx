import { createContext, useContext, type ReactNode } from 'react';
import {
  unavailableAnnotations,
  type DocumentAnnotationsRepository,
} from '@/modules/documents/domain/annotations';

const AnnotationsContext = createContext<DocumentAnnotationsRepository>(unavailableAnnotations);

/** Seam de DI das anotações do PDF. Sem provider, o leitor não mostra as ferramentas. */
export function AnnotationsProvider({
  repository,
  children,
}: {
  repository?: DocumentAnnotationsRepository;
  children: ReactNode;
}) {
  return (
    <AnnotationsContext.Provider value={repository ?? unavailableAnnotations}>
      {children}
    </AnnotationsContext.Provider>
  );
}

export function useAnnotationsRepository(): DocumentAnnotationsRepository {
  return useContext(AnnotationsContext);
}
