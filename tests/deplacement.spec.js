const fs = require('node:fs');
const {test, expect, ready, saved, open, save, GREEN} = require('./commun');
const {image} = require('./outils');

/* Point de l'aperçu, en mm depuis le centre du badge (taille 32/44) */
async function at(app, [x, y]) {
  const b = await app.locator('#view').boundingBox();
  return [b.x + b.width * (.5 + x / 56), b.y + b.height * (.5 + y / 56)];
}
async function drag(app, ...points) {
  await app.mouse.move(...await at(app, points[0]));
  await app.mouse.down();
  for (const p of points.slice(1)) await app.mouse.move(...await at(app, p), {steps: 4});
  await app.mouse.up();
}
const get = (app, ...keys) => app.evaluate(keys => keys.map(k => st[k]), keys);
/* Distance maximale au centre des lettres roses, en part du rayon de la face visible */
const reach = app => app.evaluate(() => {
  const n = 600, ctx = mmContext(newCanvas(n), st.cut);
  drawBadge(ctx);
  const p = ctx.getImageData(0, 0, n, n).data;
  let far = 0;
  for (let i = 0; i < n * n; i++) if (p[4 * i] > 200 && p[4 * i + 1] < 80) far = Math.max(far, Math.hypot(i % n - n / 2, Math.floor(i / n) - n / 2) / n * st.cut);
  return far / (st.face / 2);
});
async function write(app, texts) {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#texts > summary').click();
  await app.locator('#textColor').fill('#ff0080');
  await app.locator('#outline').fill('0');
  for (const id in texts) await app.locator('#' + id).fill(texts[id]);
}

test('texte droit : suit la souris, sans déplacer l\'image, et s\'aimante au milieu', async ({app}) => {
  await write(app, {textMid: 'HH'});
  await expect(app.locator('#textReset')).toBeDisabled();
  await drag(app, [0, 0], [5, -6]);
  let [x, up, ix, iy] = await get(app, 'xMid', 'upMid', 'x', 'y');
  expect(x).toBeCloseTo(5, 1); expect(up).toBeCloseTo(6, 1);
  expect([ix, iy]).toEqual([0, 0]);
  await drag(app, [5, -6], [.3, 4]);
  [x, up] = await get(app, 'xMid', 'upMid');
  expect(x).toBe(0); expect(up).toBeCloseTo(-4, 1);
  await drag(app, [10, -10], [12, -10]);   // hors du texte : c'est l'image qui bouge
  [x, ix] = await get(app, 'xMid', 'x');
  expect(x).toBe(0); expect(ix).toBeCloseTo(2, 1);
});

test('texte droit : s\'arrête au bord de la face visible, sans rétrécir', async ({app}) => {
  await write(app, {textMid: 'Marie'});
  for (const to of [[30, 0], [-20, -20], [3, 25]]) {
    await drag(app, [0, 0], to);
    expect(await reach(app)).toBeLessThan(.94);
    expect(await reach(app)).toBeGreaterThan(.8);
    await expect(app.locator('#textHint')).toBeEmpty();
    await app.locator('#textReset').click();
  }
});

test('textes en arc : tournent et rentrent, chacun de son côté', async ({app}) => {
  await write(app, {textTop: 'HHHH', textBot: 'HHHH'});
  await drag(app, [0, -13], [9.2, -9.2], [13, 0]);   // un quart de tour, sens horaire
  let [top, bottom, inside] = await get(app, 'angTop', 'angBot', 'inTop');
  expect(top).toBeCloseTo(90, 0); expect(bottom).toBe(0); expect(inside).toBe(0);
  await drag(app, [13, 0], [9, 0]);
  [top, inside] = await get(app, 'angTop', 'inTop');
  expect(top).toBeCloseTo(90, 0); expect(inside).toBeCloseTo(4, 1);
  await drag(app, [0, 13], [-9.2, 9.2]);
  [top, bottom] = await get(app, 'angTop', 'angBot');
  expect(bottom).toBeCloseTo(45, 0); expect(top).toBeCloseTo(90, 0);
  expect(await reach(app)).toBeLessThan(.94);
  await app.mouse.dblclick(...await at(app, [9, 0]));   // remet seulement ce texte
  expect(await get(app, 'angTop', 'inTop')).toEqual([0, 0]);
  expect((await get(app, 'angBot'))[0]).toBeCloseTo(45, 0);
});

