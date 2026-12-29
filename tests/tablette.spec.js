const {test: base, expect, open, save, sheet, near, GREEN, PINK} = require('./commun');
const {image, readPng, readPdf} = require('./outils');

/* Vrais événements tactiles, par le protocole de Chrome */
const test = base.extend({
  touch: async ({app}, use) => {
    const cdp = await app.context().newCDPSession(app);
    await use(async (type, ...points) => {
      const b = await app.locator('#view').boundingBox();
      await cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points.map(([x, y, id]) => ({x: b.x + b.width * (.5 + x / 56), y: b.y + b.height * (.5 + y / 56), id}))});
    });
  },
});
test.skip(({browserName}) => browserName !== 'chromium', 'émulation tactile : Chrome seulement');
test.use({viewport: {width: 1024, height: 768}, hasTouch: true, isMobile: true});

const state = app => app.evaluate(() => ({x: st.x, y: st.y, s: st.s, edit: !!st.edit, undos: undos.length}));
async function pinch(touch) {
  await touch('touchStart', [-5, 0, 0]);
  await touch('touchStart', [-5, 0, 0], [5, 0, 1]);
  for (const d of [6, 8, 10]) await touch('touchMove', [-d, 0, 0], [d, 0, 1]);
}

test('un doigt déplace, deux doigts zooment sur place', async ({app, touch}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  const before = await state(app);
  await touch('touchStart', [0, 0, 0]);
  await touch('touchMove', [4, 0, 0]);
  await touch('touchEnd');
  expect((await state(app)).x).toBeCloseTo(4, 0);
  await app.locator('#center').click();
  await pinch(touch);
  await touch('touchEnd', [10, 0, 1]);   // un doigt levé : l'autre ne fait plus rien
  await touch('touchMove', [20, 9, 1]);
  await touch('touchEnd');
  const after = await state(app);
  expect(after.s / before.s).toBeCloseTo(2, 1);
  expect(Math.abs(after.x)).toBeLessThan(.3);
  expect(Math.abs(after.y)).toBeLessThan(.3);
});

test('pinceau et baguette : un pincement ne laisse aucune trace', async ({app, touch}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  for (const tool of ['brush', 'wand']) {
    await app.locator(`[data-tool=${tool}]`).click();
    const {s} = await state(app);
    await pinch(touch);
    await touch('touchEnd');
    const after = await state(app);
    expect(after).toMatchObject({edit: false, undos: 0});
    expect(after.s).toBeGreaterThan(s * 1.5);
  }
  await touch('touchStart', [0, 0, 0]);   // un seul doigt : la baguette efface
  await touch('touchEnd');
  expect(await state(app)).toMatchObject({edit: true, undos: 1});
  await app.locator('[data-tool=brush]').click();
  await touch('touchStart', [0, 0, 0]);
  await touch('touchMove', [5, 0, 0]);
  await touch('touchEnd');
  expect((await state(app)).undos).toBe(2);
});

test('stylet : la main posée est ignorée', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('[data-tool=brush]').click();
  const got = await app.evaluate(() => {
    const r = view.getBoundingClientRect(), out = [];
    view.setPointerCapture = () => {};   // pointeurs simulés
    const send = (type, pointerType, pointerId, dx) => view.dispatchEvent(new PointerEvent(type, {pointerType, pointerId, clientX: r.x + r.width / 2 + dx, clientY: r.y + r.height / 2}));
    send('pointerdown', 'touch', 11, 80); send('pointerdown', 'pen', 12, 0);
    send('pointermove', 'touch', 11, 90); send('pointermove', 'pen', 12, 20);
    send('pointerdown', 'touch', 13, 60); send('pointermove', 'touch', 13, 70);
    out.push(pinching, stroke && Math.round(stroke.last[0]));
    send('pointerup', 'touch', 13, 70); out.push(!!stroke);
    send('pointerup', 'pen', 12, 20); out.push(!!stroke, undos.length);
    return out;
  });
  expect(got[0]).toBe(false);
  expect(Math.abs(got[1] - 330)).toBeLessThan(10);
  expect(got.slice(2)).toEqual([true, false, 1]);
});

test('sans ctx.filter (Safari) : luminosité, contraste et saturation identiques', async ({app, browser}) => {
  const page = await browser.newPage();
  await page.addInitScript(() => delete CanvasRenderingContext2D.prototype.filter);
  await page.goto(app.url());
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  const result = [];
  for (const p of [app, page]) {
    await open(p, image('couleurs.png', 600, 600, x => x < 300 ? [200, 90, 40] : [40, 120, 210]));
    await p.evaluate(() => { for (const [id, v] of [['light', 20], ['contrast', 30], ['satur', -40]]) { $(id).value = v; $(id).oninput({target: $(id)}); } });
    result.push((await readPng(p, (await save(p, '#export')).path, [-8, 8])).at);
  }
  expect(await page.evaluate(() => HAS_FILTER)).toBe(false);
  near(result[1][0], result[0][0]); near(result[1][1], result[0][1]);
  expect(Math.abs(result[1][0][2] - 40)).toBeGreaterThan(5);   // les réglages agissent vraiment
  await page.close();
});

test('cibles de 44 px, textes adaptés, rien ne déborde', async ({app}) => {
  await expect(app.locator('#choose')).toBeVisible();
  await expect(app.getByText('Ctrl+V').first()).toBeHidden();
  await expect(app.getByText('deux doigts pour zoomer')).toBeVisible();
  await app.evaluate(() => { for (const d of document.querySelectorAll('#edit details')) d.open = true; });
  await sheet(app, image('un.png', 100, 100, GREEN));
  for (const tab of ['#tabEdit', '#tabSheet']) {
    await app.locator(tab).click();
    const small = await app.evaluate(() => [...document.querySelectorAll('main button, main select, main summary, main .file, main label.check, main input[type=range], header button')]
      .filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.textContent));
    expect(small).toEqual([]);
    expect(await app.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('portrait : l\'aperçu reste visible quand les réglages défilent', async ({app}) => {
  await app.setViewportSize({width: 768, height: 1024});
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#export').scrollIntoViewIfNeeded();
  await app.evaluate(() => scrollTo(0, 700));
  const b = await app.locator('#view').boundingBox();
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThan(500);
});

test('partage du PDF : fichier joint, annulation muette, téléchargement en secours', async ({browser}) => {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async data => { window.shared = data; if (window.fail) throw new DOMException('non', window.fail); };
  });
  await page.goto(require('./commun').URL_APP);
  await expect(page.locator('main')).not.toHaveAttribute('inert');
  await page.locator('#tabSheet').click();
  await expect(page.locator('#share')).toBeDisabled();
  await sheet(page, image('un.png', 100, 100, PINK));
  await page.locator('#share').click();
  await expect.poll(() => page.evaluate(() => window.shared && [shared.files[0].name, shared.files[0].type, shared.files[0].size > 1000])).toEqual(['planche badges.pdf', 'application/pdf', true]);
  await page.evaluate(() => { window.fail = 'AbortError'; });
  await page.locator('#share').click();
  await expect(page.locator('#toast')).toBeEmpty();
  await page.evaluate(() => { window.fail = 'NotAllowedError'; });
  expect(readPdf((await save(page, '#share')).path).pages).toHaveLength(1);
  await expect(page.locator('#toast')).toContainText('téléchargé');
  await page.close();
});
