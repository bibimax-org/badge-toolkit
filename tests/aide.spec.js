const {test, expect, open, GREEN} = require('./commun');
const {image} = require('./outils');

test('aide : ouverte par « ? » sur les deux onglets, fermée par le bouton, Échap ou un clic à côté', async ({app}) => {
  const help = app.getByRole('dialog', {name: 'Aide'}), button = app.getByRole('button', {name: 'Aide', exact: true});
  await expect(help).toBeHidden();
  await button.click();
  await expect(help).toBeVisible();
  await expect(help.getByRole('button', {name: 'Fermer'})).toBeFocused();
  await expect(help).toContainText('Aurélien Loth');
  await expect(help.getByRole('link', {name: 'code source sur GitHub'})).toHaveAttribute('href', 'https://github.com/bibimax-org/badge-toolkit');
  await help.getByRole('button', {name: 'Fermer'}).click();
  await expect(help).toBeHidden();
  await app.locator('#tabSheet').click();
  await button.click();
  await app.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await button.click();
  await app.mouse.click(5, 400);
  await expect(help).toBeHidden();
});

test('aide : proposée tant qu\'aucune image n\'est ouverte', async ({app}) => {
  const first = app.getByRole('button', {name: 'Première fois ? Voir l\'aide'});
  await first.click();
  await expect(app.getByRole('dialog', {name: 'Aide'})).toBeVisible();
  await app.keyboard.press('Escape');
  await open(app, image('vert.png', 100, 100, GREEN));
  await expect(first).toBeHidden();
});

test('aide : les noms cités existent dans l\'application', async ({app}) => {
  const {quoted, labels} = await app.evaluate(() => {
    const help = document.getElementById('help'), text = help.textContent;
    help.remove();
    const labels = [...document.querySelectorAll('button, label, summary, option')].map(e => e.textContent).join('\n');
    return {quoted: [...text.matchAll(/« ([^»]+) »/g)].map(m => m[1]), labels};
  });
  const elsewhere = ['100 %', 'Taille réelle', 'Ajuster à la page'];   // réglages de l'imprimante
  expect(quoted.length).toBeGreaterThan(5);
  for (const name of quoted.filter(q => !elsewhere.includes(q))) expect(labels).toContain(name);
});
