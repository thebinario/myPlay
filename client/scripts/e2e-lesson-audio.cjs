// @ts-check
/* global window, document -- usados apenas dentro de page.evaluate (renderer) */
/**
 * E2E dos áudios do módulo abaixo da aula, com mídia local real no Electron
 * (AGENTS.md §4).
 *
 * 1. O áudio com o nome da aula aparece abaixo do vídeo, selecionado; o áudio
 *    geral do módulo aparece ao lado. Áudio não vira aula.
 * 2. O áudio toca pelo protocolo midoteca-media:// (WAV real).
 * 3. Repetindo, cada volta completa é contada e persistida no núcleo.
 * 4. Depois de recarregar, o contador mostrado vem do núcleo.
 * 5. A transcrição aparece abaixo (ou o estado da transcrição local) e o
 *    arquivo de áudio não é alterado.
 *
 * Pré-requisitos: `npm run desktop:core`, `npm run build` e `npm run desktop:rebuild`.
 * `MIDOTECA_E2E_SCREENSHOT=<png>` salva uma captura da tela do player.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE_VIDEO = path.join(ROOT, 'public', 'media', 'videos', 'big-buck-bunny.mp4');

function assert(condition, message) {
  if (!condition) throw new Error(`E2E falhou: ${message}`);
}

/** WAV PCM mono 16-bit com um tom suave (áudio real, sem depender do ffmpeg). */
function writeWav(file, seconds, frequency) {
  const rate = 8000;
  const samples = Math.round(seconds * rate);
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    const t = i / rate;
    const envelope = Math.min(1, t * 8, (seconds - t) * 8);
    data.writeInt16LE(
      Math.round(Math.sin(2 * Math.PI * frequency * t) * 0.2 * envelope * 32767),
      i * 2,
    );
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([header, data]));
}

/** @param {import('playwright').Page} page */
async function invoke(page, method, params) {
  return page.evaluate(
    ([m, p]) => /** @type {any} */ (window).midoteca.invoke(m, p),
    /** @type {const} */ ([method, params ?? {}]),
  );
}

/** @param {import('playwright').Page} page */
async function waitFor(page, predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await predicate();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`E2E: tempo esgotado aguardando ${label}`);
    await page.waitForTimeout(300);
  }
}

/** @param {import('playwright').Page} page */
async function openLesson(page, courseId, lessonTitle) {
  const skip = page.getByRole('button', { name: 'Configurar depois' });
  if (await skip.isVisible({ timeout: 3_000 }).catch(() => false)) await skip.click();
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByTestId(`home-course-${courseId}`).click({ timeout: 30_000 });
  await page.getByLabel(`Assistir aula ${lessonTitle}`).click();
}

