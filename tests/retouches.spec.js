const fs = require('node:fs');
const {test, expect, URL_APP, ready, saved, open, ring, save, sheet, near, GREEN, PINK} = require('./commun');
const {image, readPng} = require('./outils');

const WHITE = [255, 255, 255], BLUE = [0, 0, 255];
const tool = (app, name) => app.locator(`[data-tool=${name}]`).click();
const setRange = (app, id, value) => app.locator('#' + id).fill(String(value));
/* Point de l'aperçu, en mm depuis le centre du badge */
async function at(app, x, y = 0) {
  const b = await app.locator('#view').boundingBox();
  return [b.x + b.width * (.5 + x / 56), b.y + b.height * (.5 + y / 56)];
}
async function drag(app, from, to) {
  await app.mouse.move(...await at(app, from));
  await app.mouse.down();
  await app.mouse.move(...await at(app, to), {steps: 5});
  await app.mouse.up();
}
const colors = async (app, points, button = '#export') => (await readPng(app, (await save(app, button)).path, points)).at;

/* Image verte sur 44 mm, fond bleu, pinceau net et opaque de 4 mm */
async function start(app, color = GREEN) {
  await open(app, image('vert.png', 600, 600, color));
  await app.locator('#color').fill('#0000ff');
  await tool(app, 'brush');
  await app.locator('#paintColor').fill('#ff0080');
  await setRange(app, 'size', 4);
  await setRange(app, 'soft', 0);
}

test('icônes des outils : nom accessible, infobulle au survol et au clavier', async ({app}) => {
  await open(app, image('vert.png', 100, 100, GREEN));
  const tip = b => b.evaluate(e => getComputedStyle(e, '::after').content);
  for (const name of ['Déplacer', 'Pinceau', 'Gomme', 'Restaurer', 'Baguette', 'Annuler la retouche', 'Rétablir la retouche']) {
    const button = app.getByRole('button', {name, exact: true});
    const icon = await button.locator('svg').boundingBox();
    expect(icon.width).toBeGreaterThan(15);
    expect(await tip(button)).toBe('none');
    await button.hover({force: true});   // force : annuler et rétablir sont grisés
    expect(await tip(button)).toContain(name.split(' ')[0]);
    await app.mouse.move(5, 5);
  }
  await app.locator('#viewFinished').focus();
  await app.keyboard.press('Tab');
  expect(await tip(app.locator('[data-tool=move]'))).toContain('Déplacer');
});

test('pinceau : peint à la bonne place et à la bonne taille, annuler et rétablir', async ({app}) => {
  await start(app);
  await expect(app.locator('#undo')).toBeDisabled();
  await drag(app, 0, 6);   // de 0 à 6 mm, rayon 2 mm : couvre -2 à 8 mm
  let c = await colors(app, [-2.4, -1.6, 3, 7.6, 8.4]);
  near(c[0], [...GREEN, 255]); near(c[4], [...GREEN, 255]);
  for (const p of c.slice(1, 4)) near(p, [...PINK, 255]);
  await app.keyboard.press('Control+z');
  near((await colors(app, [3]))[0], [...GREEN, 255]);
  await expect(app.locator('#undo')).toBeDisabled();
  await app.locator('#redo').click();
  near((await colors(app, [3]))[0], [...PINK, 255]);
});

test('pinceau : opacité constante sur tout le trait, même en repassant', async ({app}) => {
  await start(app, WHITE);
  await app.locator('#paintColor').fill('#000000');
  await setRange(app, 'opacity', 50);
  for (const soft of [0, 60]) {
    await setRange(app, 'soft', soft);
    await app.mouse.move(...await at(app, -5));
    await app.mouse.down();
    for (const x of [5, -5, 5]) await app.mouse.move(...await at(app, x), {steps: 6});
    await app.mouse.up();
    for (const p of await colors(app, [-3, 0, 3])) near(p, [128, 128, 128, 255], 4);
    await app.locator('#undo').click();
  }
});

test('gomme, restauration partielle, puis totale', async ({app}) => {
  await start(app);
  await tool(app, 'eraser');
  await drag(app, -6, 6);
  let c = await colors(app, [-5, 0, 5, 12]);
  for (const p of c.slice(0, 3)) near(p, [...BLUE, 255]);
  near(c[3], [...GREEN, 255]);
  await tool(app, 'restore');
  await drag(app, 0, 6);
  c = await colors(app, [-5, 0, 5]);
  near(c[0], [...BLUE, 255]); near(c[1], [...GREEN, 255]); near(c[2], [...GREEN, 255]);
  await app.locator('#restoreAll').click();
  near((await colors(app, [-5]))[0], [...GREEN, 255]);
  await app.locator('#undo').click();
  near((await colors(app, [-5]))[0], [...BLUE, 255]);
});

