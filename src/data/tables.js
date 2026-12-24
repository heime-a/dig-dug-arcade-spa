// Exact 1982 Namco Dig Dug arcade scoring, vegetable, and difficulty tables

// Pump-pop points indexed by stratum (0 = Surface/Layer 1 .. 3 = Layer 4)
export const POOKA_POP_SCORES = [200, 300, 400, 500];
export const FYGAR_VERT_POP_SCORES = [200, 300, 400, 500];
export const FYGAR_HORIZ_POP_SCORES = [400, 600, 800, 1000];

// Rock crush combo table (1..8 enemies crushed in a single rock fall)
export const ROCK_CRUSH_SCORES = [
  0,      // 0 enemies
  1000,   // 1
  2500,   // 2
  4000,   // 3
  6000,   // 4
  8000,   // 5
  10000,  // 6
  12000,  // 7
  15000,  // 8+
];

export const DIRT_CELL_SCORE = 10;

// Bonus vegetables by round (spawns at center after 2 rocks drop)
export const BONUS_VEGETABLES = [
  { id: 'carrot',     name: 'CARROT',     points: 400,  minRound: 1,  maxRound: 1 },
  { id: 'turnip',     name: 'TURNIP',     points: 600,  minRound: 2,  maxRound: 2 },
  { id: 'mushroom',   name: 'MUSHROOM',   points: 800,  minRound: 3,  maxRound: 3 },
  { id: 'cucumber',   name: 'CUCUMBER',   points: 1000, minRound: 4,  maxRound: 5 },
  { id: 'eggplant',   name: 'EGGPLANT',   points: 2000, minRound: 6,  maxRound: 7 },
  { id: 'pepper',     name: 'PEPPER',     points: 3000, minRound: 8,  maxRound: 9 },
  { id: 'tomato',     name: 'TOMATO',     points: 4000, minRound: 10, maxRound: 11 },
  { id: 'garlic',     name: 'GARLIC',     points: 5000, minRound: 12, maxRound: 13 },
  { id: 'watermelon', name: 'WATERMELON', points: 6000, minRound: 14, maxRound: 15 },
  { id: 'galaxian',   name: 'GALAXIAN',   points: 7000, minRound: 16, maxRound: 17 },
  { id: 'pineapple',  name: 'PINEAPPLE',  points: 8000, minRound: 18, maxRound: Infinity },
];

export function getBonusVegetableForRound(round) {
  for (const veg of BONUS_VEGETABLES) {
    if (round >= veg.minRound && round <= veg.maxRound) {
      return veg;
    }
  }
  return BONUS_VEGETABLES[BONUS_VEGETABLES.length - 1];
}

// Difficulty multipliers (Arcade DIP switches A=Easy, B=Normal, C=Hard, D=Expert)
export const DIFFICULTY_PARAMS = {
  A: { speedMult: 0.90, ghostRateMult: 0.80, fireCooldownMult: 1.25, hurrySeconds: 65 },
  B: { speedMult: 1.00, ghostRateMult: 1.00, fireCooldownMult: 1.00, hurrySeconds: 55 },
  C: { speedMult: 1.08, ghostRateMult: 1.20, fireCooldownMult: 0.82, hurrySeconds: 46 },
  D: { speedMult: 1.15, ghostRateMult: 1.40, fireCooldownMult: 0.68, hurrySeconds: 38 },
};

// Per-round tuning curves modeled on Namco's 1982 escalation
export function getRoundParams(round, difficulty = 'B') {
  const diff = DIFFICULTY_PARAMS[difficulty] || DIFFICULTY_PARAMS.B;
  const r = Math.max(1, round);
  // Subtle speed ladder, with classic arcade bump after Round 36
  const roundTier = Math.min(r - 1, 20);
  const lateBoost = r >= 36 ? 0.14 : r >= 20 ? 0.06 : 0;

  const pookaSpeed = Math.min(1.48, (0.86 + roundTier * 0.018 + lateBoost) * diff.speedMult);
  const fygarSpeed = Math.min(1.36, (0.78 + roundTier * 0.016 + lateBoost) * diff.speedMult);
  const ghostSpeed = Math.min(0.88, (0.46 + roundTier * 0.012 + lateBoost * 0.6) * diff.speedMult);

  // Ticks between ghosting checks (lower = ghosts more often)
  const baseGhostTicks = Math.max(150, Math.round((460 - roundTier * 15) / diff.ghostRateMult));
  // Fygar fire cooldown in ticks
  const fireCooldownTicks = Math.max(90, Math.round((230 - roundTier * 6) * diff.fireCooldownMult));
  // Hurry-up timer (ticks before alarm + speed-up)
  const hurryUpTicks = Math.max(1800, Math.round((diff.hurrySeconds - Math.min(15, roundTier * 0.7)) * 60.606));
  // Remaining enemy threshold that triggers flee (always 1 on early rounds, stays aggressive longer on high rounds)
  const fleeThreshold = 1;

  return {
    pookaSpeed,
    fygarSpeed,
    ghostSpeed,
    baseGhostTicks,
    fireCooldownTicks,
    hurryUpTicks,
    fleeThreshold,
  };
}

// Bonus life thresholds by DIP preset
export const BONUS_LIFE_PRESETS = {
  '10k_40k': { first: 10000, second: 40000, every: 0, label: '10K & 40K' },
  '20k_60k': { first: 20000, second: 60000, every: 60000, label: '20K / 60K / +60K' },
  '10k_only': { first: 10000, second: 0, every: 0, label: '10K ONLY' },
  'none': { first: 0, second: 0, every: 0, label: 'NONE (TOURNAMENT)' },
};
