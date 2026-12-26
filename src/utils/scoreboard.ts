export interface ScoreEntry {
  id: string;
  name: string;
  score: number;
  createdAt: string;
}

export type StorageMode = 'global' | 'local';

export interface SaveScoreResult {
  scores: ScoreEntry[];
  status: 'new' | 'improved' | 'kept_higher' | 'outside_top_10';
  bestForName: number;
  mode: StorageMode;
}

export interface LoadScoresResult {
  scores: ScoreEntry[];
  mode: StorageMode;
}

const SCORES_KEY = 'ganzo-gift-game-scores-v1';
const LAST_NAME_KEY = 'ganzo-gift-game-last-name';
export const MAX_HIGH_SCORES = 10;
export const DEFAULT_PLAYER_NAMES = ['Ganzo', 'Amelia', 'Ella'] as const;

export function getRandomDefaultName(): string {
  return DEFAULT_PLAYER_NAMES[Math.floor(Math.random() * DEFAULT_PLAYER_NAMES.length)];
}

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '') || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
const REMOTE_TIMEOUT_MS = 4000;

export function isRemoteConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function normalizeAndDedupe(entries: ScoreEntry[]): ScoreEntry[] {
  const byName = new Map<string, ScoreEntry>();

  for (const item of entries) {
    const cleanName = item.name.trim().slice(0, 24) || getRandomDefaultName();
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

export function loadLocalScores(): ScoreEntry[] {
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

function writeLocalScores(scores: ScoreEntry[], lastName?: string) {
  try {
    window.localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
    if (lastName) {
      window.localStorage.setItem(LAST_NAME_KEY, lastName);
    }
  } catch {
    // Ignore storage quota errors
  }
}

function saveLocalScore(name: string, score: number): SaveScoreResult {
  const cleanName = name.trim().slice(0, 24) || getRandomDefaultName();
  const key = cleanName.toLowerCase();
  const safeScore = Math.max(0, Math.floor(score));

  const current = loadLocalScores();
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

  writeLocalScores(merged, cleanName);
  return { scores: merged, status, bestForName, mode: 'local' };
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function getSupabaseHeaders(withJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
  };
  // Legacy anon JWT keys expect Authorization: Bearer; new sb_publishable_ keys only need apikey
  if (SUPABASE_ANON_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

/**
 * Fetches global Top 10 scores from Supabase free tier.
 * Automatically falls back to localStorage if unconfigured, offline,
 * or if free-tier quota/rate limits (402/429/503/507) are reached.
 */
export async function fetchScores(): Promise<LoadScoresResult> {
  if (!isRemoteConfigured()) {
    return { scores: loadLocalScores(), mode: 'local' };
  }

  try {
    // Primary: direct REST GET (requires GRANT SELECT + RLS select policy)
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/gift_game_scores?select=name_key,display_name,score,updated_at&order=score.desc,updated_at.asc&limit=${MAX_HIGH_SCORES}`,
      {
        method: 'GET',
        headers: getSupabaseHeaders(false),
      }
    );

    if (res.ok) {
      const rows = (await res.json()) as Array<{
        name_key: string;
        display_name: string;
        score: number;
        updated_at: string;
      }>;

      const remoteScores = normalizeAndDedupe(
        rows.map((r) => ({
          id: r.name_key,
          name: r.display_name,
          score: Number(r.score),
          createdAt: r.updated_at,
        }))
      );

      writeLocalScores(remoteScores);
      return { scores: remoteScores, mode: 'global' };
    }

    // Fallback: security-definer RPC if direct table SELECT is restricted
    const rpcRes = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/rpc/get_gift_scores`, {
      method: 'POST',
      headers: getSupabaseHeaders(true),
      body: '{}',
    });

    if (rpcRes.ok) {
      const rpcRows = (await rpcRes.json()) as ScoreEntry[];
      if (Array.isArray(rpcRows)) {
        const remoteScores = normalizeAndDedupe(rpcRows);
        writeLocalScores(remoteScores);
        return { scores: remoteScores, mode: 'global' };
      }
    }

    return { scores: loadLocalScores(), mode: 'local' };
  } catch {
    return { scores: loadLocalScores(), mode: 'local' };
  }
}

/**
 * Submits a score to Supabase free-tier RPC (server-side Top 10 + keep-highest).
 * If Supabase is unconfigured, offline, or over free-tier limits, seamlessly
 * stores the score locally in localStorage instead.
 */
export async function saveScore(name: string, score: number): Promise<SaveScoreResult> {
  const cleanName = name.trim().slice(0, 24) || getRandomDefaultName();
  const safeScore = Math.max(0, Math.floor(score));

  if (!isRemoteConfigured()) {
    return saveLocalScore(cleanName, safeScore);
  }

  try {
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/rpc/submit_gift_score`,
      {
        method: 'POST',
        headers: getSupabaseHeaders(true),
        body: JSON.stringify({
          p_name: cleanName,
          p_score: safeScore,
        }),
      }
    );

    if (!res.ok) {
      // Free-tier quota reached (402/429/503/507) or server unavailable -> fall back locally
      return saveLocalScore(cleanName, safeScore);
    }

    const payload = (await res.json()) as {
      status?: SaveScoreResult['status'];
      bestForName?: number;
      scores?: ScoreEntry[];
    };

    if (!Array.isArray(payload.scores)) {
      return saveLocalScore(cleanName, safeScore);
    }

    const normalized = normalizeAndDedupe(payload.scores);
    writeLocalScores(normalized, cleanName);

    return {
      scores: normalized,
      status: payload.status ?? 'new',
      bestForName: payload.bestForName ?? safeScore,
      mode: 'global',
    };
  } catch {
    return saveLocalScore(cleanName, safeScore);
  }
}

export function getLastPlayerName(): string {
  try {
    return window.localStorage.getItem(LAST_NAME_KEY) || getRandomDefaultName();
  } catch {
    return getRandomDefaultName();
  }
}
