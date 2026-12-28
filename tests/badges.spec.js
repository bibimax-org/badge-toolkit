const {test: base, expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {image, readPng, readPdf} = require('./outils');

const GREEN = [0, 160, 0], PINK = [255, 0, 128];

const URL_APP = pathToFileURL(path.join(__dirname, '..', 'badges.html')).href;
const ready = page => expect(page.locator('main')).not.toHaveAttribute('inert');
const saved = page => expect(page.locator('#saved')).toHaveText('Travail enregistré dans ce navigateur');

/* Ouvre la page comme un double-clic ; toute erreur JavaScript fait échouer le test. */
const test = base.extend({
  app: async ({page}, use) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(URL_APP);
    await ready(page);
    await use(page);
    expect(errors).toEqual([]);
  },
});

async function open(app, file) {
  await app.locator('#open').setInputFiles(file);
  await expect(app.locator('#name')).toHaveValue('badge ' + file.name.replace(/\.[^.]+$/, ''));
}
const ring = (app, value) => app.locator(`[name=ring][value=${value}]`).check();
async function save(app, button) {
  const wait = app.waitForEvent('download');
  await app.locator(button).click();
  const d = await wait;
  return {name: d.suggestedFilename(), path: await d.path()};
}
async function sheet(app, ...files) {
  await app.locator('#tabSheet').click();
  await app.locator('#add').setInputFiles(files);
}
const near = (got, want, tol = 3) => got.forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThanOrEqual(tol));

test('au départ, rien à exporter', async ({app}) => {
  await expect(app.locator('#export')).toBeDisabled();
  await app.locator('#tabSheet').click();
  await expect(app.locator('#pdf')).toBeDisabled();
  await expect(app.locator('#grid')).toHaveValue('20');
});

test('PNG : 44 mm à 1200 ppp, transparent autour, sans les repères', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  const file = await save(app, '#export');
  expect(file.name).toBe('badge vert.png');
  const png = await readPng(app, file.path, [0, 15.9, 16, 16.1, 21.8]);
  expect([png.width, png.height, png.dpi]).toEqual([2079, 2079, 1200]);
  expect(png.corner[3]).toBe(0);
  for (const p of png.at) near(p, [...GREEN, 255]);
});

test('couleur de fond autour d\'une image réduite à 32 mm', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  const png = await readPng(app, (await save(app, '#export')).path, [0, 15.8, 16.2, 21.8]);
  near(png.at[0], [...GREEN, 255]); near(png.at[1], [...GREEN, 255]);
  near(png.at[2], [...PINK, 255]); near(png.at[3], [...PINK, 255]);
});

test('couronne unie de 32 à 44 mm par-dessus l\'image', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#color').fill('#ff0080');
  await ring(app, 'color');
  const png = await readPng(app, (await save(app, '#export')).path, [15.8, 16.2, 21.8]);
  near(png.at[0], [...GREEN, 255]);
  near(png.at[1], [...PINK, 255]); near(png.at[2], [...PINK, 255]);
});

test('bords étirés : la couronne reprend la couleur au bord des 32 mm, dans chaque direction', async ({app}) => {
  // 600 px = 44 mm. À gauche vert, à droite rose ; bleu au-delà de 16,3 mm : doit disparaître.
  const BLUE = [0, 0, 255];
  await open(app, image('deux.png', 600, 600, (x, y) =>
    Math.hypot(x - 300, y - 300) * 44 / 600 > 16.3 ? BLUE : x < 300 ? GREEN : PINK));
  await ring(app, 'stretch');
  const png = await readPng(app, (await save(app, '#export')).path, [-21.8, -18, -16.1, -15, 15, 16.1, 18, 21.8]);
  for (const p of png.at.slice(0, 4)) near(p, [...GREEN, 255]);
  for (const p of png.at.slice(4)) near(p, [...PINK, 255]);
  expect(png.corner[3]).toBe(0);
});

test('bords étirés : une image plus petite que 32 mm est prolongée depuis son bord', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#color').fill('#ff0080');
  await app.locator('#zoom').fill('-1');   // 22 mm de côté
  await ring(app, 'stretch');
  const png = await readPng(app, (await save(app, '#export')).path, [0, 10.9, 11.1, 14, 16, 21.8]);
  for (const p of png.at) near(p, [...GREEN, 255]);
});

