/**
 * The note of each lesson lives in its own section of the course `notas.md`,
 * delimited by HTML comments (invisible in Markdown previews):
 *
 *   ### Aula 1                      ← visible heading, written once; the user may edit it
 *   <!-- midoteca:aula:<lessonId> -->
 *   ...lesson note...
 *   <!-- /midoteca:aula:<lessonId> -->
 *
 * Pure rules: no filesystem or database here.
 */
export const lessonSectionStart = (lessonId: string) => `<!-- midoteca:aula:${lessonId} -->`;
export const lessonSectionEnd = (lessonId: string) => `<!-- /midoteca:aula:${lessonId} -->`;

const SECTION = /<!-- midoteca:aula:([^\s>]+) -->\n([\s\S]*?)\n?<!-- \/midoteca:aula:\1 -->/g;

export interface LessonSection {
  lessonId: string;
  /** Heading written above a new section (e.g. the lesson title). */
  heading: string;
  content: string;
}

/** Content of each lesson section (trailing blank lines dropped). */
export function parseLessonSections(markdown: string): Map<string, string> {
  const sections = new Map<string, string>();
  for (const match of markdown.matchAll(SECTION)) {
    sections.set(match[1], normalizeSection(match[2]));
  }
  return sections;
}

/** Same text for sync purposes (ignores trailing whitespace). */
export function sameSectionContent(a: string, b: string): boolean {
  return normalizeSection(a) === normalizeSection(b);
}

/**
 * Writes the lesson section: replaces its content in place when it exists,
 * appends it (with a heading) otherwise; blank content removes the section and
 * its heading.
 */
export function upsertLessonSection(markdown: string, section: LessonSection): string {
  const content = normalizeSection(section.content);
  const start = lessonSectionStart(section.lessonId);
  const end = lessonSectionEnd(section.lessonId);
  const startAt = markdown.indexOf(start);
  const endAt = startAt < 0 ? -1 : markdown.indexOf(end, startAt);

  if (startAt < 0 || endAt < 0) {
    if (!content) return markdown;
    const base = markdown.replace(/\s+$/, '');
    const block = `### ${section.heading}\n${start}\n${content}\n${end}\n`;
    return base ? `${base}\n\n${block}` : block;
  }

  const afterEnd = endAt + end.length;
  if (content) {
    return `${markdown.slice(0, startAt)}${start}\n${content}\n${markdown.slice(endAt)}`;
  }
  // Remove the block, its heading (the line right above) and the blank lines around it.
  const before = markdown.slice(0, startAt).replace(/(^|\n)#{1,6} [^\n]*\n$/, '$1');
  const after = markdown.slice(afterEnd).replace(/^\n+/, '');
  const joined = `${before.replace(/\n+$/, '')}${after ? `\n\n${after}` : '\n'}`;
  return joined === '\n' ? '' : joined;
}

function normalizeSection(value: string): string {
  return value.replace(/\s+$/, '');
}
