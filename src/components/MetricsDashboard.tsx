import { useCallback, useEffect, useState } from 'react';
import {
  fetchSiteMetrics,
  type MetricBucket,
  type SiteMetricsSummary,
} from '../utils/analytics';

interface MetricsDashboardProps {
  onExit: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function BreakdownCard({
  title,
  items,
  total,
}: {
  title: string;
  items: MetricBucket[];
  total: number;
}) {
  const safeTotal = Math.max(1, total);

  return (
    <section
      className="rounded-lg p-4 border flex flex-col gap-3"
      style={{
        backgroundColor: 'var(--hud-bg)',
        borderColor: 'var(--border)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <h2
        className="text-[11px] font-mono tracking-[0.08em] uppercase"
        style={{ color: 'var(--ink-muted)' }}
      >
        {title}
      </h2>

      {items.length === 0 ? (
        <p className="text-xs font-mono py-3" style={{ color: 'var(--ink-subtle)' }}>
          No data yet
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item) => {
            const pct = Math.round((item.count / safeTotal) * 100);
            return (
              <li key={item.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs font-mono gap-2">
                  <span className="truncate" style={{ color: 'var(--ink)' }}>
                    {item.label}
                  </span>
                  <span
                    className="tabular-nums shrink-0"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {item.count}{' '}
                    <span style={{ color: 'var(--accent)' }}>({pct}%)</span>
                  </span>
                </div>
                <div
                  className="w-full h-1 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--border)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${Math.max(4, pct)}%`,
                      backgroundColor: 'var(--accent)',
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function MetricsDashboard({ onExit }: MetricsDashboardProps) {
  const [metrics, setMetrics] = useState<SiteMetricsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const data = await fetchSiteMetrics();
    setMetrics(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const maxDaily = Math.max(1, ...(metrics?.dailyVisits.map((d) => d.count) ?? [1]));

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center px-5 py-6 sm:p-9 md:p-11 overflow-y-auto"
      style={{
        color: 'var(--ink)',
        userSelect: 'auto',
      }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onExit}
            title="Back to ganzo"
            aria-label="Back to ganzo"
            className="hud-pill inline-flex items-center justify-center rounded-full h-9 w-9"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ color: 'var(--accent)' }}
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </button>

          <h1
            className="text-2xl sm:text-3xl font-light tracking-[-0.03em]"
            style={{
              fontFamily: '"Fraunces", Georgia, serif',
              fontVariationSettings: "'wght' 340, 'opsz' 72, 'SOFT' 30",
              color: 'var(--ink)',
            }}
          >
            Site Metrics
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="hud-pill inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[11px]"
            style={{ color: 'var(--ink-muted)' }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                backgroundColor:
                  metrics?.mode === 'global' ? '#06D6A0' : 'var(--accent)',
              }}
            />
            <span>{metrics?.mode === 'global' ? 'Global' : 'Local'}</span>
          </span>

          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="hud-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono disabled:opacity-50"
          >
            <span aria-hidden="true" style={{ color: 'var(--accent)' }}>
              ↻
            </span>
            <span>{loading ? 'Loading' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      <main className="w-full max-w-5xl flex flex-col gap-5 pb-10">
        {/* Top KPI Row */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Total Visits', value: metrics?.totalVisits ?? 0 },
            { label: 'Unique Visitors', value: metrics?.uniqueVisitors ?? 0 },
            { label: 'Last 24h', value: metrics?.visitsLast24h ?? 0 },
            { label: 'Last 7 Days', value: metrics?.visitsLast7d ?? 0 },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-lg p-4 border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--hud-bg)',
                borderColor: 'var(--border)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <span
                className="text-[10.5px] font-mono uppercase tracking-[0.07em]"
                style={{ color: 'var(--ink-muted)' }}
              >
                {kpi.label}
              </span>
              <span
                className="text-3xl sm:text-4xl font-light tabular-nums"
                style={{
                  fontFamily: '"Fraunces", Georgia, serif',
                  fontVariationSettings: "'wght' 340, 'opsz' 144",
                  color: 'var(--accent)',
                }}
              >
                {kpi.value}
              </span>
            </div>
          ))}
        </section>

        {/* 14-Day Activity Chart */}
        <section
          className="rounded-lg p-4 sm:p-5 border flex flex-col gap-3"
          style={{
            backgroundColor: 'var(--hud-bg)',
            borderColor: 'var(--border)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2
              className="text-[11px] font-mono tracking-[0.08em] uppercase"
              style={{ color: 'var(--ink-muted)' }}
            >
              Visits — Last 14 Days
            </h2>
          </div>

          <div className="h-28 flex items-end gap-1.5 sm:gap-2 pt-2">
            {(metrics?.dailyVisits ?? []).map((day) => {
              const heightPct = day.count === 0 ? 4 : Math.max(10, (day.count / maxDaily) * 100);
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.count} visits`}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                >
                  <div
                    className="w-full rounded-t-sm transition-all duration-500"
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor:
                        day.count > 0 ? 'var(--accent)' : 'var(--border)',
                      opacity: day.count > 0 ? 0.85 : 0.45,
                    }}
                  />
                  <span
                    className="text-[9px] font-mono tabular-nums hidden sm:block"
                    style={{ color: 'var(--ink-subtle)' }}
                  >
                    {day.date.slice(3)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Traffic Breakdown Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <BreakdownCard
            title="Traffic Sources"
            items={metrics?.byReferrer ?? []}
            total={metrics?.totalVisits ?? 0}
          />
          <BreakdownCard
            title="Devices"
            items={metrics?.byDevice ?? []}
            total={metrics?.totalVisits ?? 0}
          />
          <BreakdownCard
            title="Pages"
            items={metrics?.byPage ?? []}
            total={metrics?.totalVisits ?? 0}
          />
          <BreakdownCard
            title="Operating Systems"
            items={metrics?.byOS ?? []}
            total={metrics?.totalVisits ?? 0}
          />
          <BreakdownCard
            title="Browsers"
            items={metrics?.byBrowser ?? []}
            total={metrics?.totalVisits ?? 0}
          />
          <BreakdownCard
            title="Regions (Timezone)"
            items={metrics?.byTimezone ?? []}
            total={metrics?.totalVisits ?? 0}
          />
        </div>

        {/* Recent Visits Table */}
        <section
          className="rounded-lg p-4 border flex flex-col gap-3"
          style={{
            backgroundColor: 'var(--hud-bg)',
            borderColor: 'var(--border)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <h2
            className="text-[11px] font-mono tracking-[0.08em] uppercase"
            style={{ color: 'var(--ink-muted)' }}
          >
            Recent Visits
          </h2>

          {!metrics || metrics.recentVisits.length === 0 ? (
            <p className="text-xs font-mono py-3" style={{ color: 'var(--ink-subtle)' }}>
              No visits recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11.5px] font-mono border-collapse">
                <thead>
                  <tr
                    className="border-b"
                    style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                  >
                    <th className="py-2 pr-3 font-normal">Page</th>
                    <th className="py-2 pr-3 font-normal">Source</th>
                    <th className="py-2 pr-3 font-normal">Device</th>
                    <th className="py-2 pr-3 font-normal">OS / Browser</th>
                    <th className="py-2 pr-3 font-normal">Region</th>
                    <th className="py-2 font-normal text-right">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {metrics.recentVisits.map((v, idx) => (
                    <tr key={`${v.createdAt}-${idx}`}>
                      <td className="py-2 pr-3" style={{ color: 'var(--accent)' }}>
                        {v.page}
                      </td>
                      <td className="py-2 pr-3">{v.referrer}</td>
                      <td className="py-2 pr-3">{v.device}</td>
                      <td className="py-2 pr-3" style={{ color: 'var(--ink-muted)' }}>
                        {v.os} · {v.browser}
                      </td>
                      <td className="py-2 pr-3" style={{ color: 'var(--ink-muted)' }}>
                        {v.timezone}
                      </td>
                      <td
                        className="py-2 text-right tabular-nums"
                        style={{ color: 'var(--ink-subtle)' }}
                      >
                        {formatRelativeTime(v.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