test('déplacement à la souris et au clavier, puis recentrage', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  const box = await app.locator('#view').boundingBox(), mm = box.width / 56;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await app.mouse.move(x, y);
  await app.mouse.down();
  await app.mouse.move(x + 3 * mm, y, {steps: 3});
  await app.mouse.up();
  await app.keyboard.press('Shift+ArrowRight');   // 3 mm + 2 mm : l'image va de -11 à 21 mm
  const moved = await readPng(app, (await save(app, '#export')).path, [-11.4, -10.6, 20.6, 21.4]);
  near(moved.at[0], [...PINK, 255]); near(moved.at[1], [...GREEN, 255]);
  near(moved.at[2], [...GREEN, 255]); near(moved.at[3], [...PINK, 255]);
  await app.locator('#center').click();
  const centered = await readPng(app, (await save(app, '#export')).path, [-15.8, 16.2]);
  near(centered.at[0], [...GREEN, 255]); near(centered.at[1], [...PINK, 255]);
});

test('zoom à la molette et alerte de résolution', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await expect(app.locator('#ppi')).toBeEmpty();
  await app.locator('#view').hover();
  await app.mouse.wheel(0, -200);
  await expect.poll(async () => +await app.locator('#zoom').inputValue()).toBeGreaterThan(0);
  await app.locator('#zoom').fill('2');
  await expect(app.locator('#ppi')).toContainText('floue');
});

test('pipette : prend la couleur de l\'image', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#pick').click();
  await app.locator('#view').click();
  await expect(app.locator('#color')).toHaveValue('#00a000');
  await expect(app.locator('#pick')).toHaveAttribute('aria-pressed', 'false');
});

test('un fichier illisible est refusé, l\'image en cours est gardée', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#open').setInputFiles({name: 'faux.png', mimeType: 'image/png', buffer: Buffer.from('x')});
  await expect(app.locator('#toast')).toContainText('Impossible de lire « faux.png »');
  await expect(app.locator('#name')).toHaveValue('badge vert');
  await expect(app.locator('#export')).toBeEnabled();
});

test('nom : caractères interdits retirés, doublons numérotés', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#name').fill('a/b:c?');
  expect((await save(app, '#export')).name).toBe('a b c.png');
  await expect(app.locator('#export')).toBeEnabled();
  expect((await save(app, '#export')).name).toBe('a b c 2.png');
  await expect(app.locator('#count')).toHaveText('(2)');
});

test('liste : choix, exemplaires, ordre, retrait, PNG non carré refusé', async ({app}) => {
  await sheet(app, image('un.png', 100, 100, GREEN), image('deux.png', 100, 100, PINK), image('large.png', 200, 100, PINK));
  await expect(app.locator('#toast')).toContainText('« large.png » n\'est pas carré');
  const rows = app.locator('#list li'), names = app.locator('#list .name');
  await expect(names).toHaveText(['un', 'deux']);
  await rows.nth(0).locator('input[type=number]').fill('3');
  await expect(app.locator('#total')).toHaveText('4 badges sur 1 page A4');
  await rows.nth(1).getByRole('button', {name: 'Monter'}).click();
  await expect(names).toHaveText(['deux', 'un']);
  await rows.nth(1).locator('input[type=checkbox]').uncheck();
  await expect(app.locator('#total')).toHaveText('1 badge sur 1 page A4');
  await rows.nth(0).getByRole('button', {name: 'Retirer'}).click();
  await expect(names).toHaveText(['un']);
  await expect(app.locator('#pdf')).toBeDisabled();
});

