import {
  GRID_COLS,
  DIRT_TOP_ROW,
  DIRT_BOTTOM_ROW,
  DIRT_ROWS,
  SKY_ROW,
  CELL_SIZE,
  SUBCELLS_PER_CELL,
  SUBCELL_PX,
  SUB_WIDTH,
  SUB_HEIGHT,
  START_COL,
  START_ROW,
  DIR,
  DIR_VEC,
} from './constants.js';

// Bit flags for open cardinal exits on each macro-cell
export const EDGE = Object.freeze({
  N: 1,
  S: 2,
  W: 4,
  E: 8,
});

/**
 * Dual-resolution excavation field:
 * 1. Logical 14x15 grid of macro-cells (rows 2..16) with `dug` state & N/S/E/W passage flags.
 * 2. Visual 56x60 sub-cell mask (4x4 px per sub-cell) carved smoothly by Taizo's movement,
 *    leaving organic rounded tunnel ends and thin dirt walls between parallel tunnels.
 */
export class Terrain {
  constructor() {
    // 0 = solid dirt, 1 = excavated tunnel
    this.cells = new Uint8Array(GRID_COLS * DIRT_ROWS);
    // Cardinal connectivity bitmask per cell (for tunnel navigation)
    this.edges = new Uint8Array(GRID_COLS * DIRT_ROWS);
    // 1 = solid dirt, 0 = carved tunnel
    this.subDirt = new Uint8Array(SUB_WIDTH * SUB_HEIGHT);
    // Dirty cells awaiting canvas repaint
    this.dirtyCells = new Set();
    this.fullRedraw = true;
    this.reset();
  }

  reset() {
    this.cells.fill(0);
    this.edges.fill(0);
    this.subDirt.fill(1);
    this.dirtyCells.clear();
    this.fullRedraw = true;
  }

  cellIndex(col, row) {
    return (row - DIRT_TOP_ROW) * GRID_COLS + col;
  }

  inDirtBounds(col, row) {
    return col >= 0 && col < GRID_COLS && row >= DIRT_TOP_ROW && row <= DIRT_BOTTOM_ROW;
  }

  inPlayBounds(col, row) {
    return col >= 0 && col < GRID_COLS && row >= SKY_ROW && row <= DIRT_BOTTOM_ROW;
  }

  isCellDug(col, row) {
    if (row === SKY_ROW) return col >= 0 && col < GRID_COLS;
    if (!this.inDirtBounds(col, row)) return false;
    return this.cells[this.cellIndex(col, row)] === 1;
  }

  isSolidDirtAtCell(col, row) {
    if (row <= SKY_ROW) return false;
    if (!this.inDirtBounds(col, row)) return true;
    return this.cells[this.cellIndex(col, row)] === 0;
  }

  getSubDirt(sx, sy) {
    if (sy < 0) return 0; // Sky
    if (sx < 0 || sx >= SUB_WIDTH || sy >= SUB_HEIGHT) return 1;
    return this.subDirt[sy * SUB_WIDTH + sx];
  }

  setSubDirt(sx, sy, val) {
    if (sx < 0 || sx >= SUB_WIDTH || sy < 0 || sy >= SUB_HEIGHT) return;
    const idx = sy * SUB_WIDTH + sx;
    if (this.subDirt[idx] !== val) {
      this.subDirt[idx] = val;
      const col = Math.floor(sx / SUBCELLS_PER_CELL);
      const row = DIRT_TOP_ROW + Math.floor(sy / SUBCELLS_PER_CELL);
      this.markCellDirty(col, row);
    }
  }

  markCellDirty(col, row) {
    if (this.inDirtBounds(col, row)) {
      this.dirtyCells.add(this.cellIndex(col, row));
    }
  }

  /**
   * Pre-carves a macro-cell completely (with slightly rounded inner corners for arcade look)
   * and connects it to adjacent dug neighbors.
   */
  carveCell(col, row, roundCorners = true) {
    if (!this.inDirtBounds(col, row)) return false;
    const idx = this.cellIndex(col, row);
    const wasUndug = this.cells[idx] === 0;
    this.cells[idx] = 1;

    const sx0 = col * SUBCELLS_PER_CELL;
    const sy0 = (row - DIRT_TOP_ROW) * SUBCELLS_PER_CELL;

    for (let dy = 0; dy < SUBCELLS_PER_CELL; dy++) {
      for (let dx = 0; dx < SUBCELLS_PER_CELL; dx++) {
        // Leave subtle corner nubs if roundCorners and not connected on both sides
        const isCorner = (dx === 0 || dx === 3) && (dy === 0 || dy === 3);
        if (roundCorners && isCorner) continue;
        this.setSubDirt(sx0 + dx, sy0 + dy, 0);
      }
    }

    // Automatically open seam with any adjacent dug cell (or sky on row 2)
    this.syncCellEdges(col, row);
    this.markCellDirty(col, row);
    return wasUndug;
  }

