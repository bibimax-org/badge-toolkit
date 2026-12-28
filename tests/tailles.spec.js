const fs = require('node:fs');
const {test, expect, URL_APP, ready, open, ring, save, sheet, near, GREEN, PINK} = require('./commun');
const {image, readPng, readPdf} = require('./outils');

const BLUE = [0, 0, 255];
const face = (app, mm) => app.locator('#face').selectOption(String(mm));
async function cut(app, mm) {
  await app.locator('#cutSize').fill(String(mm));
  await app.locator('#cutSize').press('Tab');
}
/* readPng compte pour un PNG de 44 mm : ramène les distances à la vraie largeur */
const png = async (app, mm, points, button = '#export') => {
  const file = await save(app, button);
  return {...await readPng(app, file.path, points.map(p => p * 44 / mm)), path: file.path, name: file.name};
};
const state = app => app.evaluate(() => ({x: st.x, y: st.y, s: st.s, size: st.sizeTop, face: st.face, cut: st.cut}));
/* Aucun badge hors des marges ni trop près d'un autre */
function checkPage({images}, gap, end) {
  for (const [i, a] of images.entries()) {
    expect(Math.min(a.x, 210 - a.x) - a.w / 2).toBeGreaterThan(10.9);
    expect(Math.min(a.y, 297 - a.y) - a.w / 2).toBeGreaterThan(end - .1);
    for (const b of images.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y) - (a.w + b.w) / 2).toBeGreaterThan(gap - .1);
  }
}

test('PNG : bonne taille à 1200 ppp, couronne au bon endroit', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#color').fill('#0000ff');
  await ring(app, 'color');
  for (const [mm, size] of [[25, 35], [58, 70], [75, 86]]) {
    await face(app, mm);
    await expect(app.locator('#cutSize')).toHaveValue(String(size));
    const p = await png(app, size, [mm / 2 - .3, mm / 2 + .3, size / 2 - .3]);
    expect([p.width, p.height, p.dpi]).toEqual([Math.round(size / 25.4 * 1200), Math.round(size / 25.4 * 1200), 1200]);
    expect(p.corner[3]).toBe(0);
    near(p.at[0], [...GREEN, 255]); near(p.at[1], [...BLUE, 255]); near(p.at[2], [...BLUE, 255]);
  }
});

test('changer de taille : même cadrage, découpe toujours couverte, retour exact', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#color').fill('#0000ff');
  const before = await state(app);
  await face(app, 25);   // découpe un peu plus large en proportion : l'image doit encore la remplir
  near((await png(app, 35, [17.3])).at[0], [...GREEN, 255]);
  for (const mm of [75, 44, 32]) await face(app, mm);
  expect(await state(app)).toEqual(before);
  await app.locator('#fill32').click();   // ne couvre pas la découpe : simple proportion
  const small = await state(app);
  await face(app, 58);
  const big = await state(app);
  expect(big.s / small.s).toBeCloseTo(58 / 32, 5);
  expect(big.size / small.size).toBeCloseTo(58 / 32, 5);
  await expect(app.locator('#viewCut')).toHaveText('Découpe 58 / 70 mm');
});

test('découpe : modifiable, bornée, retenue pour la taille', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await face(app, 44);
  await cut(app, 56);
  await face(app, 32);
  await expect(app.locator('#cutSize')).toHaveValue('44');
  await face(app, 44);
  await expect(app.locator('#cutSize')).toHaveValue('56');
  await cut(app, 5);
  await expect(app.locator('#cutSize')).toHaveValue('47');
  await cut(app, 500);
  await expect(app.locator('#cutSize')).toHaveValue('69');
  await cut(app, 56);
  await expect(app.locator('#saved')).toHaveText('Travail enregistré dans ce navigateur');
  await app.reload();
  await ready(app);
  await expect(app.locator('#face')).toHaveValue('44');
  await expect(app.locator('#cutSize')).toHaveValue('56');
  await face(app, 25); await face(app, 44);
  await expect(app.locator('#cutSize')).toHaveValue('56');
});