test('clic sur un badge de la planche : modifié et remplacé à sa place', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  await ring(app, 'color');
  await save(app, '#export');
  await open(app, image('brouillon.png', 300, 300, PINK));   // travail en cours, à retrouver ensuite
  await ring(app, 'image');
  await sheet(app, image('autre.png', 100, 100, PINK));
  await expect(app.locator('#list .name')).toHaveText(['badge vert', 'autre']);   // chargement terminé
  await app.locator('#list input[type=number]').first().fill('2');
  await expect(app.locator('#total')).toHaveText('3 badges sur 1 page A4');

  await app.locator('#pages .badge').nth(1).click();
  await expect(app.locator('#edit')).toBeVisible();
  await expect(app.locator('#editingName')).toHaveText('« badge vert »');
  await expect(app.locator('#name')).toHaveValue('badge vert');
  await expect(app.locator('#color')).toHaveValue('#ff0080');
  await expect(app.locator('[name=ring][value=color]')).toBeChecked();
  expect(+await app.locator('#zoom').inputValue()).toBeCloseTo(Math.log2(32 / 44), 1);

  await app.locator('#color').fill('#0000ff');
  const file = await save(app, '#export');
  expect(file.name).toBe('badge vert.png');
  const png = await readPng(app, file.path, [0, 18]);
  near(png.at[0], [...GREEN, 255]); near(png.at[1], [0, 0, 255, 255]);
  await expect(app.locator('#sheet')).toBeVisible();
  await expect(app.locator('#list .name')).toHaveText(['badge vert', 'autre']);
  await expect(app.locator('#total')).toHaveText('3 badges sur 1 page A4');

  await app.locator('#tabEdit').click();
  await expect(app.locator('#editing')).toBeHidden();
  await expect(app.locator('#name')).toHaveValue('badge brouillon');
  await expect(app.locator('[name=ring][value=image]')).toBeChecked();
});

test('modification : annuler, enregistrer comme nouveau, PNG importé, confirmation', async ({app}) => {
  await sheet(app, image('un.png', 100, 100, GREEN), image('deux.png', 100, 100, PINK));
  const names = app.locator('#list .name'), thumb = name => app.getByRole('button', {name: 'Modifier : ' + name, exact: true});
  await thumb('un').click();
  await app.locator('#color').fill('#0000ff');
  await app.locator('#cancel').click();
  await expect(app.locator('#sheet')).toBeVisible();
  await thumb('un').click();
  await expect(app.locator('#color')).toHaveValue('#ffffff');   // rien n'a été gardé
  await app.locator('#name').fill('trois');
  expect((await save(app, '#exportNew')).name).toBe('trois.png');
  await expect(names).toHaveText(['un', 'deux', 'trois']);

  // Changer de badge avec une modification en cours demande confirmation
  await thumb('un').click();
  await app.locator('#name').fill('perdu ?');
  await app.locator('#tabSheet').click();
  app.once('dialog', d => d.dismiss());
  await thumb('deux').click();
  await expect(app.locator('#sheet')).toBeVisible();
  app.once('dialog', d => d.accept());
  await thumb('deux').click();
  await expect(app.locator('#name')).toHaveValue('deux');

  // Retirer le badge en cours de modification referme l'édition
  await app.locator('#tabSheet').click();
  await app.getByRole('button', {name: 'Retirer de la liste : deux'}).click();
  await expect(names).toHaveText(['un', 'trois']);
  await app.locator('#tabEdit').click();
  await expect(app.locator('#editing')).toBeHidden();
  await expect(app.locator('#export')).toBeDisabled();
});

test('retouches : sur l\'image et ses bords étirés, pas sur la couleur de fond', async ({app}) => {
  const GREY = [100, 100, 100];
  await open(app, image('gris.png', 600, 600, GREY));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  await app.locator('#tones summary').click();
  await app.locator('#light').fill('50');
  let png = await readPng(app, (await save(app, '#export')).path, [0, 18]);
  near(png.at[0], [150, 150, 150, 255]); near(png.at[1], [...PINK, 255]);

  await ring(app, 'stretch');
  png = await readPng(app, (await save(app, '#export')).path, [18]);
  near(png.at[0], [150, 150, 150, 255]);

  await app.locator('#pick').click();
  await app.locator('#view').click();
  await expect(app.locator('#color')).toHaveValue('#969696');   // la pipette prend la couleur vue

  await app.locator('#toneReset').click();
  await expect(app.locator('#light')).toHaveValue('0');
  await app.locator('#contrast').fill('50');   // (100 - 127,5) × 1,5 + 127,5
  png = await readPng(app, (await save(app, '#export')).path, [0]);
  near(png.at[0], [86, 86, 86, 255]);

  await open(app, image('vert.png', 600, 600, GREEN));   // nouvelle image : retouches remises à zéro
  await expect(app.locator('#contrast')).toHaveValue('0');
  await app.locator('#satur').fill('-100');
  png = await readPng(app, (await save(app, '#export')).path, [0]);
  expect(Math.max(...png.at[0].slice(0, 3)) - Math.min(...png.at[0].slice(0, 3))).toBeLessThanOrEqual(3);

  await saved(app);
  await app.reload();
  await ready(app);
  await expect(app.locator('#satur')).toHaveValue('-100');
  await expect(app.locator('#toned')).toHaveText('(actives)');
});

