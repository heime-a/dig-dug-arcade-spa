import {
  POOKA_POP_SCORES,
  FYGAR_VERT_POP_SCORES,
  FYGAR_HORIZ_POP_SCORES,
  ROCK_CRUSH_SCORES,
  BONUS_LIFE_PRESETS,
} from '../data/tables.js';

const STORAGE_KEY = 'digdug_arcade_highscores_v1';

export const DEFAULT_HIGH_SCORES = [
  { initials: 'NAM', score: 20000, round: 5 },
  { initials: 'TAZ', score: 15000, round: 4 },
  { initials: 'DIG', score: 12000, round: 3 },
  { initials: 'POK', score: 10000, round: 2 },
  { initials: 'FYG', score: 8000,  round: 1 },
];

export function getPopScore(enemyType, stratum, isHorizontal) {
  const s = Math.max(0, Math.min(3, stratum));
  if (enemyType === 'fygar') {
    return isHorizontal ? FYGAR_HORIZ_POP_SCORES[s] : FYGAR_VERT_POP_SCORES[s];
  }
  return POOKA_POP_SCORES[s];
}

export function getRockCrushScore(crushCount) {
  if (crushCount <= 0) return 0;
  if (crushCount >= ROCK_CRUSH_SCORES.length) {
    return ROCK_CRUSH_SCORES[ROCK_CRUSH_SCORES.length - 1];
  }
  return ROCK_CRUSH_SCORES[crushCount];
}

export function computeNextBonusThreshold(prevThreshold, presetKey) {
  const preset = BONUS_LIFE_PRESETS[presetKey] || BONUS_LIFE_PRESETS['10k_40k'];
  if (!preset.first) return Infinity;
  if (prevThreshold === 0) return preset.first;
  if (prevThreshold === preset.first && preset.second) return preset.second;
  if (preset.every > 0) return prevThreshold + preset.every;
  return Infinity;
}

export function loadHighScores() {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_HIGH_SCORES.map((h) => ({ ...h }));
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_HIGH_SCORES.map((h) => ({ ...h }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_HIGH_SCORES.map((h) => ({ ...h }));
    }
    return parsed
      .slice(0, 5)
      .map((entry) => ({
        initials: String(entry.initials || 'AAA').toUpperCase().slice(0, 3),
        score: Math.max(0, Number(entry.score) || 0),
        round: Math.max(1, Number(entry.round) || 1),
      }))
      .sort((a, b) => b.score - a.score);
  } catch {
    return DEFAULT_HIGH_SCORES.map((h) => ({ ...h }));
  }
}

export function saveHighScores(scores) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scores.slice(0, 5)));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function qualifiesForHighScore(score, table) {
  if (score <= 0) return false;
  if (table.length < 5) return true;
  return score > table[table.length - 1].score;
}

export function insertHighScore(table, initials, score, round) {
  const next = [
    ...table,
    { initials: initials.toUpperCase().slice(0, 3).padEnd(3, 'A'), score, round },
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  saveHighScores(next);
  return next;
}
