const fs = require('node:fs');
const {test, expect, URL_APP, ready, saved, open, ring, save, near, GREEN, PINK} = require('./commun');
const {image, readPng} = require('./outils');

const WHITE = [255, 255, 255], BLUE = [0, 0, 255], RED = [255, 0, 0];
const setRange = (app, id, value) => app.locator('#' + id).fill(String(value));
const colors = async (app, points, button = '#export') => (await readPng(app, (await save(app, button)).path, points)).at;
const showTexts = app => app.locator('#texts summary').click();

/* Zone occupée par une couleur dans le PNG exporté : bornes en mm, distances au centre et angles (0° = en haut) */
async function zone(app, path, [r, g, b]) {
  return app.evaluate(async ([b64, r, g, b]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const n = 880, c = Object.assign(document.createElement('canvas'), {width: n, height: n}), ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, n, n);
    const d = ctx.getImageData(0, 0, n, n).data, z = {n: 0, x0: 99, x1: -99, y0: 99, y1: -99, r0: 99, r1: 0, a0: 999, a1: -999};
    for (let i = 0; i < n * n; i++) {
      if (Math.abs(d[4 * i] - r) + Math.abs(d[4 * i + 1] - g) + Math.abs(d[4 * i + 2] - b) > 60) continue;
      const x = (i % n + .5) / 20 - 22, y = (Math.floor(i / n) + .5) / 20 - 22, dist = Math.hypot(x, y), a = Math.atan2(x, -y) * 180 / Math.PI;
      z.n++;
      z.x0 = Math.min(z.x0, x); z.x1 = Math.max(z.x1, x); z.y0 = Math.min(z.y0, y); z.y1 = Math.max(z.y1, y);
      z.r0 = Math.min(z.r0, dist); z.r1 = Math.max(z.r1, dist); z.a0 = Math.min(z.a0, a); z.a1 = Math.max(z.a1, a);
    }
    return z;
  }, [fs.readFileSync(path).toString('base64'), r, g, b]);
}
async function start(app) {
  await open(app, image('vert.png', 600, 600, GREEN));
  await showTexts(app);
  await app.locator('#textColor').fill('#ff0080');
  await setRange(app, 'outline', 0);
}

/* ---------- Rotation ---------- */
/* Quatre quarts : haut gauche vert, haut droit rose, bas droit bleu, bas gauche blanc */
const quarters = image('quarts.png', 600, 600, (x, y) => y < 300 ? (x < 300 ? GREEN : PINK) : (x < 300 ? WHITE : BLUE));
const CORNERS = [[-8, -8], [8, -8], [8, 8], [-8, 8]];
const check = (got, ...want) => want.forEach((w, i) => near(got[i], [...w, 255]));

test('rotation : sens horaire, bouton 90°, remise à droit', async ({app}) => {
  await open(app, quarters);
  await expect(app.locator('#straight')).toBeDisabled();
  await app.locator('#turn').click();
  check(await colors(app, CORNERS), WHITE, GREEN, PINK, BLUE);
  for (let i = 0; i < 2; i++) await app.locator('#turn').click();
  await expect(app.locator('#rot')).toHaveValue('-90');
  check(await colors(app, CORNERS), PINK, BLUE, WHITE, GREEN);
  await app.locator('#straight').click();
  check(await colors(app, CORNERS), GREEN, PINK, BLUE, WHITE);
  await setRange(app, 'rot', 45);   // les coins passent en haut, à droite, en bas, à gauche
  check(await colors(app, [[0, -10], [10, 0], [0, 10], [-10, 0]]), GREEN, PINK, BLUE, WHITE);
});

test('rotation : autour du centre du badge, même si l\'image est décalée', async ({app}) => {
  await open(app, quarters);
  for (let i = 0; i < 3; i++) await app.locator('#view').press('Shift+ArrowRight');   // image 6 mm à droite
  await app.locator('#turn').click();                                                 // donc 6 mm en bas
  check(await colors(app, [[-3, 3], [3, 3], [3, 9], [-3, 9]]), WHITE, GREEN, PINK, BLUE);
});

