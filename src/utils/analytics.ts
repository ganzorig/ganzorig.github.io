export type DeviceType = 'Desktop' | 'Mobile' | 'Tablet';
export type MetricsSourceMode = 'global' | 'local';

export interface MetricBucket {
  label: string;
  count: number;
}

export interface DailyVisitBucket {
  date: string;
  count: number;
}

export interface RecentVisit {
  page: string;
  referrer: string;
  device: DeviceType;
  os: string;
  browser: string;
  timezone: string;
  createdAt: string;
}

export interface SiteMetricsSummary {
  totalVisits: number;
  uniqueVisitors: number;
  visitsLast24h: number;
  visitsLast7d: number;
  byPage: MetricBucket[];
  byReferrer: MetricBucket[];
  byDevice: MetricBucket[];
  byOS: MetricBucket[];
  byBrowser: MetricBucket[];
  byTimezone: MetricBucket[];
  dailyVisits: DailyVisitBucket[];
  recentVisits: RecentVisit[];
  mode: MetricsSourceMode;
}

interface StoredLocalVisit extends RecentVisit {
  visitorId: string;
}

const VISITOR_ID_KEY = 'ganzo-visitor-id-v1';
const LOCAL_VISITS_KEY = 'ganzo-local-visits-v1';
const SESSION_TRACKED_PREFIX = 'ganzo-visit-tracked:';
const REMOTE_TIMEOUT_MS = 4000;

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '') || '';
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

function isRemoteConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getSupabaseHeaders(withJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
  };
  if (SUPABASE_ANON_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function getVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_ID_KEY, id);
    return id;
  } catch {
    return `ephemeral-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function detectDeviceType(): DeviceType {
  const ua = navigator.userAgent;
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) {
    return 'Tablet';
  }
  if (/Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return 'Mobile';
  }
  if (window.innerWidth <= 768 && window.matchMedia?.('(pointer: coarse)').matches) {
    return 'Mobile';
  }
  return 'Desktop';
}

function detectOS(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Other';
}

function detectReferrer(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source')?.trim();
    if (utmSource) return utmSource.slice(0, 80);

    const ref = document.referrer?.trim();
    if (!ref) return 'Direct';
    const url = new URL(ref);
    if (url.hostname === window.location.hostname) return 'Direct';
    return url.hostname.replace(/^www\./, '').slice(0, 120);
  } catch {
    return 'Direct';
  }
}

function loadLocalVisits(): StoredLocalVisit[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_VISITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredLocalVisit[]) : [];
  } catch {
    return [];
  }
}

function appendLocalVisit(visit: StoredLocalVisit) {
  try {
    const list = [...loadLocalVisits(), visit].slice(-500);
    window.localStorage.setItem(LOCAL_VISITS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function aggregateLocalMetrics(): SiteMetricsSummary {
  const visits = loadLocalVisits();
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const uniqueSet = new Set<string>();
  let v24h = 0;
  let v7d = 0;

  const countMap = (keyFn: (v: StoredLocalVisit) => string, limit = 8): MetricBucket[] => {
    const m = new Map<string, number>();
    for (const v of visits) {
      const k = keyFn(v) || 'Unknown';
      m.set(k, (m.get(k) || 0) + 1);
    }
    return Array.from(m.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  };

  for (const v of visits) {
    uniqueSet.add(v.visitorId);
    const age = now - new Date(v.createdAt).getTime();
    if (age <= dayMs) v24h += 1;
    if (age <= 7 * dayMs) v7d += 1;
  }

  // Last 14 days
  const dailyMap = new Map<string, number>();
  const dailyOrder: string[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * dayMs);
    const label = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    dailyOrder.push(label);
    dailyMap.set(label, 0);
  }
  for (const v of visits) {
    const d = new Date(v.createdAt);
    const label = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (dailyMap.has(label)) {
      dailyMap.set(label, (dailyMap.get(label) || 0) + 1);
    }
  }

  return {
    totalVisits: visits.length,
    uniqueVisitors: uniqueSet.size,
    visitsLast24h: v24h,
    visitsLast7d: v7d,
    byPage: countMap((v) => v.page),
    byReferrer: countMap((v) => v.referrer),
    byDevice: countMap((v) => v.device),
    byOS: countMap((v) => v.os, 6),
    byBrowser: countMap((v) => v.browser, 6),
    byTimezone: countMap((v) => v.timezone),
    dailyVisits: dailyOrder.map((date) => ({ date, count: dailyMap.get(date) || 0 })),
    recentVisits: [...visits]
      .reverse()
      .slice(0, 15)
      .map(({ visitorId: _vid, ...rest }) => rest),
    mode: 'local',
  };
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

/**
 * Records a privacy-friendly page visit (once per page per browser session).
 * Sends to Supabase free tier if configured, falling back silently to localStorage.
 */
export async function trackPageVisit(page: string): Promise<void> {
  try {
    const sessionKey = `${SESSION_TRACKED_PREFIX}${page}`;
    if (window.sessionStorage.getItem(sessionKey)) {
      return;
    }
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // Proceed if sessionStorage is unavailable
  }

  const visitorId = getVisitorId();
  const referrer = detectReferrer();
  const device = detectDeviceType();
  const os = detectOS();
  const browser = detectBrowser();
  const screen = `${window.screen.width}x${window.screen.height}`;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  const language = navigator.language || 'en';

  const localRecord: StoredLocalVisit = {
    visitorId,
    page,
    referrer,
    device,
    os,
    browser,
    timezone,
    createdAt: new Date().toISOString(),
  };

  // Always keep local record as fallback
  appendLocalVisit(localRecord);

  if (!isRemoteConfigured()) return;

  try {
    await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/rpc/record_page_visit`, {
      method: 'POST',
      headers: getSupabaseHeaders(true),
      body: JSON.stringify({
        p_visitor_id: visitorId,
        p_page: page,
        p_referrer: referrer,
        p_device_type: device,
        p_os: os,
        p_browser: browser,
        p_screen: screen,
        p_timezone: timezone,
        p_language: language,
      }),
    });
  } catch {
    // Silent fallback to localStorage when offline or over free-tier limit
  }
}

/**
 * Fetches aggregated site metrics from Supabase free tier,
 * automatically falling back to local device visits if unconfigured or over quota.
 */
export async function fetchSiteMetrics(): Promise<SiteMetricsSummary> {
  if (!isRemoteConfigured()) {
    return aggregateLocalMetrics();
  }

  try {
    const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/rpc/get_site_metrics`, {
      method: 'POST',
      headers: getSupabaseHeaders(true),
      body: '{}',
    });

    if (!res.ok) {
      return aggregateLocalMetrics();
    }

    const data = (await res.json()) as Omit<SiteMetricsSummary, 'mode'>;
    if (typeof data?.totalVisits !== 'number') {
      return aggregateLocalMetrics();
    }

    return {
      ...data,
      mode: 'global',
    };
  } catch {
    return aggregateLocalMetrics();
  }
}
