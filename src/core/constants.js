// Native Namco Galaga-class Dig Dug (1982) hardware constants

export const NATIVE_WIDTH = 224;
export const NATIVE_HEIGHT = 288;
export const TILE_SIZE = 8;
export const CELL_SIZE = 16;

export const GRID_COLS = 14;          // 14 * 16 = 224 px
export const GRID_ROWS = 18;          // 18 * 16 = 288 px

// Playfield row layout (in 16x16 macro-cells)
export const HUD_TOP_ROW = 0;         // y = 0..15
export const SKY_ROW = 1;             // y = 16..31 (surface walking lane & flowers)
export const DIRT_TOP_ROW = 2;        // y = 32..47 (Stratum 1 begins)
export const DIRT_BOTTOM_ROW = 16;    // y = 256..271 (Stratum 4 ends)
export const HUD_BOTTOM_ROW = 17;     // y = 272..287 (lives + ROUND XX)
export const DIRT_ROWS = DIRT_BOTTOM_ROW - DIRT_TOP_ROW + 1; // 15 macro-rows (240px)

// Sub-cell resolution per 16x16 cell (4x4 sub-cells of 4x4 pixels each)
export const SUBCELLS_PER_CELL = 4;
export const SUBCELL_PX = CELL_SIZE / SUBCELLS_PER_CELL; // 4 px
export const SUB_WIDTH = GRID_COLS * SUBCELLS_PER_CELL;  // 56
export const SUB_HEIGHT = DIRT_ROWS * SUBCELLS_PER_CELL; // 60

// Center starting room
export const START_COL = 6;
export const START_ROW = 9;

// Fixed simulation clock (exact arcade 60.606 Hz = 264 lines * 192 cycles)
export const TICK_RATE = 60.6060606;
export const TICK_DT = 1 / TICK_RATE;

// Directions
export const DIR = Object.freeze({
  NONE: 0,
  UP: 1,
  DOWN: 2,
  LEFT: 3,
  RIGHT: 4,
});

export const DIR_VEC = Object.freeze({
  [DIR.NONE]: { dx: 0, dy: 0 },
  [DIR.UP]: { dx: 0, dy: -1 },
  [DIR.DOWN]: { dx: 0, dy: 1 },
  [DIR.LEFT]: { dx: -1, dy: 0 },
  [DIR.RIGHT]: { dx: 1, dy: 0 },
});

export const OPPOSITE_DIR = Object.freeze({
  [DIR.NONE]: DIR.NONE,
  [DIR.UP]: DIR.DOWN,
  [DIR.DOWN]: DIR.UP,
  [DIR.LEFT]: DIR.RIGHT,
  [DIR.RIGHT]: DIR.LEFT,
});

// Movement speeds (px per tick @ 60.606 Hz)
export const PLAYER_SPEED_TUNNEL = 1.02;
export const PLAYER_SPEED_DIG = 0.84;
export const CORNER_WINDOW = 6; // ±6px forgiving grid-turn snap

// Pump mechanics
export const PUMP_MAX_LENGTH = 48;      // 3 cells
export const PUMP_EXTEND_SPEED = 6;     // px per tick
export const PUMP_HOLD_CADENCE = 22;    // ticks between auto-pumps while held
export const PUMP_TAP_COOLDOWN = 6;     // min ticks between rapid taps
export const ENEMY_DEFLATE_TICKS = 54;  // ticks per inflation stage before stepping down
export const ENEMY_POP_TICKS = 22;      // ticks burst sprite lingers

// Rock mechanics
export const ROCK_WOBBLE_TICKS = 42;    // ~0.7s wobble before drop
export const ROCK_FALL_SPEED = 2.5;     // px per tick
export const ROCK_SHATTER_TICKS = 28;   // crumble duration

// Bonus vegetable
export const VEGGIE_DURATION_TICKS = 606; // 10 seconds

// Default DIP Switches (Namco / Atari standard cabinet)
export const DEFAULT_DIPS = Object.freeze({
  startingLives: 3,           // 1, 2, 3, 5
  bonusLifePreset: '10k_40k', // '10k_40k', '20k_60k', '10k_only', 'none'
  difficulty: 'B',            // 'A' (Easy), 'B' (Normal), 'C' (Hard), 'D' (Expert)
  freePlay: true,             // true = Free Play, false = Coin-Op (press 5 for coin)
  crtMode: 'subtle',          // 'off', 'subtle', 'arcade'
  round256Bug: false,         // Authentic Round 256 Pooka-on-player kill screen toggle
});

// Top-level game machine states
export const GAME_STATE = Object.freeze({
  ATTRACT_TITLE: 'ATTRACT_TITLE',
  ATTRACT_SCORES: 'ATTRACT_SCORES',
  ATTRACT_DEMO: 'ATTRACT_DEMO',
  PLAYER_READY: 'PLAYER_READY',
  ROUND_INTRO_WALK: 'ROUND_INTRO_WALK',
  PLAYING: 'PLAYING',
  PLAYER_DYING: 'PLAYER_DYING',
  ROUND_CLEAR: 'ROUND_CLEAR',
  GAME_OVER: 'GAME_OVER',
  HIGH_SCORE_ENTRY: 'HIGH_SCORE_ENTRY',
});

// Helper: stratum index (0..3) from pixel Y or macro-row
export function getStratumForRow(row) {
  if (row <= 5) return 0;   // Surface + Layer 1 (200 / 400)
  if (row <= 9) return 1;   // Layer 2 (300 / 600)
  if (row <= 13) return 2;  // Layer 3 (400 / 800)
  return 3;                 // Layer 4 (500 / 1000)
}

export function getStratumForY(y) {
  const row = Math.floor((y + CELL_SIZE / 2) / CELL_SIZE);
  return getStratumForRow(row);
}

export function cellToPx(col, row) {
  return { x: col * CELL_SIZE, y: row * CELL_SIZE };
}

export function pxToCell(x, y) {
  return {
    col: Math.max(0, Math.min(GRID_COLS - 1, Math.round(x / CELL_SIZE))),
    row: Math.max(SKY_ROW, Math.min(DIRT_BOTTOM_ROW, Math.round(y / CELL_SIZE))),
  };
}
