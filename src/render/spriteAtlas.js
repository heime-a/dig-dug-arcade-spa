import { SPRITE_COLORS } from '../data/palettes.js';
import { SPRITES, FONT_8X8 } from '../data/sprites.js';

function createOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function bakeMatrix(rows, flipX = false, rotateDeg = 0) {
  const h = rows.length;
  const w = rows[0].length;
  const src = createOffscreen(w, h);
  const sctx = src.getContext('2d');

  for (let y = 0; y < h; y++) {
    const line = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = line[x];
      const color = SPRITE_COLORS[ch];
      if (!color) continue;
      sctx.fillStyle = color;
      const dx = flipX ? w - 1 - x : x;
      sctx.fillRect(dx, y, 1, 1);
    }
  }

  if (!rotateDeg) return src;

  const out = createOffscreen(h, w);
  const octx = out.getContext('2d');
  octx.translate(out.width / 2, out.height / 2);
  octx.rotate((rotateDeg * Math.PI) / 180);
  octx.drawImage(src, -w / 2, -h / 2);
  return out;
}

export class SpriteAtlas {
  constructor() {
    this.sprites = new Map();
    this.fontCache = new Map();
    this._bakeAll();
  }

  _bakeAll() {
    for (const [name, matrix] of Object.entries(SPRITES)) {
      this.sprites.set(`${name}:R`, bakeMatrix(matrix, false, 0));
      this.sprites.set(`${name}:L`, bakeMatrix(matrix, true, 0));
      if (name.startsWith('taizo_walk') || name.startsWith('taizo_dig') || name === 'taizo_pump') {
        this.sprites.set(`${name}:U`, bakeMatrix(matrix, false, -90));
        this.sprites.set(`${name}:D`, bakeMatrix(matrix, false, 90));
      }
    }
  }

  get(name, orient = 'R') {
    return this.sprites.get(`${name}:${orient}`) || this.sprites.get(`${name}:R`);
  }

  _getGlyph(ch, color) {
    const upper = ch.toUpperCase();
    const key = `${upper}:${color}`;
    let canvas = this.fontCache.get(key);
    if (canvas) return canvas;

    const pattern = FONT_8X8[upper] || FONT_8X8[' '];
    canvas = createOffscreen(8, 8);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    for (let y = 0; y < 8; y++) {
      const row = pattern[y];
      for (let x = 0; x < 8; x++) {
        if (row[x] === '#') ctx.fillRect(x, y, 1, 1);
      }
    }
    this.fontCache.set(key, canvas);
    return canvas;
  }

  drawText(ctx, text, x, y, color = '#ffffff', align = 'left') {
    const str = String(text);
    const width = str.length * 8;
    let startX = Math.round(x);
    if (align === 'center') startX = Math.round(x - width / 2);
    else if (align === 'right') startX = Math.round(x - width);

    const py = Math.round(y);
    for (let i = 0; i < str.length; i++) {
      const glyph = this._getGlyph(str[i], color);
      ctx.drawImage(glyph, startX + i * 8, py);
    }
  }
}