test('travail enregistré avant l\'ajout des retouches : relu comme neutre', async ({app}) => {
  await sheet(app, image('un.png', 100, 100, GREEN), image('deux.png', 100, 100, PINK));
  await expect(app.locator('#list li')).toHaveCount(2);
  await saved(app);
  await app.evaluate(() => new Promise(ok => {
    indexedDB.open('badges').onsuccess = e => {
      const tx = e.target.result.transaction('state', 'readwrite'), s = tx.objectStore('state');
      s.get('work').onsuccess = g => {
        const w = g.target.result;
        for (const {source} of [...w.items, w.editor]) for (const k of ['light', 'contrast', 'satur']) delete source[k];
        s.put(w, 'work');
      };
      tx.oncomplete = ok;
    };
  }));
  await app.reload();
  await ready(app);
  await app.locator('#tabSheet').click();
  await app.getByRole('button', {name: 'Modifier : un'}).click();
  await expect(app.locator('#light')).toHaveValue('0');
  await app.locator('#tabSheet').click();
  await app.getByRole('button', {name: 'Modifier : deux'}).click();   // aucune confirmation : rien n'a changé
  await expect(app.locator('#name')).toHaveValue('deux');
});

test('aperçu du badge fini : 32 mm seulement, sans effet sur le PNG', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  await ring(app, 'color');
  await app.locator('#viewFinished').click();
  await expect(app.locator('#viewFinished')).toHaveAttribute('aria-pressed', 'true');
  // La couronne rose n'est plus visible nulle part
  await expect.poll(() => app.locator('#view').evaluate(c => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let pink = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i] > 150 && d[i + 1] < 80) pink++;
    return pink;
  })).toBe(0);
  // Le déplacement reste à l'échelle : 4 mm vers la droite
  const box = await app.locator('#view').boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await app.mouse.move(x, y);
  await app.mouse.down();
  await app.mouse.move(x + 4 * box.width / 38, y, {steps: 3});
  await app.mouse.up();
  await ring(app, 'image');
  const png = await readPng(app, (await save(app, '#export')).path, [-12.4, -11.6, 0, 19.6, 20.4]);
  near(png.at[0], [...PINK, 255]); near(png.at[1], [...GREEN, 255]); near(png.at[2], [...GREEN, 255]);
  near(png.at[3], [...GREEN, 255]); near(png.at[4], [...PINK, 255]);
  await app.locator('#viewCut').click();
  await expect(app.locator('#viewCut')).toHaveAttribute('aria-pressed', 'true');
});

test('travail retrouvé après rechargement : planche, options, éditeur', async ({app}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  await ring(app, 'color');
  await save(app, '#export');
  await sheet(app, image('autre.png', 100, 100, PINK));
  await expect(app.locator('#list .name')).toHaveText(['badge vert', 'autre']);
  await app.locator('#list input[type=number]').first().fill('3');
  await app.locator('#list input[type=checkbox]').nth(1).uncheck();
  await app.locator('#grid').selectOption('24');
  await app.locator('#cut').uncheck();
  await app.locator('#tabEdit').click();
  await open(app, image('encours.png', 300, 300, PINK));
  await app.locator('#name').fill('pas fini');
  await saved(app);

  await app.reload();
  await ready(app);
  await expect(app.locator('#name')).toHaveValue('pas fini');
  await expect(app.locator('#export')).toBeEnabled();
  await app.locator('#tabSheet').click();
  await expect(app.locator('#list .name')).toHaveText(['badge vert', 'autre']);
  await expect(app.locator('#total')).toHaveText('3 badges sur 1 page A4');
  await expect(app.locator('#grid')).toHaveValue('24');
  await expect(app.locator('#cut')).not.toBeChecked();
  expect(readPdf((await save(app, '#pdf')).path).pages.map(p => p.images.length)).toEqual([3]);

  // Le badge reste modifiable depuis son image d'origine
  await app.locator('#pages .badge').first().click();
  await expect(app.locator('#color')).toHaveValue('#ff0080');
  await ring(app, 'image');
  await app.locator('#fill44').click();
  const png = await readPng(app, (await save(app, '#export')).path, [0, 21.8]);
  for (const p of png.at) near(p, [...GREEN, 255]);
});

