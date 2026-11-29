import { createContext, useContext, type ReactNode } from 'react';
import { unavailableNotebook, type NotebookRepository } from '@/modules/notebook/domain/notebook';

const NotebookContext = createContext<NotebookRepository>(unavailableNotebook);

/** Seam de DI do caderno do curso. Sem provider, o recurso fica indisponível. */
export function NotebookProvider({
  repository,
  children,
}: {
  repository?: NotebookRepository;
  children: ReactNode;
}) {
  return (
    <NotebookContext.Provider value={repository ?? unavailableNotebook}>
      {children}
    </NotebookContext.Provider>
  );
}

export function useNotebookRepository(): NotebookRepository {
  return useContext(NotebookContext);
}
