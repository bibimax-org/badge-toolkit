/* Fabrique les images d'essai et relit les fichiers produits, sans dépendance. */
const zlib = require('node:zlib');
const fs = require('node:fs');

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
}

/* Image prête pour setInputFiles ; color = [r, v, b], ou une fonction (x, y) qui le rend */
function image(name, w, h, color) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4);
  head[8] = 8; head[9] = 2;   // 8 bits, RVB
  const at = typeof color === 'function' ? color : () => color, rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(0);
    for (let x = 0; x < w; x++) rows.push(...at(x, y));
  }
  const buffer = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head),
    chunk('IDAT', zlib.deflateSync(Buffer.from(rows))), chunk('IEND', Buffer.alloc(0)),
  ]);
  return {name, mimeType: 'image/png', buffer};
}

/* Taille, résolution et pixels du PNG exporté ; points = [x, y] en mm depuis le centre, ou x seul */
async function readPng(page, path, points) {
  const buf = fs.readFileSync(path);
  const at = buf.indexOf('pHYs');
  const pixels = await page.evaluate(async ([b64, points]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const px = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
    return {corner: px(0, 0), at: points.map(p => [p].flat()).map(([x, y = 0]) => px(Math.floor((x / 44 + .5) * c.width), Math.floor((y / 44 + .5) * c.height)))};
  }, [buf.toString('base64'), points]);
  return {
    width: buf.readUInt32BE(16), height: buf.readUInt32BE(20),
    dpi: at < 0 ? null : Math.round(buf.readUInt32BE(at + 4) * .0254),
    ...pixels,
  };
}

/* Pages du PDF : images et segments, en mm depuis le coin haut gauche */
function readPdf(path) {
  const buf = fs.readFileSync(path), raw = buf.toString('latin1'), pages = [];
  const mm = pt => pt * 25.4 / 72, num = '(-?[\\d.]+)';
  for (const m of raw.matchAll(/<<([^]*?)>>\s*stream\r?\n/g)) {
    if (/\/Subtype/.test(m[1])) continue;   // images et polices
    const start = m.index + m[0].length;
    let data = buf.subarray(start, raw.indexOf('endstream', start));
    if (/FlateDecode/.test(m[1])) data = zlib.inflateSync(data);
    const ops = data.toString('latin1');
    const images = [...ops.matchAll(new RegExp(`${num} 0 0 ${num} ${num} ${num} cm`, 'g'))].map(o => {
      const [w, h, x, y] = o.slice(1).map(v => mm(+v));
      return {w, h, x: x + w / 2, y: 297 - y - h / 2};
    });
    const lines = [...ops.matchAll(new RegExp(`${num} ${num} m\\s+${num} ${num} l`, 'g'))].map(o => {
      const [x1, y1, x2, y2] = o.slice(1).map(v => mm(+v));
      return {x: x1, length: Math.hypot(x2 - x1, y2 - y1)};
    });
    if (images.length || lines.length) pages.push({images, lines});
  }
  return {pages, noScaling: /\/PrintScaling\s*\/None/.test(raw)};
}

module.exports = {image, readPng, readPdf};
