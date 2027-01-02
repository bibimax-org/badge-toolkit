/* Référencement : ce que lisent Google et les aperçus de partage, et les fichiers publiés avec la page */
const fs = require('node:fs');
const path = require('node:path');
const {test, expect, open, GREEN} = require('./commun');
const {image} = require('./outils');

const ADRESSE = 'https://bibimax-org.github.io/badge-toolkit/';
const racine = f => path.join(__dirname, '..', f);
const meta = (app, attr, value) => app.locator(`meta[${attr}="${value}"]`).getAttribute('content');

test('référencement : validation Search Console et aperçu de partage', async ({app}) => {
  expect(await meta(app, 'name', 'google-site-verification')).toBe('QESdJLPHQpeP_BJQX2yEewGgqgeZele6-2SBXyb2W-o');
  expect(await meta(app, 'property', 'og:image')).toBe(ADRESSE + 'partage.png');
  expect(await meta(app, 'property', 'og:image:width')).toBe('1200');
  expect(await meta(app, 'property', 'og:image:height')).toBe('630');
  expect(await meta(app, 'property', 'og:image:alt')).toBeTruthy();
  expect(await meta(app, 'name', 'twitter:card')).toBe('summary_large_image');
});

test('référencement : données structurées d\'application web gratuite', async ({app}) => {
  const blocs = await app.locator('script[type="application/ld+json"]').allTextContents();
  expect(blocs).toHaveLength(1);
  const d = JSON.parse(blocs[0]);
  expect(d['@type']).toBe('WebApplication');
  expect(d.name).toBe('Badge Toolkit');
  expect(d.url).toBe(ADRESSE);
  expect(d.inLanguage).toBe('fr');
  expect(d.isAccessibleForFree).toBe(true);
  expect(d.offers).toMatchObject({price: '0', priceCurrency: 'EUR'});
  expect(d.image).toBe(ADRESSE + 'partage.png');
  expect(d.author.name).toBe('Aurélien Loth');
});

test('référencement : une phrase de présentation visible tant que l\'aperçu est vide', async ({app}) => {
  const intro = app.locator('#intro');
  await expect(intro).toBeVisible();
  await expect(intro).toContainText('machine à badges');
  await open(app, image('vert.png', 100, 100, GREEN));
  await expect(intro).toBeHidden();
});

test('référencement : pages.yml publie la page, l\'image de partage et le plan du site', async () => {
  const flux = fs.readFileSync(racine('.github/workflows/pages.yml'), 'utf8');
  for (const f of ['partage.png', 'sitemap.xml']) expect(flux).toContain(`cp ${f} site/`);
  const png = fs.readFileSync(racine('partage.png'));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);   // en-tête IHDR
  expect(png.length).toBeLessThan(300_000);
  const plan = fs.readFileSync(racine('sitemap.xml'), 'utf8');
  expect(plan).toContain(`<loc>${ADRESSE}</loc>`);
});

/* Dans un même job, deploy-pages cherche souvent l'artefact avant qu'il soit visible
   (actions/deploy-pages#451) : l'envoi et le déploiement doivent être deux jobs. */
test('publication : envoi et déploiement de la page dans deux jobs distincts', async () => {
  const flux = fs.readFileSync(racine('.github/workflows/pages.yml'), 'utf8');
  const jobs = flux.slice(flux.indexOf('\njobs:\n')).split(/\n  (?=[a-z-]+:\n)/).slice(1);
  const envoi = jobs.find(j => j.includes('actions/upload-pages-artifact@'));
  const deploiement = jobs.find(j => j.includes('actions/deploy-pages@'));
  expect(envoi).toBeTruthy();
  expect(deploiement).toBeTruthy();
  expect(deploiement).not.toBe(envoi);
  expect(deploiement).toContain(`needs: ${envoi.split(':')[0]}`);
});