test('texte seul sur fond uni : se déplace aussi ; le pinceau ne le prend pas', async ({app}) => {
  await app.locator('#texts > summary').click();
  await app.locator('#textMid').fill('HH');
  await drag(app, [0, 0], [4, 0]);
  expect((await get(app, 'xMid'))[0]).toBeCloseTo(4, 1);
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('[data-tool=brush]').click();
  await drag(app, [4, 0], [0, 0]);
  expect((await get(app, 'xMid'))[0]).toBeCloseTo(4, 1);
  await expect(app.locator('#undo')).toBeEnabled();
});

test('positions : gardées en proportion, au rechargement et dans le fichier ; le cadre n\'est pas exporté', async ({app}) => {
  await write(app, {textMid: 'HH', textTop: 'HHHH'});
  await drag(app, [0, 0], [4, 3]);
  await drag(app, [0, -13], [9.2, -9.2]);
  const before = await get(app, 'xMid', 'upMid', 'angTop');
  await app.locator('#face').selectOption('75');
  const big = await get(app, 'xMid', 'upMid', 'angTop');
  expect(big[0]).toBeCloseTo(before[0] * 75 / 32, 4);
  expect(big[1]).toBeCloseTo(before[1] * 75 / 32, 4);
  expect(big[2]).toBe(before[2]);
  await app.locator('#face').selectOption('32');
  expect(await get(app, 'xMid', 'upMid', 'angTop')).toEqual(before);
  await saved(app);
  await app.reload();
  await ready(app);
  expect(await get(app, 'xMid', 'upMid', 'angTop')).toEqual(before);
  const pixels = () => app.evaluate(() => { const c = newCanvas(300); drawBadge(mmContext(c, st.cut)); return c.toDataURL(); });
  const plain = await pixels();
  await app.mouse.move(...await at(app, [4, 3]));
  await expect(app.locator('#view')).toHaveClass(/text/);
  expect(await pixels()).toBe(plain);
  await save(app, '#export');
  await app.locator('#tabSheet').click();
  const file = await save(app, '#saveFile');
  const data = JSON.parse(fs.readFileSync(file.path));
  expect(data.version).toBe(5);
  expect(data.state.items[0].source.xMid).toBeCloseTo(4, 1);
});

test('clic sur un texte : déplie ses réglages et les montre, sans gêner le double-clic', async ({app}) => {
  await write(app, {textMid: 'HH', textBot: 'HHHH'});
  await app.locator('#texts > summary').click();
  await app.evaluate(() => scrollTo(0, 0));
  await expect(app.locator('#textBot')).toBeHidden();
  await app.mouse.click(...await at(app, [12, -12]));   // à côté des textes
  await expect(app.locator('#textBot')).toBeHidden();
  await app.mouse.click(...await at(app, [0, 13]));
  await expect(app.locator('#textBot')).toBeInViewport({ratio: 1});
  await expect(app.locator('.line.chosen #textBot')).toHaveCount(1);
  await expect(app.locator('.line.chosen')).toHaveCount(1);
  await drag(app, [0, 0], [4, 0]);
  await expect(app.locator('.line.chosen #textMid')).toHaveCount(1);
  await app.locator('#texts > summary').click();
  await app.evaluate(() => scrollTo(0, 0));
  await app.mouse.dblclick(...await at(app, [4, 0]));
  expect(await get(app, 'xMid')).toEqual([0]);
  await expect(app.locator('#textMid')).toBeVisible();
});