  /**
   * Connects two orthogonally adjacent dug cells and clears their shared sub-cell seam.
   */
  connectCells(c1, r1, c2, r2) {
    if (!this.inPlayBounds(c1, r1) || !this.inPlayBounds(c2, r2)) return;
    const dc = c2 - c1;
    const dr = r2 - r1;
    if (Math.abs(dc) + Math.abs(dr) !== 1) return;

    if (this.inDirtBounds(c1, r1)) {
      const i1 = this.cellIndex(c1, r1);
      if (dc === 1) this.edges[i1] |= EDGE.E;
      if (dc === -1) this.edges[i1] |= EDGE.W;
      if (dr === 1) this.edges[i1] |= EDGE.S;
      if (dr === -1) this.edges[i1] |= EDGE.N;
    }
    if (this.inDirtBounds(c2, r2)) {
      const i2 = this.cellIndex(c2, r2);
      if (dc === 1) this.edges[i2] |= EDGE.W;
      if (dc === -1) this.edges[i2] |= EDGE.E;
      if (dr === 1) this.edges[i2] |= EDGE.N;
      if (dr === -1) this.edges[i2] |= EDGE.S;
    }

    // Clear the full shared wall between connected dug cells so straight tunnels are smooth
    // (leaving rounded corners only on dead-end caps and outer turns!)
    if (this.inDirtBounds(c1, r1) && this.inDirtBounds(c2, r2)) {
      const sx1 = c1 * SUBCELLS_PER_CELL;
      const sy1 = (r1 - DIRT_TOP_ROW) * SUBCELLS_PER_CELL;
      const sx2 = c2 * SUBCELLS_PER_CELL;
      const sy2 = (r2 - DIRT_TOP_ROW) * SUBCELLS_PER_CELL;
      if (dc === 1) {
        for (let k = 0; k < SUBCELLS_PER_CELL; k++) {
          this.setSubDirt(sx1 + 3, sy1 + k, 0);
          this.setSubDirt(sx2, sy2 + k, 0);
        }
      } else if (dc === -1) {
        for (let k = 0; k < SUBCELLS_PER_CELL; k++) {
          this.setSubDirt(sx1, sy1 + k, 0);
          this.setSubDirt(sx2 + 3, sy2 + k, 0);
        }
      } else if (dr === 1) {
        for (let k = 0; k < SUBCELLS_PER_CELL; k++) {
          this.setSubDirt(sx1 + k, sy1 + 3, 0);
          this.setSubDirt(sx2 + k, sy2, 0);
        }
      } else if (dr === -1) {
        for (let k = 0; k < SUBCELLS_PER_CELL; k++) {
          this.setSubDirt(sx1 + k, sy1, 0);
          this.setSubDirt(sx2 + k, sy2 + 3, 0);
        }
      }
    } else if (r1 === SKY_ROW && r2 === DIRT_TOP_ROW) {
      const sx = c2 * SUBCELLS_PER_CELL;
      for (let k = 0; k < SUBCELLS_PER_CELL; k++) {
        this.setSubDirt(sx + k, 0, 0);
      }
    } else if (r2 === SKY_ROW && r1 === DIRT_TOP_ROW) {
      const sx = c1 * SUBCELLS_PER_CELL;
      for (let k = 0; k < SUBCELLS_PER_CELL; k++) {
        this.setSubDirt(sx + k, 0, 0);
      }
    }
  }

  syncCellEdges(col, row) {
    if (!this.inDirtBounds(col, row)) return;
    const neighbors = [
      [col, row - 1],
      [col, row + 1],
      [col - 1, row],
      [col + 1, row],
    ];
    for (const [nc, nr] of neighbors) {
      if (this.isCellDug(nc, nr)) {
        this.connectCells(col, row, nc, nr);
      }
    }
  }

