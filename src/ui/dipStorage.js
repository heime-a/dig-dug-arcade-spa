import { DEFAULT_DIPS } from '../core/constants.js';

const DIP_STORAGE_KEY = 'digdug_arcade_dips_v1';

export function loadDips() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_DIPS };
    const raw = localStorage.getItem(DIP_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DIPS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_DIPS, ...parsed };
  } catch {
    return { ...DEFAULT_DIPS };
  }
}

export function saveDips(dips) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(DIP_STORAGE_KEY, JSON.stringify(dips));
  } catch {
    // Ignore storage errors
  }
}
