export interface ScoreEntry {
  id: string;
  name: string;
  score: number;
  createdAt: string;
}

export interface SaveScoreResult {
  scores: ScoreEntry[];
  status: 'new' | 'improved' | 'kept_higher' | 'outside_top_10';
  bestForName: number;
}

const SCORES_KEY = 'ganzo-gift-game-scores-v1';
const LAST_NAME_KEY = 'ganzo-gift-game-last-name';
export const MAX_HIGH_SCORES = 10;

function normalizeAndDedupe(entries: ScoreEntry[]): ScoreEntry[] {
  const byName = new Map<string, ScoreEntry>();

  for (const item of entries) {
    const cleanName = item.name.trim().slice(0, 24) || 'Anonymous';
    const key = cleanName.toLowerCase();
    const existing = byName.get(key);
    if (!existing || item.score > existing.score) {
      byName.set(key, {
        ...item,
        name: cleanName,
        score: Math.max(0, Math.floor(item.score)),
      });
    }
  }

  return Array.from(byName.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_HIGH_SCORES);
}

export function loadScores(): ScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is ScoreEntry =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.score === 'number' &&
        typeof item.createdAt === 'string'
    );
    return normalizeAndDedupe(valid);
  } catch {
    return [];
  }
}

export function saveScore(name: string, score: number): SaveScoreResult {
  const cleanName = name.trim().slice(0, 24) || 'Anonymous';
  const key = cleanName.toLowerCase();
  const safeScore = Math.max(0, Math.floor(score));

  const current = loadScores();
  const existing = current.find((entry) => entry.name.toLowerCase() === key);

  let status: SaveScoreResult['status'] = 'new';
  let bestForName = safeScore;

  if (existing) {
    if (safeScore > existing.score) {
      status = 'improved';
      bestForName = safeScore;
    } else {
      status = 'kept_higher';
      bestForName = existing.score;
    }
  }

  const candidate: ScoreEntry = {
    id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    score: bestForName,
    createdAt:
      status === 'kept_higher' && existing ? existing.createdAt : new Date().toISOString(),
  };

  const merged = normalizeAndDedupe([
    ...current.filter((entry) => entry.name.toLowerCase() !== key),
    candidate,
  ]);

  const madeTop10 = merged.some((entry) => entry.name.toLowerCase() === key);
  if (!madeTop10) {
    status = 'outside_top_10';
  }

  try {
    window.localStorage.setItem(SCORES_KEY, JSON.stringify(merged));
    window.localStorage.setItem(LAST_NAME_KEY, cleanName);
  } catch {
    // Ignore storage quota errors
  }

  return { scores: merged, status, bestForName };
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
