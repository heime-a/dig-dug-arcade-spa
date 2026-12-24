// 15 Authentic Dig Dug Arcade Round Layouts (14 cols x 15 dirt rows: rows 2..16)
// Every stage automatically includes the center entry shaft (col 6, rows 1..9)
// and 3-wide center chamber (cols 5..7, row 9).
// Rounds 16+ repeat layouts 12..15 in 4-round waves (arcade behavior).
// Palette index rotates every 4 rounds: floor((round - 1) / 4) % 3.

// Helper to build horizontal or vertical pre-dug tunnel pockets
function hTunnel(colStart, colEnd, row) {
  const cells = [];
  for (let c = colStart; c <= colEnd; c++) cells.push({ col: c, row });
  return cells;
}

function vTunnel(col, rowStart, rowEnd) {
  const cells = [];
  for (let r = rowStart; r <= rowEnd; r++) cells.push({ col, row: r });
  return cells;
}

export const STAGE_LAYOUTS = [
  // Round 1 (Carrot) - Iconic arcade opening: 3 Pookas, 1 Fygar, 3 rocks
  {
    id: 1,
    tunnels: [
      ...hTunnel(1, 4, 4),      // Top-left Pooka pocket
      ...vTunnel(10, 4, 7),     // Top-right Pooka pocket
      ...hTunnel(8, 11, 13),    // Bottom-right Fygar pocket
      ...vTunnel(2, 11, 14),    // Bottom-left Pooka pocket
    ],
    rocks: [
      { col: 4, row: 2 },
      { col: 2, row: 7 },
      { col: 9, row: 9 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'right' },
      { type: 'pooka', col: 10, row: 5, dir: 'down' },
      { type: 'pooka', col: 2, row: 12, dir: 'up' },
      { type: 'fygar', col: 9, row: 13, dir: 'left' },
    ],
  },

  // Round 2 (Turnip) - 3 Pookas, 2 Fygars, 4 rocks
  {
    id: 2,
    tunnels: [
      ...hTunnel(1, 4, 3),
      ...vTunnel(11, 3, 6),
      ...hTunnel(1, 4, 12),
      ...hTunnel(9, 12, 11),
      ...hTunnel(5, 8, 15),
    ],
    rocks: [
      { col: 2, row: 5 },
      { col: 9, row: 3 },
      { col: 11, row: 8 },
      { col: 4, row: 13 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 3, dir: 'right' },
      { type: 'pooka', col: 11, row: 4, dir: 'down' },
      { type: 'pooka', col: 2, row: 12, dir: 'right' },
      { type: 'fygar', col: 10, row: 11, dir: 'left' },
      { type: 'fygar', col: 6, row: 15, dir: 'right' },
    ],
  },

  // Round 3 (Mushroom) - 3 Pookas, 2 Fygars, 4 rocks
  {
    id: 3,
    tunnels: [
      ...vTunnel(2, 3, 6),
      ...hTunnel(9, 12, 4),
      ...vTunnel(11, 9, 12),
      ...hTunnel(1, 4, 14),
      ...hTunnel(6, 9, 14),
    ],
    rocks: [
      { col: 4, row: 3 },
      { col: 10, row: 6 },
      { col: 3, row: 10 },
      { col: 8, row: 11 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'down' },
      { type: 'pooka', col: 10, row: 4, dir: 'left' },
      { type: 'pooka', col: 11, row: 10, dir: 'down' },
      { type: 'fygar', col: 2, row: 14, dir: 'right' },
      { type: 'fygar', col: 7, row: 14, dir: 'left' },
    ],
  },

  // Round 4 (Cucumber) - 4 Pookas, 2 Fygars, 4 rocks
  {
    id: 4,
    tunnels: [
      ...hTunnel(1, 4, 4),
      ...hTunnel(9, 12, 4),
      ...vTunnel(2, 9, 12),
      ...vTunnel(11, 9, 12),
      ...hTunnel(4, 9, 15),
    ],
    rocks: [
      { col: 3, row: 6 },
      { col: 10, row: 6 },
      { col: 5, row: 11 },
      { col: 8, row: 11 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'right' },
      { type: 'pooka', col: 11, row: 4, dir: 'left' },
      { type: 'pooka', col: 2, row: 10, dir: 'down' },
      { type: 'pooka', col: 11, row: 10, dir: 'down' },
      { type: 'fygar', col: 5, row: 15, dir: 'right' },
      { type: 'fygar', col: 8, row: 15, dir: 'left' },
    ],
  },

  // Round 5 (Cucumber, Palette 2!) - 4 Pookas, 2 Fygars, 4 rocks
  {
    id: 5,
    tunnels: [
      ...vTunnel(1, 3, 7),
      ...hTunnel(8, 12, 3),
      ...hTunnel(1, 4, 11),
      ...vTunnel(12, 8, 12),
      ...hTunnel(4, 8, 14),
    ],
    rocks: [
      { col: 3, row: 3 },
      { col: 10, row: 5 },
      { col: 3, row: 8 },
      { col: 9, row: 11 },
    ],
    enemies: [
      { type: 'pooka', col: 1, row: 4, dir: 'down' },
      { type: 'pooka', col: 10, row: 3, dir: 'left' },
      { type: 'pooka', col: 2, row: 11, dir: 'right' },
      { type: 'pooka', col: 12, row: 9, dir: 'down' },
      { type: 'fygar', col: 5, row: 14, dir: 'right' },
      { type: 'fygar', col: 7, row: 14, dir: 'left' },
    ],
  },

  // Round 6 (Eggplant) - 4 Pookas, 3 Fygars, 4 rocks
  {
    id: 6,
    tunnels: [
      ...hTunnel(1, 4, 3),
      ...hTunnel(9, 12, 3),
      ...vTunnel(1, 8, 12),
      ...vTunnel(12, 8, 12),
      ...hTunnel(3, 6, 15),
      ...hTunnel(8, 11, 15),
    ],
    rocks: [
      { col: 4, row: 5 },
      { col: 9, row: 5 },
      { col: 3, row: 11 },
      { col: 10, row: 11 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 3, dir: 'right' },
      { type: 'pooka', col: 11, row: 3, dir: 'left' },
      { type: 'pooka', col: 1, row: 9, dir: 'down' },
      { type: 'pooka', col: 12, row: 9, dir: 'down' },
      { type: 'fygar', col: 4, row: 15, dir: 'right' },
      { type: 'fygar', col: 10, row: 15, dir: 'left' },
      { type: 'fygar', col: 1, row: 11, dir: 'up' },
    ],
  },

  // Round 7 (Eggplant) - 4 Pookas, 3 Fygars, 5 rocks
  {
    id: 7,
    tunnels: [
      ...vTunnel(2, 3, 6),
      ...vTunnel(11, 3, 6),
      ...hTunnel(1, 4, 10),
      ...hTunnel(9, 12, 10),
      ...hTunnel(2, 5, 14),
      ...hTunnel(8, 11, 14),
    ],
    rocks: [
      { col: 4, row: 2 },
      { col: 9, row: 2 },
      { col: 2, row: 8 },
      { col: 11, row: 8 },
      { col: 6, row: 12 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'down' },
      { type: 'pooka', col: 11, row: 4, dir: 'down' },
      { type: 'pooka', col: 2, row: 10, dir: 'right' },
      { type: 'pooka', col: 11, row: 10, dir: 'left' },
      { type: 'fygar', col: 3, row: 14, dir: 'right' },
      { type: 'fygar', col: 10, row: 14, dir: 'left' },
      { type: 'fygar', col: 9, row: 10, dir: 'right' },
    ],
  },

  // Round 8 (Green Pepper) - 4 Pookas, 3 Fygars, 5 rocks
  {
    id: 8,
    tunnels: [
      ...hTunnel(1, 5, 3),
      ...hTunnel(8, 12, 5),
      ...vTunnel(2, 7, 11),
      ...vTunnel(11, 9, 13),
      ...hTunnel(1, 5, 15),
      ...hTunnel(7, 11, 15),
    ],
    rocks: [
      { col: 3, row: 5 },
      { col: 10, row: 2 },
      { col: 4, row: 11 },
      { col: 9, row: 11 },
      { col: 6, row: 13 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 3, dir: 'right' },
      { type: 'pooka', col: 4, row: 3, dir: 'left' },
      { type: 'pooka', col: 10, row: 5, dir: 'left' },
      { type: 'pooka', col: 2, row: 9, dir: 'down' },
      { type: 'fygar', col: 11, row: 11, dir: 'up' },
      { type: 'fygar', col: 3, row: 15, dir: 'right' },
      { type: 'fygar', col: 9, row: 15, dir: 'left' },
    ],
  },

  // Round 9 (Green Pepper, Palette 3!) - 5 Pookas, 3 Fygars, 5 rocks
  {
    id: 9,
    tunnels: [
      ...hTunnel(1, 4, 4),
      ...hTunnel(9, 12, 4),
      ...vTunnel(1, 8, 12),
      ...vTunnel(12, 8, 12),
      ...hTunnel(3, 6, 13),
      ...hTunnel(8, 11, 15),
    ],
    rocks: [
      { col: 2, row: 2 },
      { col: 11, row: 2 },
      { col: 4, row: 7 },
      { col: 9, row: 7 },
      { col: 6, row: 11 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'right' },
      { type: 'pooka', col: 11, row: 4, dir: 'left' },
      { type: 'pooka', col: 1, row: 9, dir: 'down' },
      { type: 'pooka', col: 12, row: 9, dir: 'down' },
      { type: 'pooka', col: 4, row: 13, dir: 'right' },
      { type: 'fygar', col: 5, row: 13, dir: 'left' },
      { type: 'fygar', col: 9, row: 15, dir: 'right' },
      { type: 'fygar', col: 11, row: 15, dir: 'left' },
    ],
  },

  // Round 10 (Tomato) - 5 Pookas, 3 Fygars, 5 rocks
  {
    id: 10,
    tunnels: [
      ...vTunnel(2, 3, 7),
      ...hTunnel(8, 12, 3),
      ...hTunnel(1, 4, 11),
      ...hTunnel(9, 12, 10),
      ...hTunnel(2, 6, 15),
      ...hTunnel(8, 12, 14),
    ],
    rocks: [
      { col: 4, row: 3 },
      { col: 10, row: 5 },
      { col: 3, row: 8 },
      { col: 11, row: 8 },
      { col: 7, row: 12 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'down' },
      { type: 'pooka', col: 2, row: 6, dir: 'up' },
      { type: 'pooka', col: 10, row: 3, dir: 'left' },
      { type: 'pooka', col: 2, row: 11, dir: 'right' },
      { type: 'pooka', col: 10, row: 10, dir: 'left' },
      { type: 'fygar', col: 4, row: 15, dir: 'right' },
      { type: 'fygar', col: 10, row: 14, dir: 'left' },
      { type: 'fygar', col: 12, row: 14, dir: 'left' },
    ],
  },

  // Round 11 (Tomato) - 4 Pookas, 4 Fygars, 5 rocks
  {
    id: 11,
    tunnels: [
      ...hTunnel(1, 4, 3),
      ...vTunnel(11, 3, 7),
      ...vTunnel(2, 8, 12),
      ...hTunnel(9, 12, 11),
      ...hTunnel(1, 5, 15),
      ...hTunnel(7, 12, 15),
    ],
    rocks: [
      { col: 2, row: 5 },
      { col: 9, row: 3 },
      { col: 4, row: 11 },
      { col: 10, row: 9 },
      { col: 6, row: 13 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 3, dir: 'right' },
      { type: 'pooka', col: 11, row: 4, dir: 'down' },
      { type: 'pooka', col: 2, row: 9, dir: 'down' },
      { type: 'pooka', col: 10, row: 11, dir: 'left' },
      { type: 'fygar', col: 11, row: 6, dir: 'up' },
      { type: 'fygar', col: 2, row: 15, dir: 'right' },
      { type: 'fygar', col: 8, row: 15, dir: 'right' },
      { type: 'fygar', col: 11, row: 15, dir: 'left' },
    ],
  },

  // Round 12 (Garlic) - Cycle pattern A (repeats for 16, 20, 24...)
  {
    id: 12,
    tunnels: [
      ...hTunnel(1, 4, 4),
      ...hTunnel(9, 12, 4),
      ...vTunnel(1, 9, 13),
      ...vTunnel(12, 9, 13),
      ...hTunnel(3, 6, 15),
      ...hTunnel(8, 11, 15),
    ],
    rocks: [
      { col: 3, row: 2 },
      { col: 10, row: 2 },
      { col: 3, row: 7 },
      { col: 10, row: 7 },
      { col: 6, row: 12 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'right' },
      { type: 'pooka', col: 11, row: 4, dir: 'left' },
      { type: 'pooka', col: 1, row: 10, dir: 'down' },
      { type: 'pooka', col: 12, row: 10, dir: 'down' },
      { type: 'fygar', col: 4, row: 15, dir: 'right' },
      { type: 'fygar', col: 10, row: 15, dir: 'left' },
      { type: 'fygar', col: 1, row: 12, dir: 'up' },
      { type: 'fygar', col: 12, row: 12, dir: 'up' },
    ],
  },

  // Round 13 (Garlic) - Cycle pattern B (repeats for 17, 21, 25...)
  {
    id: 13,
    tunnels: [
      ...vTunnel(1, 3, 7),
      ...vTunnel(12, 3, 7),
      ...hTunnel(2, 5, 11),
      ...hTunnel(8, 11, 11),
      ...hTunnel(1, 5, 15),
      ...hTunnel(8, 12, 15),
    ],
    rocks: [
      { col: 3, row: 3 },
      { col: 10, row: 3 },
      { col: 2, row: 8 },
      { col: 11, row: 8 },
      { col: 6, row: 13 },
    ],
    enemies: [
      { type: 'pooka', col: 1, row: 4, dir: 'down' },
      { type: 'pooka', col: 12, row: 4, dir: 'down' },
      { type: 'pooka', col: 3, row: 11, dir: 'right' },
      { type: 'pooka', col: 10, row: 11, dir: 'left' },
      { type: 'fygar', col: 2, row: 15, dir: 'right' },
      { type: 'fygar', col: 4, row: 15, dir: 'left' },
      { type: 'fygar', col: 9, row: 15, dir: 'right' },
      { type: 'fygar', col: 11, row: 15, dir: 'left' },
    ],
  },

  // Round 14 (Watermelon) - Cycle pattern C (repeats for 18, 22, 26...)
  {
    id: 14,
    tunnels: [
      ...hTunnel(1, 5, 3),
      ...hTunnel(8, 12, 3),
      ...vTunnel(3, 6, 10),
      ...vTunnel(10, 6, 10),
      ...hTunnel(1, 4, 14),
      ...hTunnel(9, 12, 14),
    ],
    rocks: [
      { col: 2, row: 5 },
      { col: 11, row: 5 },
      { col: 5, row: 11 },
      { col: 8, row: 11 },
      { col: 6, row: 14 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 3, dir: 'right' },
      { type: 'pooka', col: 11, row: 3, dir: 'left' },
      { type: 'pooka', col: 3, row: 7, dir: 'down' },
      { type: 'pooka', col: 10, row: 7, dir: 'down' },
      { type: 'fygar', col: 2, row: 14, dir: 'right' },
      { type: 'fygar', col: 11, row: 14, dir: 'left' },
      { type: 'fygar', col: 3, row: 9, dir: 'up' },
      { type: 'fygar', col: 10, row: 9, dir: 'up' },
    ],
  },

  // Round 15 (Watermelon) - Cycle pattern D (repeats for 19, 23, 27...)
  {
    id: 15,
    tunnels: [
      ...vTunnel(2, 3, 6),
      ...hTunnel(8, 12, 4),
      ...hTunnel(1, 4, 9),
      ...vTunnel(11, 8, 12),
      ...hTunnel(2, 6, 14),
      ...hTunnel(7, 11, 15),
    ],
    rocks: [
      { col: 4, row: 3 },
      { col: 9, row: 2 },
      { col: 2, row: 11 },
      { col: 9, row: 11 },
      { col: 6, row: 12 },
    ],
    enemies: [
      { type: 'pooka', col: 2, row: 4, dir: 'down' },
      { type: 'pooka', col: 9, row: 4, dir: 'right' },
      { type: 'pooka', col: 2, row: 9, dir: 'right' },
      { type: 'pooka', col: 11, row: 9, dir: 'down' },
      { type: 'fygar', col: 3, row: 14, dir: 'right' },
      { type: 'fygar', col: 5, row: 14, dir: 'left' },
      { type: 'fygar', col: 8, row: 15, dir: 'right' },
      { type: 'fygar', col: 10, row: 15, dir: 'left' },
    ],
  },
];

/**
 * Returns the stage layout definition for any 1-based round number.
 * Rounds 1-15 use unique layouts; Rounds 16+ cycle layouts 12-15.
 * If round256Bug is enabled and round === 256, replicates the famous Namco
 * 8-bit overflow where a Pooka spawns directly on top of Taizo!
 */
export function getStageLayout(round, round256Bug = false) {
  const r = Math.max(1, round);
  let base;
  if (r <= STAGE_LAYOUTS.length) {
    base = STAGE_LAYOUTS[r - 1];
  } else {
    // Repeat layouts 12..15 (indices 11..14)
    const idx = 11 + ((r - 12) % 4);
    base = STAGE_LAYOUTS[idx];
  }

  const clone = {
    id: base.id,
    round: r,
    paletteIndex: Math.floor((r - 1) / 4) % 3,
    tunnels: base.tunnels.map((t) => ({ ...t })),
    rocks: base.rocks.map((rk) => ({ ...rk })),
    enemies: base.enemies.map((e) => ({ ...e })),
  };

  if (round256Bug && r === 256) {
    // Authentic arcade Round 256 kill-screen glitch
    clone.enemies[0] = { type: 'pooka', col: 6, row: 9, dir: 'left' };
  }

  return clone;
}
