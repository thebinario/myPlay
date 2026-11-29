/**
 * Which audios of a module belong to which lesson, by name. Pure rules.
 *
 * Names are compared without accents, case, punctuation and the leading
 * numbering/code of the lesson ("01 -", "M02V10 -"); a trailing "(áudio)" is
 * ignored. An audio named only with the lesson code ("M02V10") also matches.
 * An audio that brings the lesson name plus qualifiers ("AUDIO Jack Hannaford
 * 01 Jake", "Instruções do Módulo 02 Completo") matches the lesson too, so
 * audios kept deep inside the module folder go to the right lesson instead of
 * being repeated under every lesson of the module.
 */
const TRAILING_NOISE = new Set(['audio', 'mp3', 'podcast']);

function normalize(value: string): string[] {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Leading tokens that look like numbering or codes (contain a digit). */
function splitCode(tokens: string[]): { code: string[]; core: string[] } {
  let index = 0;
  while (index < tokens.length && /\d/.test(tokens[index])) index += 1;
  let end = tokens.length;
  while (end > index && TRAILING_NOISE.has(tokens[end - 1])) end -= 1;
  return { code: tokens.slice(0, index), core: tokens.slice(index, end) };
}

export function audioMatchesLesson(audioTitle: string, lessonTitle: string): boolean {
  return matchScore(audioTitle, lessonTitle) > 0;
}

/**
 * 0 = no match; exact name > same name without code > audio core containing the
 * lesson core > same code only. The matched lesson-core length breaks ties, so
 * the most specific lesson wins.
 */
function matchScore(audioTitle: string, lessonTitle: string): number {
  const audio = normalize(audioTitle);
  const lesson = normalize(lessonTitle);
  if (audio.length === 0 || lesson.length === 0) return 0;
  if (audio.join(' ') === lesson.join(' ')) return 4_000 + lesson.length;
  const a = splitCode(audio);
  const l = splitCode(lesson);
  if (a.core.length > 0 && a.core.join(' ') === l.core.join(' ')) return 3_000 + l.core.length;
  if (l.core.length >= 2 && containsContiguous(a.core, l.core)) return 2_000 + l.core.length;
  if (a.core.length === 0 && a.code.length > 0 && a.code.join(' ') === l.code.join(' ')) {
    return 1_000 + l.code.length;
  }
  return 0;
}

/** Whether `needle` appears as a contiguous run of tokens inside `haystack`. */
function containsContiguous(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let start = 0; start <= haystack.length - needle.length; start += 1) {
    let matches = true;
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

export interface Named {
  id: string;
  title: string;
}

/** A lesson may be known by several names (display title, detected title, file name). */
export interface NamedLesson extends Named {
  aliases?: readonly string[];
}

/**
 * Splits the audios of the module for one lesson: those named after it, and the
 * general ones (named after no lesson of the module). Audios named after another
 * lesson are left out. An audio matching several lessons goes to the closest name.
 */
export function splitAudiosByLesson<A extends { title: string }>(
  lessonId: string,
  moduleLessons: readonly NamedLesson[],
  audios: readonly A[],
): { lessonAudios: A[]; moduleAudios: A[] } {
  const lessonAudios: A[] = [];
  const moduleAudios: A[] = [];
  for (const audio of audios) {
    let best: { id: string; score: number } | null = null;
    for (const lesson of moduleLessons) {
      const score = Math.max(
        ...[lesson.title, ...(lesson.aliases ?? [])].map((name) => matchScore(audio.title, name)),
      );
      if (score > (best?.score ?? 0)) best = { id: lesson.id, score };
    }
    if (!best) moduleAudios.push(audio);
    else if (best.id === lessonId) lessonAudios.push(audio);
  }
  return { lessonAudios, moduleAudios };
}