test('modification en cours retrouvée après rechargement', async ({app}) => {
  await sheet(app, image('un.png', 100, 100, GREEN));
  await app.getByRole('button', {name: 'Modifier : un'}).click();
  await app.locator('#color').fill('#0000ff');
  await saved(app);
  await app.reload();
  await ready(app);
  await expect(app.locator('#editingName')).toHaveText('« un »');
  await expect(app.locator('#color')).toHaveValue('#0000ff');
  await app.locator('#cancel').click();
  await expect(app.locator('#list .name')).toHaveText(['un']);
  await app.locator('#tabEdit').click();
  await expect(app.locator('#export')).toBeDisabled();   // l'éditeur était vide avant
});

test('vider la planche, et ne plus garder ses images', async ({app}) => {
  await sheet(app, image('un.png', 100, 100, GREEN), image('deux.png', 100, 100, PINK));
  await expect(app.locator('#list .name')).toHaveText(['un', 'deux']);
  await saved(app);
  app.once('dialog', d => d.dismiss());
  await app.locator('#clear').click();
  await expect(app.locator('#list li')).toHaveCount(2);
  app.once('dialog', d => d.accept());
  await app.locator('#clear').click();
  await expect(app.locator('#list li')).toHaveCount(0);
  await saved(app);
  await app.reload();
  await ready(app);
  await expect(app.locator('#list li')).toHaveCount(0);
  expect(await app.evaluate(() => new Promise(ok => {
    indexedDB.open('badges').onsuccess = e =>
      e.target.result.transaction('files').objectStore('files').count().onsuccess = c => ok(c.target.result);
  }))).toBe(0);
});

test('deux onglets : le plus ancien prévient au lieu d\'écraser', async ({app, context}) => {
  const other = await context.newPage();
  await other.goto(URL_APP);
  await ready(other);
  await sheet(app, image('un.png', 100, 100, GREEN));
  await expect(app.locator('#list li')).toHaveCount(1);
  await saved(app);
  await sheet(other, image('deux.png', 100, 100, PINK));
  await expect(other.locator('#storage')).toContainText('modifié dans un autre onglet');
  await expect(app.locator('#storage')).toBeEmpty();
  await other.reload();
  await ready(other);
  await expect(other.locator('#list .name')).toHaveText(['un']);
});

test('fichier de sauvegarde : rouvert dans un autre navigateur, badges modifiables', async ({app, browser}) => {
  await open(app, image('vert.png', 600, 600, GREEN));
  await app.locator('#fill32').click();
  await app.locator('#color').fill('#ff0080');
  await ring(app, 'color');
  await app.locator('#light').evaluate(e => { e.value = 10; e.dispatchEvent(new Event('input')); });
  await save(app, '#export');
  await sheet(app, image('autre.png', 100, 100, PINK));
  await expect(app.locator('#list .name')).toHaveText(['badge vert', 'autre']);
  await app.locator('#list input[type=number]').first().fill('5');
  await app.locator('#grid').selectOption('15');
  const file = await save(app, '#saveFile');
  expect(file.name).toMatch(/^planche \d{4}-\d\d-\d\d\.badges$/);
  const project = {name: file.name, mimeType: 'application/octet-stream', buffer: fs.readFileSync(file.path)};

  const context = await browser.newContext(), other = await context.newPage();
  await other.goto(URL_APP);
  await ready(other);
  await other.locator('#tabSheet').click();
  await expect(other.locator('#saveFile')).toBeDisabled();
  await other.locator('#openFile').setInputFiles(project);   // planche vide : aucune confirmation
  await expect(other.locator('#list .name')).toHaveText(['badge vert', 'autre']);
  await expect(other.locator('#total')).toHaveText('6 badges sur 1 page A4');
  await expect(other.locator('#grid')).toHaveValue('15');
  await saved(other);
  await other.reload();   // et il est gardé dans ce navigateur
  await ready(other);
  await other.locator('#tabSheet').click();
  await other.locator('#pages .badge').first().click();
  await expect(other.locator('#light')).toHaveValue('10');
  await other.locator('#tones summary').click();
  await other.locator('#toneReset').click();
  const png = await readPng(other, (await save(other, '#export')).path, [0, 18]);
  near(png.at[0], [...GREEN, 255]); near(png.at[1], [...PINK, 255]);
  await context.close();
});