test('rotation : pipette, pinceau et bords étirés suivent', async ({app}) => {
  await open(app, quarters);
  await app.locator('#turn').click();
  const box = await app.locator('#view').boundingBox();
  const at = (x, y) => [box.x + box.width * (.5 + x / 56), box.y + box.height * (.5 + y / 56)];
  await app.locator('#pick').click();
  await app.mouse.click(...at(8, 8));
  await expect(app.locator('#color')).toHaveValue('#ff0080');
  await app.locator('[data-tool=brush]').click();
  await app.locator('#paintColor').fill('#ff0000');
  await setRange(app, 'size', 4);
  await setRange(app, 'soft', 0);
  await app.mouse.click(...at(8, -6));
  check(await colors(app, [[8, -6], [8, -9], [6, 8]]), RED, GREEN, PINK);
  // Image étroite tournée de 30° : la couronne prolonge ses couleurs, pas la couleur de fond
  await open(app, image('bande.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await ring(app, 'stretch');
  await setRange(app, 'rot', 30);
  for (const c of await colors(app, [[18, 0], [0, 18], [-14, -14], [14, -14]])) near(c, [...GREEN, 255]);
});

/* ---------- Texte ---------- */
test('texte en arc : en haut et en bas, centré, entier dans la face visible', async ({app}) => {
  await start(app);
  for (const [id, middle] of [['textTop', 0], ['textBot', 180]]) {
    await app.locator('#' + id).fill('HHHHHHHHHH');
    const z = await zone(app, (await save(app, '#export')).path, PINK);
    expect(z.n).toBeGreaterThan(500);
    expect(z.r1).toBeLessThan(15);           // face visible : 16 mm
    expect(z.r1).toBeGreaterThan(14);
    expect(z.r0).toBeGreaterThan(11);        // lettres le long du bord
    expect(Math.abs(z.x0 + z.x1)).toBeLessThan(.3);
    if (middle) expect(z.y1).toBeGreaterThan(14); else expect(z.y0).toBeLessThan(-14);
    await app.locator('#' + id).fill('');
  }
});

test('texte en arc : lu de gauche à droite, en haut comme en bas', async ({app}) => {
  await start(app);
  for (const id of ['textTop', 'textBot']) {   // la lettre pleine est la dernière : à droite
    await app.locator('#' + id).fill('.......M');
    const z = await zone(app, (await save(app, '#export')).path, PINK);
    const half = await app.evaluate(k => textLayout(k).chars.at(-1).a, id.slice(4));
    expect(id === 'textTop' ? half : -half).toBeGreaterThan(0);
    expect(z.x1).toBeGreaterThan(0);
    await app.locator('#' + id).fill('');
  }
});

test('texte droit : hauteur réglable, et réduit quand il est trop long', async ({app}) => {
  await start(app);
  await app.locator('#textMid').fill('HH');
  let z = await zone(app, (await save(app, '#export')).path, PINK);
  expect(Math.abs(z.x0 + z.x1)).toBeLessThan(.3);
  expect(Math.abs(z.y0 + z.y1)).toBeLessThan(.3);
  expect(z.y1 - z.y0).toBeGreaterThan(3);      // capitales de 5 mm : environ 3,6 mm
  await setRange(app, 'upMid', 8);
  z = await zone(app, (await save(app, '#export')).path, PINK);
  expect((z.y0 + z.y1) / 2).toBeCloseTo(-8, 0);
  await expect(app.locator('#textHint')).toBeEmpty();
  await expect(app.locator('#sizeTop')).toBeHidden();   // réglages d'une ligne vide
  for (const id of ['textTop', 'textMid', 'textBot']) await app.locator('#' + id).fill('Éàgj WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW');
  await setRange(app, 'sizeTop', 14);
  await expect(app.locator('#textHint')).toContainText('réduit');
  z = await zone(app, (await save(app, '#export')).path, PINK);
  expect(z.n).toBeGreaterThan(500);
  expect(z.r1).toBeLessThan(15);
});

test('texte : contour, et couronne étirée sans traces du texte', async ({app}) => {
  await start(app);
  await ring(app, 'stretch');
  await app.locator('#textTop').fill('MMMMMMMMMMMM');
  await app.locator('#outlineColor').fill('#0000ff');
  await setRange(app, 'outline', .5);
  const file = await save(app, '#export'), line = await zone(app, file.path, BLUE);
  expect(line.n).toBeGreaterThan(500);
  expect(line.r1).toBeLessThan(15);
  for (const c of (await readPng(app, file.path, [[0, -18], [5, -18], [0, 18]])).at) near(c, [...GREEN, 255]);
});

test('badge sans image : un texte sur fond uni suffit, puis se modifie', async ({app}) => {
  await expect(app.locator('#export')).toBeDisabled();
  await showTexts(app);
  await app.locator('#textMid').fill('Marie');
  await app.locator('#color').fill('#0000ff');
  const file = await save(app, '#export');
  expect(file.name).toBe('badge Marie.png');
  near((await readPng(app, file.path, [18])).at[0], [...BLUE, 255]);
  await app.locator('#textMid').fill('   ');
  await expect(app.locator('#export')).toBeDisabled();
  await saved(app);
  await app.reload();
  await ready(app);
  await app.locator('#tabSheet').click();
  await app.getByRole('button', {name: 'Modifier : badge Marie', exact: true}).click();
  await expect(app.locator('#textMid')).toHaveValue('Marie');
  await expect(app.locator('#export')).toBeEnabled();
});

test('rotation et texte : retrouvés dans le fichier de sauvegarde, sans gêner la saisie', async ({app, browser}) => {
  await start(app);
  await setRange(app, 'rot', 30);
  await app.locator('#textTop').pressSequentially('Lyon');
  await app.locator('#textTop').press('Home');
  await app.locator('#textTop').pressSequentially('A ');   // le curseur ne doit pas sauter à la fin
  await expect(app.locator('#textTop')).toHaveValue('A Lyon');
  await app.locator('#font').selectOption('serif');
  await app.locator('#bold').uncheck();
  await save(app, '#export');
  await app.locator('#tabSheet').click();
  const buffer = fs.readFileSync((await save(app, '#saveFile')).path);
  expect(JSON.parse(buffer).version).toBe(3);
  const context = await browser.newContext(), other = await context.newPage();
  await other.goto(URL_APP);
  await ready(other);
  await other.locator('#tabSheet').click();
  await other.locator('#openFile').setInputFiles({name: 'x.badges', mimeType: 'application/octet-stream', buffer});
  await other.locator('#pages .badge').first().click();
  await expect(other.locator('#rot')).toHaveValue('30');
  await expect(other.locator('#textTop')).toHaveValue('A Lyon');
  await expect(other.locator('#font')).toHaveValue('serif');
  await expect(other.locator('#bold')).not.toBeChecked();
  await context.close();
});

test('planche enregistrée avant la rotation et le texte : toujours lisible', async ({app}) => {
  await start(app);
  await save(app, '#export');
  await app.locator('#tabSheet').click();
  const data = JSON.parse(fs.readFileSync((await save(app, '#saveFile')).path));
  for (const s of [data.state.editor.source, ...data.state.items.map(it => it.source)])
    for (const k in s) if (/^(rot|text|size|upMid|font|bold|outline)/.test(k)) delete s[k];
  app.on('dialog', d => d.accept());
  await app.locator('#openFile').setInputFiles({name: 'vieux.badges', mimeType: 'application/octet-stream', buffer: Buffer.from(JSON.stringify(data))});
  await expect(app.locator('#toast')).toContainText('ouvert');
  await app.locator('#pages .badge').first().click();
  await expect(app.locator('#rot')).toHaveValue('0');
  near((await colors(app, [0]))[0], [...GREEN, 255]);
});