async function main() {
  assert(fs.existsSync(FIXTURE_VIDEO), `vídeo de teste ausente: ${FIXTURE_VIDEO}`);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'midoteca-e2e-audio-'));
  const dataDir = path.join(base, 'data');
  const library = path.join(base, 'library');
  const moduleDir = path.join(library, 'Curso Audio', 'Modulo 1');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(moduleDir, 'Audios'), { recursive: true });
  fs.copyFileSync(FIXTURE_VIDEO, path.join(moduleDir, '01 - Primeira.mp4'));
  fs.copyFileSync(FIXTURE_VIDEO, path.join(moduleDir, '02 - Segunda.mp4'));
  const lessonAudio = path.join(moduleDir, 'Audios', 'Primeira.wav');
  writeWav(lessonAudio, 1.5, 440);
  writeWav(path.join(moduleDir, 'Resumo do modulo.wav'), 2, 330);
  const audioBefore = fs.readFileSync(lessonAudio);

  const app = await electron.launch({
    args: [path.join(ROOT, 'electron', 'main.cjs')],
    env: { ...process.env, MIDOTECA_DATA_DIR: dataDir, MIDOTECA_DEV_URL: '' },
  });
  try {
    const page = await app.firstWindow();
    page.on('console', (msg) => msg.type() === 'error' && console.error('[renderer]', msg.text()));
    await page.waitForFunction(() => 'midoteca' in window);

    await invoke(page, 'settings.set', { key: 'onboarding_completed', value: true });
    const source = await invoke(page, 'sources.add', { rootPath: library });
    await invoke(page, 'indexing.scan', { sourceId: source.id });
    const courses = await invoke(page, 'catalog.listCourses', { sourceId: source.id });
    const courseId = courses.items[0].id;
    const tree = await invoke(page, 'catalog.getCourseTree', { courseId });
    const lessons = tree.modules.flatMap((m) => m.lessons);
    assert(lessons.length === 2, `áudios viraram aulas: ${lessons.map((l) => l.title).join(', ')}`);
    const first = lessons.find((l) => /Primeira/.test(l.title));
    assert(first, 'aula "Primeira" não catalogada');
    // O Início mostra os cursos em andamento.
    await invoke(page, 'progress.savePlayback', { lessonId: first.id, positionMs: 1_000 });
    await page.reload();
    await openLesson(page, courseId, first.title);

    // 1. Abaixo do vídeo: o áudio da aula selecionado e o geral do módulo.
    const section = page.getByRole('region', { name: 'Áudios da aula' });
    await section.waitFor({ timeout: 20_000 });
    assert(
      (await section.getByRole('button', { name: 'Primeira' }).getAttribute('aria-pressed')) ===
        'true',
      'o áudio com o nome da aula não veio selecionado',
    );
    await section.getByRole('button', { name: 'Resumo do modulo' }).waitFor();
    const below = await page.evaluate(() => {
      const video = document.querySelector('[data-testid="player-video"]');
      const panel = document.querySelector('section[aria-label="Áudios da aula"]');
      if (!video || !panel) return false;
      return video.getBoundingClientRect().bottom <= panel.getBoundingClientRect().top + 1;
    });
    assert(below, 'a seção de áudios não está abaixo do vídeo');
    console.log('✓ áudio da aula abaixo do vídeo, com o áudio geral do módulo ao lado');

    // 2 + 3. Toca o WAV real repetindo; cada volta é contada no núcleo.
    await section.getByRole('button', { name: 'Repetir áudio' }).click();
    await page.evaluate(() => {
      const audio = /** @type {HTMLAudioElement} */ (
        document.querySelector('[data-testid="lesson-audio"]')
      );
      audio.muted = true;
      void audio.play();
    });
    const src = await page.getAttribute('[data-testid="lesson-audio"]', 'src');
    assert(src?.startsWith('midoteca-media://'), `áudio fora do protocolo de mídia: ${src}`);
    await section.getByText('Ouvido 2 vezes').waitFor({ timeout: 20_000 });
    const listed = await invoke(page, 'audio.lesson.list', { lessonId: first.id });
    const played = listed.lessonAudios[0];
    assert(played.playCount >= 2, `contador no núcleo: ${played.playCount}`);
    const stillPlaying = await page.evaluate(() => {
      const audio = /** @type {HTMLAudioElement} */ (
        document.querySelector('[data-testid="lesson-audio"]')
      );
      return !audio.paused;
    });
    assert(stillPlaying, 'repetindo, o áudio deveria continuar tocando');
    console.log(`✓ áudio real toca repetindo; voltas contadas no núcleo (${played.playCount})`);

    if (process.env.MIDOTECA_E2E_SCREENSHOT) {
      await page.screenshot({ path: process.env.MIDOTECA_E2E_SCREENSHOT });
    }

    // 4. Para de repetir e recarrega: o contador mostrado vem do núcleo.
    await section.getByRole('button', { name: 'Repetir áudio' }).click();
    await page.evaluate(() => {
      const audio = /** @type {HTMLAudioElement} */ (
        document.querySelector('[data-testid="lesson-audio"]')
      );
      audio.pause();
    });
    await page.waitForTimeout(500);
    const persisted = (await invoke(page, 'audio.lesson.list', { lessonId: first.id }))
      .lessonAudios[0].playCount;
    await page.reload();
    await openLesson(page, courseId, first.title);
    const expected = persisted === 1 ? 'Ouvido 1 vez' : `Ouvido ${persisted} vezes`;
    await page
      .getByRole('region', { name: 'Áudios da aula' })
      .getByTestId('audio-play-count')
      .filter({ hasText: expected })
      .waitFor({ timeout: 20_000 });
    console.log(`✓ contador persistido e mostrado depois de recarregar (${expected})`);

    // 5. Transcrição (ou seu estado) abaixo do áudio; arquivo intacto.
    const transcriptState = await waitFor(
      page,
      () =>
        page.evaluate(() => {
          const panel = document.querySelector('section[aria-label="Áudios da aula"]');
          const text = panel?.textContent ?? '';
          if (panel?.querySelector('ol[aria-label="Transcrição do áudio"]')) return 'frases';
          if (
            /fila da transcrição|Transcrevendo|Não foi possível transcrever|Nenhuma fala/.test(text)
          )
            return text.match(
              /fila da transcrição|Transcrevendo|Não foi possível transcrever|Nenhuma fala/,
            )?.[0];
          return null;
        }),
      15_000,
      'estado da transcrição',
    );
    assert(fs.readFileSync(lessonAudio).equals(audioBefore), 'o arquivo de áudio foi alterado');
    console.log(`✓ transcrição abaixo do áudio (${transcriptState}); arquivo de áudio intacto`);
  } finally {
    await app.close();
    fs.rmSync(base, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
