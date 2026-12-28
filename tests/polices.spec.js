const fs = require('node:fs');
const path = require('node:path');
const {test, expect, ready, saved, font, save} = require('./commun');

const box = (app, fn) => app.evaluate(fn);

test('polices intégrées : toutes chargées, distinctes, avec les accents français', async ({app}) => {
  const result = await box(app, () => {
    const draw = (font, text) => {
      const c = canvasOf(900, 90), ctx = c.getContext('2d');
      ctx.font = `50px ${font}`;
      ctx.fillText(text, 10, 60);
      return c.toDataURL();
    };
    const missing = [], looks = new Set();
    for (const k of EMBEDDED) {
      // un caractère absent serait dessiné par la police de secours, et changerait avec elle
      for (const ch of "AZaz09ÀÂÇÉÈÊËÎÏÔÙÛàâçéèêëîïôùûœŒ€&!?'’-")
        if (draw(`"badge-${k}", monospace`, ch) !== draw(`"badge-${k}", serif`, ch)) missing.push(k + ' ' + ch);
      looks.add(draw(FONTS[k], 'Badge 2027'));
    }
    return {missing, looks: looks.size, count: EMBEDDED.length, options: [...fontInputs].map(o => o.value).filter(v => !(v in FONTS))};
  });
  expect(result).toEqual({missing: [], looks: 12, count: 12, options: []});
});

test('police intégrée : gras sans objet, retrouvée dès le rechargement', async ({app}) => {
  await app.locator('#texts > summary').click();
  await app.locator('#textMid').fill('Marie');
  await expect(app.locator('#bold')).toBeEnabled();
  await font(app, 'surf');
  await expect(app.locator('#bold')).toBeDisabled();
  const picture = () => box(app, () => { const c = newCanvas(300); drawBadge(mmContext(c, st.cut)); return c.toDataURL(); });
  const before = await picture();
  await saved(app);
  await app.reload();
  await ready(app);
  await expect(app.locator('#fontName')).toHaveText('Surf');
  expect(await picture()).toBe(before);
  await save(app, '#export');
  await app.locator('#tabSheet').click();
  expect(JSON.parse(fs.readFileSync((await save(app, '#saveFile')).path)).version).toBe(5);
});

test('grandes tailles : une initiale remplit le badge, un arc dépasse 8 mm, jamais hors de la face', async ({app}) => {
  await app.locator('#texts > summary').click();
  await app.locator('#textColor').fill('#ff0080');
  await app.locator('#outline').fill('0');
  const extent = () => box(app, () => {
    const n = 640, ctx = mmContext(newCanvas(n), st.cut);
    drawBadge(ctx);
    const p = ctx.getImageData(0, 0, n, n).data;
    let far = 0, top = n, bottom = 0;
    for (let i = 0; i < n * n; i++) if (p[4 * i] > 200 && p[4 * i + 1] < 80) {
      const y = Math.floor(i / n);
      far = Math.max(far, Math.hypot(i % n - n / 2, y - n / 2)); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return {far: far / n * st.cut, height: (bottom - top) / n * st.cut};
  });
  for (const name of ['sans', 'epaisse', 'elegante', 'surf']) {
    await font(app, name);
    await app.locator('#textMid').fill('A');
    await app.locator('#sizeMid').fill('40');
    let e = await extent();
    expect(e.far).toBeLessThan(15.2);
    expect(e.height).toBeGreaterThan(17);
    await app.locator('#textMid').fill('');
    for (const k of ['Top', 'Bot']) {
      await app.locator('#text' + k).fill('ABC');
      await app.locator('#size' + k).fill('10');
      e = await extent();
      expect(e.far).toBeLessThan(15.2);
      await app.locator('#text' + k).fill('');
    }
  }
  await font(app, 'sans');
  await app.locator('#textTop').fill('ABC');
  expect(await box(app, () => textLayout('Top').size)).toBeGreaterThan(8);
  await expect(app.locator('#textHint')).toContainText('« ABC » réduit à');
});

test('liste des polices : chaque nom dans sa police, choix au clavier', async ({app}) => {
  await app.locator('#texts > summary').click();
  await app.locator('#fonts summary').click();
  const looks = await box(app, () => [...document.querySelectorAll('.fonts span')].map(e => getComputedStyle(e).fontFamily));
  expect(looks.length).toBe(16);
  expect(new Set(looks).size).toBe(16);
  await app.getByRole('radio', {name: 'Moderne'}).focus();
  await app.keyboard.press('Space');
  await app.keyboard.press('ArrowDown');
  await expect(app.getByRole('radio', {name: 'Ronde'})).toBeChecked();
  await expect(app.locator('#fontName')).toHaveText('Ronde');
  expect(await box(app, () => st.font)).toBe('ronde');
  const cut = await box(app, () => [...document.querySelectorAll('.fonts label')].filter(e => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 8).map(e => e.textContent));
  expect(cut).toEqual([]);
});

test('autoriser à dépasser : taille demandée respectée, jusque sur la couronne', async ({app}) => {
  await app.locator('#texts > summary').click();
  await app.locator('#textColor').fill('#ff0080');
  await app.locator('#outline').fill('0');
  await app.locator('#textMid').fill('Marie');
  await app.locator('#sizeMid').fill('25');
  const size = () => box(app, () => textLayout('Mid').size);
  expect(await size()).toBeLessThan(17);
  await expect(app.locator('#textHint')).toContainText('autorise-le à dépasser');
  await app.locator('#overflow').check();
  expect(await size()).toBe(25);
  await expect(app.locator('#textHint')).toBeEmpty();
  for (const ring of ['image', 'color']) {   // une couronne unie ne coupe pas le texte
    await app.locator(`[name=ring][value=${ring}]`).check();
    const far = await box(app, () => {
      const n = 440, ctx = mmContext(newCanvas(n), st.cut), p = (drawBadge(ctx), ctx.getImageData(0, 0, n, n).data);
      let far = 0;
      for (let i = 0; i < n * n; i++) if (p[4 * i] > 200 && p[4 * i + 1] < 80) far = Math.max(far, Math.hypot(i % n - n / 2, Math.floor(i / n) - n / 2) / 10);
      return far;
    });
    expect(far).toBeGreaterThan(20);
  }
  await saved(app);
  await app.reload();
  await ready(app);
  await expect(app.locator('#overflow')).toBeChecked();
  await app.locator('#texts > summary').click();
  await app.locator('#overflow').uncheck();
  expect(await size()).toBeLessThan(17);
});

test('taille du fichier : sous la limite du site interne', () => {
  expect(fs.statSync(path.join(__dirname, '..', 'badges.html')).size).toBeLessThan(1000000);
});