  /**
   * Initializes a stage's pre-dug tunnels: center shaft + center room + enemy pockets.
   */
  loadStageTunnels(tunnelCells, includeEntryShaft = true) {
    this.reset();
    if (includeEntryShaft) {
      // Vertical entry shaft from surface down to center room
      for (let r = DIRT_TOP_ROW; r <= START_ROW; r++) {
        this.carveCell(START_COL, r, true);
      }
      // 3-wide center room
      this.carveCell(START_COL - 1, START_ROW, true);
      this.carveCell(START_COL, START_ROW, true);
      this.carveCell(START_COL + 1, START_ROW, true);
    }

    for (const cell of tunnelCells) {
      this.carveCell(cell.col, cell.row, true);
    }

    this.fullRedraw = true;
  }

  /**
   * Smoothly excavates sub-cells around a moving actor's 16x16 box (x, y top-left).
   * Returns number of newly excavated macro-cells (each worth +10 pts).
   */
  excavateAtPixel(x, y, dir = DIR.NONE) {
    const cx = x + CELL_SIZE / 2;
    const cy = y + CELL_SIZE / 2;

    // Carve an authentic ~14px-wide rounded diamond/capsule centered on Taizo
    // so parallel tunnels separated by 1 row/col still show crisp 2-4px dirt rims.
    const dirtOriginY = DIRT_TOP_ROW * CELL_SIZE;
    const minSx = Math.max(0, Math.floor((x + 1) / SUBCELL_PX));
    const maxSx = Math.min(SUB_WIDTH - 1, Math.floor((x + CELL_SIZE - 2) / SUBCELL_PX));
    const minSy = Math.max(0, Math.floor((y + 1 - dirtOriginY) / SUBCELL_PX));
    const maxSy = Math.min(SUB_HEIGHT - 1, Math.floor((y + CELL_SIZE - 2 - dirtOriginY) / SUBCELL_PX));

    let dugAnySubcell = false;
    for (let sy = minSy; sy <= maxSy; sy++) {
      const subCenterY = dirtOriginY + (sy + 0.5) * SUBCELL_PX;
      const dy = subCenterY - cy;
      for (let sx = minSx; sx <= maxSx; sx++) {
        const subCenterX = (sx + 0.5) * SUBCELL_PX;
        const dx = subCenterX - cx;
        // Rounded capsule check (clips extreme 4px corners for organic arcade edges)
        if (dx * dx + dy * dy <= 7.6 * 7.6) {
          if (this.getSubDirt(sx, sy) === 1) {
            this.setSubDirt(sx, sy, 0);
            dugAnySubcell = true;
          }
        }
      }
    }

    // Check if the macro-cell under actor center is now excavated
    const col = Math.floor(cx / CELL_SIZE);
    const row = Math.floor(cy / CELL_SIZE);
    let newlyDugCells = 0;

    if (this.inDirtBounds(col, row)) {
      const cellCenterX = col * CELL_SIZE + CELL_SIZE / 2;
      const cellCenterY = row * CELL_SIZE + CELL_SIZE / 2;
      // Mark macro-cell as dug once Taizo reaches within 4px of its center
      if (Math.abs(cx - cellCenterX) <= 4.5 && Math.abs(cy - cellCenterY) <= 4.5) {
        const idx = this.cellIndex(col, row);
        if (this.cells[idx] === 0) {
          this.cells[idx] = 1;
          newlyDugCells++;
        }
        this.syncCellEdges(col, row);
      }

      // Connect previous cell along movement axis if both are dug
      if (dir !== DIR.NONE) {
        const vec = DIR_VEC[dir];
        const prevCol = col - vec.dx;
        const prevRow = row - vec.dy;
        if (this.isCellDug(col, row) && this.isCellDug(prevCol, prevRow)) {
          this.connectCells(prevCol, prevRow, col, row);
        }
      }
    }

    return { newlyDugCells, dugAnySubcell };
  }

  /**
   * Checks whether solid dirt exists directly at a pixel coordinate.
   */
  isPixelSolidDirt(px, py) {
    const dirtOriginY = DIRT_TOP_ROW * CELL_SIZE;
    if (py < dirtOriginY) return false;
    const sx = Math.floor(px / SUBCELL_PX);
    const sy = Math.floor((py - dirtOriginY) / SUBCELL_PX);
    return this.getSubDirt(sx, sy) === 1;
  }

