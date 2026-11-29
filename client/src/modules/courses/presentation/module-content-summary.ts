/** Contagens do módulo vindas do núcleo; aqui só viram texto. */
export interface ModuleContentCounts {
  completed: number;
  lessons: number;
  pdfs: number;
  audios: number;
  others: number;
}

/** Resumo do cabeçalho do módulo: aulas e PDFs sempre; áudios e outros quando existem. */
export function moduleContentSummary(counts: ModuleContentCounts): string {
  const parts = [`${counts.completed}/${counts.lessons} aulas`, `${counts.pdfs} PDFs`];
  if (counts.audios > 0) parts.push(`${counts.audios} ${counts.audios === 1 ? 'áudio' : 'áudios'}`);
  if (counts.others > 0) {
    parts.push(
      `${counts.others} ${counts.others === 1 ? 'arquivo sem suporte' : 'arquivos sem suporte'}`,
    );
  }
  return parts.join(' · ');
}