test('fichier de sauvegarde : confirmation, fichiers refusés sans rien changer', async ({app}) => {
  await sheet(app, image('un.png', 100, 100, GREEN));
  await expect(app.locator('#list .name')).toHaveText(['un']);
  const good = JSON.parse(fs.readFileSync((await save(app, '#saveFile')).path, 'utf8'));
  await sheet(app, image('deux.png', 100, 100, PINK));
  await expect(app.locator('#list .name')).toHaveText(['un', 'deux']);
  const load = data => app.locator('#openFile').setInputFiles({name: 'x.badges', mimeType: 'application/octet-stream',
    buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data))});
  const toast = app.locator('#toast'), changed = edit => { const d = structuredClone(good); edit(d); return d; };

  await load('pas du JSON');
  await expect(toast).toContainText('pas une planche');
  await load(changed(d => { d.version = 99; }));
  await expect(toast).toContainText('version plus récente');

  app.on('dialog', d => d.accept());
  const broken = [d => { d.files = {}; }, d => { delete d.state.editor; }, d => { d.state.items[0].source.s = 'x'; }, d => { d.state.items[0].qty = 1e9; }];
  for (const edit of broken) {
    await toast.evaluate(e => { e.textContent = ''; });
    await load(changed(edit));
    await expect(toast).toContainText('abîmé');
    await expect(app.locator('#list .name')).toHaveText(['un', 'deux']);
  }
  await load(good);
  await expect(app.locator('#list .name')).toHaveText(['un']);

  app.removeAllListeners('dialog');
  await sheet(app, image('trois.png', 100, 100, PINK));
  await expect(app.locator('#list .name')).toHaveText(['un', 'trois']);
  const asked = app.waitForEvent('dialog');
  const loading = load(good);
  await (await asked).dismiss();
  await loading;
  await expect(app.locator('#list .name')).toHaveText(['un', 'trois']);
});

test('stockage du navigateur indisponible : prévenu, mais l\'appli marche', async ({page}) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new Error('refusé'); }; });
  await page.goto(URL_APP);
  await ready(page);
  await expect(page.locator('#storage')).toContainText('Garde tes PNG');
  await open(page, image('vert.png', 600, 600, GREEN));
  expect((await save(page, '#export')).name).toBe('badge vert.png');
  await expect(page.locator('#count')).toHaveText('(1)');
});

for (const [grid, margin] of [['15', 22.5], ['20', 26.5], ['24', 9]]) {
  test(`PDF : ${grid} badges de 44 mm par feuille, dans les marges, réglette de 100 mm`, async ({app}) => {
    await sheet(app, image('vert.png', 400, 400, GREEN));
    await app.locator('#list input[type=number]').fill('26');
    await app.locator('#grid').selectOption(grid);
    const pdf = readPdf((await save(app, '#pdf')).path), n = +grid;
    expect(pdf.noScaling).toBe(true);
    expect(pdf.pages.map(p => p.images.length)).toEqual([n, 26 - n]);
    for (const {images, lines} of pdf.pages) {
      for (const [i, a] of images.entries()) {
        expect(a.w).toBeCloseTo(44, 1); expect(a.h).toBeCloseTo(44, 1);
        expect(Math.min(a.x, 210 - a.x) - 22).toBeGreaterThan(10.9);
        expect(Math.min(a.y, 297 - a.y) - 22).toBeGreaterThan(margin - .1);
        for (const b of images.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(46.9);
      }
      const ruler = lines.reduce((a, b) => a.length > b.length ? a : b);
      expect(ruler.length).toBeCloseTo(100, 1);
      expect(ruler.x).toBeCloseTo(7, 1);
    }
  });
}

test('PDF : la réglette se désactive', async ({app}) => {
  await sheet(app, image('vert.png', 400, 400, GREEN));
  await app.locator('#ruler').uncheck();
  const pdf = readPdf((await save(app, '#pdf')).path);
  expect(pdf.pages.map(p => [p.images.length, p.lines.length])).toEqual([[1, 0]]);
});