  /**
   * Checks if there is an open tunnel step from (col, row) in direction `dir`.
   */
  canTraverseTunnel(col, row, dir) {
    const vec = DIR_VEC[dir];
    const nc = col + vec.dx;
    const nr = row + vec.dy;
    if (!this.inPlayBounds(nc, nr)) return false;

    // Surface lane (row 1) is open horizontally; can drop into row 2 if dug
    if (row === SKY_ROW && nr === SKY_ROW) return true;
    if (row === SKY_ROW && nr === DIRT_TOP_ROW) return this.isCellDug(nc, nr);
    if (row === DIRT_TOP_ROW && nr === SKY_ROW) return this.isCellDug(col, row);

    if (!this.isCellDug(col, row) || !this.isCellDug(nc, nr)) return false;

    const e = this.edges[this.cellIndex(col, row)];
    if (dir === DIR.UP) return (e & EDGE.N) !== 0;
    if (dir === DIR.DOWN) return (e & EDGE.S) !== 0;
    if (dir === DIR.LEFT) return (e & EDGE.W) !== 0;
    if (dir === DIR.RIGHT) return (e & EDGE.E) !== 0;
    return false;
  }

  /**
   * BFS next step along dug tunnels from (startCol, startRow) toward (targetCol, targetRow).
   * Returns { dir, distance } or null if unreachable through open tunnels.
   */
  findNextTunnelDirection(startCol, startRow, targetCol, targetRow, forbiddenDir = DIR.NONE) {
    if (startCol === targetCol && startRow === targetRow) {
      return { dir: DIR.NONE, distance: 0 };
    }

    const totalRows = DIRT_BOTTOM_ROW + 1;
    const visited = new Uint8Array(GRID_COLS * totalRows);
    const queue = [];

    const dirs = [DIR.UP, DIR.LEFT, DIR.DOWN, DIR.RIGHT];
    visited[startRow * GRID_COLS + startCol] = 1;

    for (const dir of dirs) {
      if (dir === forbiddenDir) continue;
      if (!this.canTraverseTunnel(startCol, startRow, dir)) continue;
      const v = DIR_VEC[dir];
      const nc = startCol + v.dx;
      const nr = startRow + v.dy;
      const key = nr * GRID_COLS + nc;
      if (nc === targetCol && nr === targetRow) {
        return { dir, distance: 1 };
      }
      visited[key] = 1;
      queue.push({ col: nc, row: nr, firstDir: dir, dist: 1 });
    }

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      for (const dir of dirs) {
        if (!this.canTraverseTunnel(cur.col, cur.row, dir)) continue;
        const v = DIR_VEC[dir];
        const nc = cur.col + v.dx;
        const nr = cur.row + v.dy;
        const key = nr * GRID_COLS + nc;
        if (visited[key]) continue;
        if (nc === targetCol && nr === targetRow) {
          return { dir: cur.firstDir, distance: cur.dist + 1 };
        }
        visited[key] = 1;
        queue.push({ col: nc, row: nr, firstDir: cur.firstDir, dist: cur.dist + 1 });
      }
    }

    return null;
  }

  /**
   * Measures how many solid pixels lie along a straight ray from (x, y) in `dir` up to maxDist.
   * Used for arcade-accurate thin-wall piercing for both Taizo's pump and Fygar's flame.
   */
  measureRayDirtThickness(startX, startY, dir, maxDist) {
    const v = DIR_VEC[dir];
    let solidPx = 0;
    let firstSolidAt = -1;
    for (let d = 2; d <= maxDist; d += 2) {
      const px = startX + v.dx * d;
      const py = startY + v.dy * d;
      if (px < 0 || px >= GRID_COLS * CELL_SIZE || py < SKY_ROW * CELL_SIZE || py >= (DIRT_BOTTOM_ROW + 1) * CELL_SIZE) {
        return { blockedAt: d, solidPx: 999, hitEdge: true };
      }
      if (this.isPixelSolidDirt(px, py)) {
        if (firstSolidAt === -1) firstSolidAt = d;
        solidPx += 2;
      } else if (solidPx > 0) {
        // Exited thin wall back into open tunnel!
        return { blockedAt: -1, solidPx, firstSolidAt, exitedWallAt: d };
      }
    }
    return { blockedAt: firstSolidAt, solidPx, firstSolidAt };
  }

  consumeDirtyCells() {
    const result = { fullRedraw: this.fullRedraw, cells: Array.from(this.dirtyCells) };
    this.fullRedraw = false;
    this.dirtyCells.clear();
    return result;
  }
}
