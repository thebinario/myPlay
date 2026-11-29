// @ts-check
/* global window, document -- usados apenas dentro de page.evaluate (renderer) */
/**
 * E2E do caderno da aula com mídia local real no Electron (AGENTS.md §4).
 *
 * 1. O vídeo da aula (servido por midoteca-media:// com crossOrigin) reproduz.
 * 2. "Salvar captura na pasta do curso" grava um PNG válido em
 *    `<curso>/capturas/` e referencia a imagem na nota da aula (salva no núcleo).
 * 3. "Copiar captura" coloca a imagem na área de transferência do sistema.
 * 4. O caderno mostra o histórico com a nota de outra aula.
 * 5. A aba PDFs abre o PDF do módulo dentro do caderno, com a aula ao lado; uma
 *    marcação feita ali é salva no núcleo e o arquivo PDF não muda.
 *
 * Pré-requisitos: `npm run desktop:core`, `npm run build` e `npm run desktop:rebuild`.
 * O vídeo de `public/media/videos` é COPIADO para uma biblioteca temporária.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE_VIDEO = path.join(ROOT, 'public', 'media', 'videos', 'big-buck-bunny.mp4');
const FIXTURE_PDF = path.join(ROOT, 'public', 'media', 'docs', 'think-python.pdf');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function assert(condition, message) {
  if (!condition) throw new Error(`E2E falhou: ${message}`);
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

async function main() {
  assert(fs.existsSync(FIXTURE_VIDEO), `vídeo de teste ausente: ${FIXTURE_VIDEO}`);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'midoteca-e2e-capture-'));
  const dataDir = path.join(base, 'data');
  const library = path.join(base, 'library');
  const courseDir = path.join(library, 'Curso Captura');
  const moduleDir = path.join(courseDir, 'Modulo 1');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(moduleDir, { recursive: true });
  fs.copyFileSync(FIXTURE_VIDEO, path.join(moduleDir, '01 - Primeira.mp4'));
  fs.copyFileSync(FIXTURE_VIDEO, path.join(moduleDir, '02 - Segunda.mp4'));
  const pdfPath = path.join(moduleDir, 'Exercicios.pdf');
  fs.copyFileSync(FIXTURE_PDF, pdfPath);
  const pdfBefore = fs.readFileSync(pdfPath);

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
    const first = lessons.find((l) => /Primeira/.test(l.title));
    const second = lessons.find((l) => /Segunda/.test(l.title));
    assert(first && second, 'aulas não catalogadas');
    await invoke(page, 'notebook.lessonNotes.save', {
      lessonId: first.id,
      markdown: 'Nota da primeira aula',
    });
    await invoke(page, 'progress.savePlayback', { lessonId: second.id, positionMs: 1_000 });
    await page.reload();

    const skip = page.getByRole('button', { name: 'Configurar depois' });
    if (await skip.isVisible({ timeout: 3_000 }).catch(() => false)) await skip.click();
    await page.getByRole('button', { name: 'Início', exact: true }).click();
    await page.getByTestId(`home-course-${courseId}`).click({ timeout: 30_000 });
    await page.getByLabel(`Assistir aula ${second.title}`).click();

    // 1. O vídeo com crossOrigin carrega e reproduz pelo protocolo de mídia.
    await page.evaluate(() => {
      const video = /** @type {HTMLVideoElement} */ (
        document.querySelector('[data-testid="player-video"]')
      );
      video.muted = true;
      void video.play();
    });
    await waitFor(
      page,
      () =>
        page.evaluate(() => {
          const video = /** @type {HTMLVideoElement | null} */ (
            document.querySelector('[data-testid="player-video"]')
          );
          return !!video && video.crossOrigin === 'anonymous' && video.currentTime > 1;
        }),
      30_000,
      'reprodução do vídeo com crossOrigin',
    );
    console.log('✓ vídeo reproduz com crossOrigin="anonymous"');

    // 2. Captura salva em capturas/ e referenciada na nota.
    await page.getByRole('textbox', { name: 'Anotações da aula' }).waitFor();
    await page.getByRole('button', { name: 'Salvar captura na pasta do curso' }).click();
    await page.getByText(/Captura salva em capturas\//).waitFor({ timeout: 15_000 });
    const captures = fs.readdirSync(path.join(courseDir, 'capturas'));
    assert(captures.length === 1, `esperava 1 captura, achou ${captures.join(', ')}`);
    const png = fs.readFileSync(path.join(courseDir, 'capturas', captures[0]));
    assert(png.subarray(0, 8).equals(PNG_SIGNATURE), 'a captura não é um PNG');
    assert(png.length > 5_000, `captura pequena demais (${png.length} bytes)`);
    const note = await waitFor(
      page,
      async () => {
        const saved = await invoke(page, 'notebook.lessonNotes.get', { lessonId: second.id });
        return saved.markdown.includes('![Captura') ? saved : null;
      },
      10_000,
      'nota da aula com a captura',
    );
    console.log(
      '✓ captura salva',
      captures[0],
      `${png.length} bytes`,
      JSON.stringify(note.markdown),
    );

    // A imagem da nota aparece na pré-visualização (servida pelo protocolo).
    await page.getByRole('button', { name: 'Visualizar' }).click();
    await waitFor(
      page,
      () =>
        page.evaluate(() => {
          const img = /** @type {HTMLImageElement | null} */ (
            document.querySelector('.notebook-markdown img')
          );
          return !!img && img.complete && img.naturalWidth > 0;
        }),
      10_000,
      'imagem da captura na pré-visualização',
    );
    console.log('✓ captura aparece na pré-visualização da nota');

    // 3. Copiar para a área de transferência.
    await app.evaluate(({ clipboard }) => clipboard.clear());
    await page.getByRole('button', { name: 'Copiar captura' }).click();
    await page
      .getByText('Captura copiada para a área de transferência')
      .waitFor({ timeout: 10_000 })
      .catch(async (error) => {
        const alert = await page.getByRole('alert').allTextContents();
        const status = await page.getByRole('status').allTextContents();
        throw new Error(
          `${error.message}\nalert=${JSON.stringify(alert)} status=${JSON.stringify(status)}`,
        );
      });
    // Electron 44: API assíncrona do clipboard (W3C ClipboardItem).
    const copied = await app.evaluate(async ({ clipboard }) => {
      const [item] = await clipboard.read();
      if (!item || !item.types.includes('image/png')) return 0;
      return (await item.getType('image/png')).size;
    });
    assert(copied > 5_000, `área de transferência sem a imagem (${copied} bytes)`);
    console.log('✓ captura copiada para a área de transferência', `${copied} bytes`);

    // 3b. Nota da aula ↔ seção da aula no notas.md (Notas › Curso).
    await page.getByRole('button', { name: 'Esta aula' }).click();
    // O passo anterior deixou a nota na pré-visualização.
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const lessonEditor = page.getByRole('textbox', { name: 'Anotações da aula' });
    await lessonEditor.fill('Digitado na aula');
    // Troca logo, antes do salvamento automático: o rascunho não pode se perder.
    await page.getByRole('button', { name: 'Curso', exact: true }).click();
    const courseEditor = page.getByRole('textbox', { name: 'Notas em Markdown' });
    await waitFor(
      page,
      async () => (await courseEditor.inputValue()).includes('Digitado na aula'),
      10_000,
      'nota da aula refletida no notas.md',
    );
    const notasMd = path.join(courseDir, 'notas.md');
    assert(
      fs.readFileSync(notasMd, 'utf8').includes(`### ${second.title}`),
      'notas.md sem a seção da aula',
    );
    // Na pré-visualização do curso, os marcadores das seções ficam ocultos.
    await page.getByRole('button', { name: 'Visualizar' }).click();
    await page.locator('.notebook-markdown').getByRole('heading', { name: second.title }).waitFor();
    const previewText = await page.locator('.notebook-markdown').textContent();
    assert(!previewText?.includes('midoteca:aula'), 'marcadores visíveis na pré-visualização');
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await courseEditor.fill(
      (await courseEditor.inputValue()).replace('Digitado na aula', 'Editado no curso'),
    );
    await page.getByRole('button', { name: 'Esta aula' }).click();
    await waitFor(
      page,
      async () => (await lessonEditor.inputValue()) === 'Editado no curso',
      10_000,
      'seção editada no notas.md refletida na nota da aula',
    );
    console.log('✓ nota da aula e seção da aula no notas.md refletem uma à outra');

    // 4. Histórico com a nota da outra aula.
    await page.getByRole('button', { name: 'Histórico' }).click();
    await page.getByText('Nota da primeira aula').waitFor();
    console.log('✓ histórico mostra a nota da outra aula');

    // 5. PDF do módulo aberto no caderno, ao lado da aula.
    await page.getByRole('tab', { name: 'PDFs' }).click();
    await page.getByRole('button', { name: /^Abrir Exercicios/ }).click();
    const panel = page.getByRole('tabpanel');
    await panel.getByTestId('pdf-page-canvas').locator('canvas').waitFor({ timeout: 30_000 });
    assert(await page.getByTestId('player-video').isVisible(), 'a aula sumiu ao abrir o PDF');
    await panel.getByRole('button', { name: 'Marcar' }).click();
    const layer = panel.getByTestId('pdf-annotation-layer');
    const box = await layer.boundingBox();
    assert(box && box.width > 100, 'camada de anotação sem tamanho');
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.15, { steps: 5 });
    await page.mouse.up();
    await panel.getByLabel('Marcação').waitFor();
    const [pdf] = await invoke(page, 'documents.list');
    const saved = await waitFor(
      page,
      async () => {
        const list = await invoke(page, 'documents.annotations.list', { documentId: pdf.id });
        return list.length ? list : null;
      },
      10_000,
      'marcação salva no núcleo',
    );
    // Opcional: MIDOTECA_E2E_SCREENSHOT=<arquivo.png> salva a tela (aula + PDF).
    if (process.env.MIDOTECA_E2E_SCREENSHOT) {
      await page.screenshot({ path: process.env.MIDOTECA_E2E_SCREENSHOT });
    }
    // Responsivo: a página cabe no leitor, expandido ou recolhido, e o acompanha.
    const fit = () =>
      page.evaluate(() => {
        const viewport = /** @type {HTMLElement} */ (
          document.querySelector('[role="tabpanel"] [data-testid="pdf-viewport"]')
        );
        const sheet = /** @type {HTMLElement} */ (
          viewport.querySelector('[data-testid="pdf-page-canvas"]')
        );
        return {
          overflow: viewport.scrollWidth - viewport.clientWidth,
          page: sheet.getBoundingClientRect().width,
          viewport: viewport.clientWidth,
        };
      });
    const expandedFit = await fit();
    assert(
      expandedFit.overflow <= 1,
      `PDF transborda o caderno expandido: ${JSON.stringify(expandedFit)}`,
    );
    await page.getByRole('button', { name: 'Expandir o caderno' }).click();
    const collapsedFit = await waitFor(
      page,
      async () => {
        const current = await fit();
        // Espera a transição de largura terminar (caderno e página animam).
        return current.page < expandedFit.page - 50 && current.overflow <= 1 ? current : null;
      },
      5_000,
      'página acompanhar o caderno recolhido',
    );
    assert(
      collapsedFit.overflow <= 1,
      `PDF transborda o caderno recolhido: ${JSON.stringify(collapsedFit)}`,
    );
    console.log('✓ PDF responsivo', { expandido: expandedFit, recolhido: collapsedFit });
    if (process.env.MIDOTECA_E2E_SCREENSHOT) {
      await page.waitForTimeout(500);
      await page.screenshot({
        path: process.env.MIDOTECA_E2E_SCREENSHOT.replace(/\.png$/, '-recolhido.png'),
      });
    }
    assert(saved[0].kind === 'highlight', 'a anotação salva não é uma marcação');
    assert(fs.readFileSync(pdfPath).equals(pdfBefore), 'o arquivo PDF foi alterado');
    console.log(
      '✓ PDF aberto no caderno ao lado da aula; marcação salva e PDF intacto',
      saved[0].data,
    );
  } finally {
    await app.close();
    fs.rmSync(base, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
