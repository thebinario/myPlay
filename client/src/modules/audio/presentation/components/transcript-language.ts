import type { AudioTranscriptStatus } from '@/modules/audio/domain/lesson-audio';

const LANGUAGE_NAMES: Record<string, string> = {
  pt: 'Português',
  en: 'Inglês',
  es: 'Espanhol',
  fr: 'Francês',
  de: 'Alemão',
  it: 'Italiano',
  ja: 'Japonês',
  zh: 'Chinês',
};

/** Nome do idioma para a interface (o código vem do núcleo). */
export function languageLabel(code: string): string {
  return LANGUAGE_NAMES[code] ?? code.toUpperCase();
}

const TRANSLATION_SUFFIX: Record<AudioTranscriptStatus, string> = {
  done: '',
  pending: ' (na fila)',
  in_progress: ' (traduzindo)',
  failed: ' (falhou)',
};

/** Rótulo do botão do idioma: o original é indicado; a tradução mostra a situação. */
export function languageButtonLabel(
  code: string,
  original: boolean,
  status: AudioTranscriptStatus,
): string {
  return original
    ? `${languageLabel(code)} (original)`
    : `${languageLabel(code)}${TRANSLATION_SUFFIX[status]}`;
}

/** Aviso enquanto a tradução não está pronta (ou quando falhou). */
export function translationStatusText(code: string, status: AudioTranscriptStatus): string {
  const name = languageLabel(code).toLowerCase();
  if (status === 'pending') return `A tradução para o ${name} está na fila da IA local.`;
  if (status === 'in_progress') return `Traduzindo a transcrição para o ${name} com a IA local…`;
  return `Não foi possível traduzir a transcrição para o ${name}.`;
}
