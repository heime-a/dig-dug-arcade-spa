import {
  NATIVE_WIDTH,
  DIRT_TOP_ROW,
  DIRT_ROWS,
  CELL_SIZE,
  SUBCELLS_PER_CELL,
  SUBCELL_PX,
  GRID_COLS,
  getStratumForRow,
} from '../core/constants.js';
import { EARTH_PALETTES, SKY_BLUE, TUNNEL_BLACK } from '../data/palettes.js';

/**
 * Maintains an offscreen 224x240 pixel canvas for the 4-stratum underground earth.
 * Uses organic pixel-scattered Namco soil speckles (no horizontal striping),
 * scalloped sky-to-dirt top crust (no green grass bar), and rounded bevels on tunnels.
 */
export class TerrainCanvas {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = NATIVE_WIDTH;
    this.canvas.height = DIRT_ROWS * CELL_SIZE; // 240 px
    this.ctx = this.canvas.getContext('2d');
    this.currentPaletteIndex = -1;
  }

  // Deterministic pseudo-random stipple hash across every single (x, y) pixel
  _stippleHash(px, py) {
    let n = (px * 374761393 + py * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) % 100;
  }

  _drawCell(terrain, col, row, palette) {
    const ctx = this.ctx;
    const stratumIdx = getStratumForRow(row);
    const stratum = palette.strata[stratumIdx];

    const px0 = col * CELL_SIZE;
    const py0 = (row - DIRT_TOP_ROW) * CELL_SIZE;
    const sx0 = col * SUBCELLS_PER_CELL;
    const sy0 = (row - DIRT_TOP_ROW) * SUBCELLS_PER_CELL;

    // 1. Fill tunnel black underneath
    ctx.fillStyle = TUNNEL_BLACK;
    ctx.fillRect(px0, py0, CELL_SIZE, CELL_SIZE);

    // 2. Render each 4x4 sub-cell that still contains solid dirt
    for (let dy = 0; dy < SUBCELLS_PER_CELL; dy++) {
      for (let dx = 0; dx < SUBCELLS_PER_CELL; dx++) {
        const sx = sx0 + dx;
        const sy = sy0 + dy;
        if (terrain.getSubDirt(sx, sy) === 0) continue;

        const subX = px0 + dx * SUBCELL_PX;
        const subY = py0 + dy * SUBCELL_PX;

        // Base stratum fill
        ctx.fillStyle = stratum.base;
        ctx.fillRect(subX, subY, SUBCELL_PX, SUBCELL_PX);

        // Organic 1x1 & 2x1 scattered soil pebbles across BOTH even and odd rows
        for (let oy = 0; oy < SUBCELL_PX; oy++) {
          for (let ox = 0; ox < SUBCELL_PX; ox++) {
            const h = this._stippleHash(subX + ox, subY + oy);
            if (h < 6) {
              ctx.fillStyle = stratum.dark;
              ctx.fillRect(subX + ox, subY + oy, (h & 1) ? 2 : 1, 1);
            } else if (h >= 96) {
              ctx.fillStyle = stratum.light;
              ctx.fillRect(subX + ox, subY + oy, 1, 1);
            }
          }
        }

        // Authentic Namco bumpy/scalloped sky-to-dirt surface crust (NO green grass bar!)
        if (sy === 0) {
          for (let ox = 0; ox < SUBCELL_PX; ox++) {
            const gx = subX + ox;
            // Gentle 8px organic rolling ridge along the surface horizon
            const ridge = [1, 0, 0, 0, 1, 1, 0, 0][gx & 7];
            if (ridge === 1) {
              ctx.fillStyle = SKY_BLUE;
              ctx.fillRect(gx, subY, 1, 1);
              ctx.fillStyle = palette.crustTop;
              ctx.fillRect(gx, subY + 1, 1, 1);
            } else {
              ctx.fillStyle = palette.crustTop;
              ctx.fillRect(gx, subY, 1, 1);
              ctx.fillStyle = palette.crustShade;
              ctx.fillRect(gx, subY + 1, 1, 1);
            }
          }
        }

        // Crisp 1px dark soil bevel wherever solid dirt borders an open tunnel sub-cell
        const openN = sy > 0 && terrain.getSubDirt(sx, sy - 1) === 0;
        const openS = terrain.getSubDirt(sx, sy + 1) === 0;
        const openW = sx > 0 && terrain.getSubDirt(sx - 1, sy) === 0;
        const openE = sx < GRID_COLS * SUBCELLS_PER_CELL - 1 && terrain.getSubDirt(sx + 1, sy) === 0;

        ctx.fillStyle = stratum.rim;
        if (openN) ctx.fillRect(subX, subY, SUBCELL_PX, 1);
        if (openS) ctx.fillRect(subX, subY + SUBCELL_PX - 1, SUBCELL_PX, 1);
        if (openW) ctx.fillRect(subX, subY, 1, SUBCELL_PX);
        if (openE) ctx.fillRect(subX + SUBCELL_PX - 1, subY, 1, SUBCELL_PX);

        // Smooth 3px quarter-round curve wherever solid dirt forms a tunnel end-cap corner
        if (openN && openW) {
          ctx.fillStyle = TUNNEL_BLACK;
          ctx.fillRect(subX, subY, 2, 1);
          ctx.fillRect(subX, subY + 1, 1, 1);
          ctx.fillStyle = stratum.rim;
          ctx.fillRect(subX + 2, subY, 1, 1);
          ctx.fillRect(subX + 1, subY + 1, 1, 1);
          ctx.fillRect(subX, subY + 2, 1, 1);
        }
        if (openN && openE) {
          ctx.fillStyle = TUNNEL_BLACK;
          ctx.fillRect(subX + 2, subY, 2, 1);
          ctx.fillRect(subX + 3, subY + 1, 1, 1);
          ctx.fillStyle = stratum.rim;
          ctx.fillRect(subX + 1, subY, 1, 1);
          ctx.fillRect(subX + 2, subY + 1, 1, 1);
          ctx.fillRect(subX + 3, subY + 2, 1, 1);
        }
        if (openS && openW) {
          ctx.fillStyle = TUNNEL_BLACK;
          ctx.fillRect(subX, subY + 3, 2, 1);
          ctx.fillRect(subX, subY + 2, 1, 1);
          ctx.fillStyle = stratum.rim;
          ctx.fillRect(subX + 2, subY + 3, 1, 1);
          ctx.fillRect(subX + 1, subY + 2, 1, 1);
          ctx.fillRect(subX, subY + 1, 1, 1);
        }
        if (openS && openE) {
          ctx.fillStyle = TUNNEL_BLACK;
          ctx.fillRect(subX + 2, subY + 3, 2, 1);
          ctx.fillRect(subX + 3, subY + 2, 1, 1);
          ctx.fillStyle = stratum.rim;
          ctx.fillRect(subX + 1, subY + 3, 1, 1);
          ctx.fillRect(subX + 2, subY + 2, 1, 1);
          ctx.fillRect(subX + 3, subY + 1, 1, 1);
        }
      }
    }
  }

  sync(terrain, paletteIndex) {
    const palette = EARTH_PALETTES[paletteIndex % EARTH_PALETTES.length];
    const dirty = terrain.consumeDirtyCells();
    const paletteChanged = paletteIndex !== this.currentPaletteIndex;

    if (dirty.fullRedraw || paletteChanged) {
      this.currentPaletteIndex = paletteIndex;
      for (let r = DIRT_TOP_ROW; r < DIRT_TOP_ROW + DIRT_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          this._drawCell(terrain, c, r, palette);
        }
      }
      return;
    }

    if (dirty.cells.length === 0) return;

    const toDraw = new Set();
    for (const idx of dirty.cells) {
      const col = idx % GRID_COLS;
      const row = DIRT_TOP_ROW + Math.floor(idx / GRID_COLS);
      for (const [nc, nr] of [
        [col, row],
        [col - 1, row],
        [col + 1, row],
        [col, row - 1],
        [col, row + 1],
      ]) {
        if (terrain.inDirtBounds(nc, nr)) {
          toDraw.add(terrain.cellIndex(nc, nr));
        }
      }
    }

    for (const idx of toDraw) {
      const col = idx % GRID_COLS;
      const row = DIRT_TOP_ROW + Math.floor(idx / GRID_COLS);
      this._drawCell(terrain, col, row, palette);
    }
  }
}