test('baguette : zone qui se touche, ou toute l\'image', async ({app}) => {
  // Fond blanc, anneau vert de 8 à 14 mm, centre blanc
  await open(app, image('anneau.png', 600, 600, (x, y) => {
    const d = Math.hypot(x - 300, y - 300) * 44 / 600;
    return d > 8 && d < 14 ? GREEN : WHITE;
  }));
  await app.locator('#color').fill('#0000ff');
  await tool(app, 'wand');
  await app.mouse.click(...await at(app, 18));
  let c = await colors(app, [0, 11, 14.5, 18]);
  near(c[0], [...WHITE, 255]); near(c[1], [...GREEN, 255]); near(c[2], [...BLUE, 255]); near(c[3], [...BLUE, 255]);
  await app.locator('#undo').click();
  await app.locator('#near').uncheck();
  await app.mouse.click(...await at(app, 18));
  c = await colors(app, [0, 11, 18]);
  near(c[0], [...BLUE, 255]); near(c[1], [...GREEN, 255]); near(c[2], [...BLUE, 255]);
  await app.mouse.click(...await at(app, 18));
  await expect(app.locator('#toast')).toContainText('déjà effacé');
});

test('retouches et luminosité : la peinture suit, la pipette du pinceau donne la même couleur', async ({app}) => {
  await start(app, [100, 100, 100]);
  await app.locator('#tones summary').click();
  await setRange(app, 'light', 50);
  await app.locator('#paintPick').click();
  await app.mouse.click(...await at(app, 10));
  await expect(app.locator('#paintColor')).toHaveValue('#646464');
  await app.locator('#paintColor').fill('#505050');
  await drag(app, 0, 3);
  const c = await colors(app, [0, 10]);
  near(c[0], [120, 120, 120, 255]); near(c[1], [150, 150, 150, 255]);
});

test('bords étirés : tiennent compte de la peinture', async ({app}) => {
  await start(app);
  await ring(app, 'stretch');
  await setRange(app, 'size', 10);
  await drag(app, 13, 15);
  const c = await colors(app, [-18, 18]);
  near(c[0], [...GREEN, 255]); near(c[1], [...PINK, 255]);
});

test('un badge enregistré ne change pas quand on continue à peindre ; tout est retrouvé après rechargement', async ({app}) => {
  await start(app);
  await drag(app, 0, 2);
  await save(app, '#export');                        // badge 1 : point rose au centre
  await expect(app.locator('#export')).toBeEnabled();
  await drag(app, 10, 12);                           // seulement dans l'éditeur
  await saved(app);
  await app.reload();
  await ready(app);
  await expect(app.locator('#undo')).toBeDisabled();
  let c = await colors(app, [1, 11]);                // éditeur : les deux traits ; devient le badge 2
  near(c[0], [...PINK, 255]); near(c[1], [...PINK, 255]);

  await app.locator('#tabSheet').click();
  await app.getByRole('button', {name: 'Modifier : badge vert', exact: true}).click();
  await tool(app, 'restore');
  await app.locator('#restoreAll').click();          // l'original est toujours là
  c = await colors(app, [1, 11], '#exportNew');
  near(c[0], [...GREEN, 255]); near(c[1], [...GREEN, 255]);
  await app.getByRole('button', {name: 'Modifier : badge vert', exact: true}).click();
  c = await colors(app, [1, 11]);
  near(c[0], [...PINK, 255]); near(c[1], [...GREEN, 255]);
});

test('fichier de sauvegarde : contient l\'image retouchée et l\'originale', async ({app, browser}) => {
  await start(app);
  await drag(app, 0, 2);
  await save(app, '#export');
  await app.locator('#tabSheet').click();
  const file = await save(app, '#saveFile'), buffer = fs.readFileSync(file.path);
  expect(JSON.parse(buffer).version).toBe(2);
  const context = await browser.newContext(), other = await context.newPage();
  await other.goto(URL_APP);
  await ready(other);
  await other.locator('#tabSheet').click();
  await other.locator('#openFile').setInputFiles({name: 'x.badges', mimeType: 'application/octet-stream', buffer});
  await other.locator('#pages .badge').first().click();
  near((await colors(other, [1], '#exportNew'))[0], [...PINK, 255]);
  await other.locator('#pages .badge').first().click();
  await tool(other, 'restore');
  await other.locator('#restoreAll').click();
  near((await colors(other, [1]))[0], [...GREEN, 255]);
  await context.close();
});

test('le message d\'enregistrement ne gêne ni les réglages des outils ni la souris', async ({app}) => {
  await start(app);
  await save(app, '#export');
  await expect(app.locator('#toast')).toContainText('enregistré');
  const [message, options] = [await app.locator('#toast').boundingBox(), await app.locator('#toolOptions').boundingBox()];
  expect(message.y + message.height).toBeLessThan(options.y);
  await expect(app.locator('#toast')).toHaveCSS('pointer-events', 'none');
});

test('nouvelle image ou autre badge : l\'historique ne déborde pas de l\'un à l\'autre', async ({app}) => {
  await start(app);
  await drag(app, 0, 2);
  await expect(app.locator('#undo')).toBeEnabled();
  await open(app, image('autre.png', 300, 300, WHITE));
  await expect(app.locator('#undo')).toBeDisabled();
  near((await colors(app, [1]))[0], [...WHITE, 255]);
  // Le bouton du milieu déplace l'image, même avec le pinceau
  await app.mouse.move(...await at(app, 0));
  await app.mouse.down({button: 'middle'});
  await app.mouse.move(...await at(app, 5), {steps: 3});
  await app.mouse.up({button: 'middle'});
  const c = await colors(app, [-17.6, -16.4, 5]);
  near(c[0], [...BLUE, 255]); near(c[1], [...WHITE, 255]); near(c[2], [...WHITE, 255]);
});
