/* Page ouverte et gestes communs aux tests */
const {test: base, expect} = require('@playwright/test');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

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
/* Choisit une police dans la liste avec aperçu ; la section « Texte » doit être dépliée */
async function font(app, value) {
  if (!await app.locator('.fonts').isVisible()) await app.locator('#fonts summary').click();
  await app.locator(`.fonts label:has([value=${value}])`).click();
}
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

module.exports = {test, expect, URL_APP, ready, saved, open, ring, font, save, sheet, near, GREEN, PINK};