test('planche : tailles mélangées sur une feuille, puis fichier de sauvegarde', async ({app, browser}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  for (const mm of [75, 32, 25]) { await face(app, mm); await app.locator('#name').fill('b' + mm); await save(app, '#export'); }
  await app.locator('#tabSheet').click();
  await expect(app.locator('#list .name')).toHaveText(['b75', 'b32', 'b25']);
  for (const [i, n] of [2, 6, 5].entries()) await app.locator('#list input[type=number]').nth(i).fill(String(n));
  await expect(app.locator('#total')).toHaveText('13 badges sur 1 page A4');
  const pdf = readPdf((await save(app, '#pdf')).path);
  expect(pdf.pages.length).toBe(1);
  expect(pdf.pages[0].images.map(a => Math.round(a.w)).sort((a, b) => a - b)).toEqual([...Array(5).fill(35), ...Array(6).fill(44), 86, 86]);
  checkPage(pdf.pages[0], 4, 10);

  const buffer = fs.readFileSync((await save(app, '#saveFile')).path);
  expect(JSON.parse(buffer).version).toBe(4);
  const context = await browser.newContext(), other = await context.newPage();
  await other.goto(URL_APP);
  await ready(other);
  await other.locator('#tabSheet').click();
  await other.locator('#openFile').setInputFiles({name: 'x.badges', mimeType: 'application/octet-stream', buffer});
  await other.getByRole('button', {name: 'Modifier : b75', exact: true}).click();
  await expect(other.locator('#face')).toHaveValue('75');
  await expect(other.locator('#cutSize')).toHaveValue('86');
  await context.close();
});

test('planche : quinconce seulement si cela économise une feuille', async ({app}) => {
  await sheet(app, image('vert.png', 400, 400, GREEN));
  const qty = app.locator('#list input[type=number]');
  const rows = page => new Set(page.images.map(a => a.x.toFixed(1))).size;
  await qty.fill('20');
  let pdf = readPdf((await save(app, '#pdf')).path);
  expect([pdf.pages.length, rows(pdf.pages[0])]).toEqual([1, 4]);
  await qty.fill('21');
  pdf = readPdf((await save(app, '#pdf')).path);
  expect(pdf.pages.length).toBe(1);
  expect(rows(pdf.pages[0])).toBeGreaterThan(4);
  checkPage(pdf.pages[0], 4, 10);
  await qty.fill('40');
  pdf = readPdf((await save(app, '#pdf')).path);
  expect(pdf.pages.map(p => [p.images.length, rows(p)])).toEqual([[20, 4], [20, 4]]);
});

test('PNG existant : sa taille est reconnue', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await face(app, 58);
  const {path} = await save(app, '#export');
  await face(app, 32);
  await app.locator('#tabSheet').click();
  await app.locator('#add').setInputFiles([{name: 'grand.png', mimeType: 'image/png', buffer: fs.readFileSync(path)}, image('autre.png', 400, 400, PINK)]);
  await expect(app.locator('#list .name')).toHaveText(['badge vert', 'grand', 'autre']);
  expect(await app.evaluate(() => items.map(it => [it.source.face, it.source.cut]))).toEqual([[58, 70], [58, 70], [32, 44]]);
});

test('texte : reste dans la face visible à toutes les tailles', async ({app}) => {
  await app.locator('#texts > summary').click();
  await app.locator('#textTop').fill('ÉQUIPE BADGES');
  await app.locator('#textColor').fill('#ff0080');
  await app.locator('#outline').fill('0');
  for (const mm of [25, 75]) {
    await face(app, mm);
    const far = await app.evaluate(() => {
      const n = 600, d = mmContext(newCanvas(n), st.cut);
      drawBadge(d);
      const p = d.getImageData(0, 0, n, n).data;
      let far = 0;
      for (let i = 0; i < n * n; i++) if (p[4 * i] > 200 && p[4 * i + 1] < 80) far = Math.max(far, Math.hypot(i % n - n / 2, Math.floor(i / n) - n / 2) / n * st.cut);
      return far / (st.face / 2);
    });
    expect(far).toBeGreaterThan(.85);
    expect(far).toBeLessThan(.95);
  }
});
