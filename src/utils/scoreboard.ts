export interface ScoreEntry {
  id: string;
  name: string;
  score: number;
  createdAt: string;
}

const SCORES_KEY = 'ganzo-gift-game-scores-v1';
const LAST_NAME_KEY = 'ganzo-gift-game-last-name';
const MAX_ENTRIES = 25;

export function loadScores(): ScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ScoreEntry =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.score === 'number' &&
          typeof item.createdAt === 'string'
      )
      .sort((a, b) => b.score - a.score);
  } catch {
    return [];
  }
}

export function saveScore(name: string, score: number): ScoreEntry[] {
  const cleanName = name.trim().slice(0, 24) || 'Anonymous';
  const entry: ScoreEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    score: Math.max(0, Math.floor(score)),
    createdAt: new Date().toISOString(),
  };

  const next = [...loadScores(), entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ENTRIES);

  try {
    window.localStorage.setItem(SCORES_KEY, JSON.stringify(next));
    window.localStorage.setItem(LAST_NAME_KEY, cleanName);
  } catch {
    // Ignore storage quota errors
  }

  return next;
}

export function clearScores(): ScoreEntry[] {
  try {
    window.localStorage.removeItem(SCORES_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function getLastPlayerName(): string {
  try {
    return window.localStorage.getItem(LAST_NAME_KEY) || '';
  } catch {
    return '';
  }
}
