'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CirclePause,
  CirclePlay,
  Clock3,
  Radio,
  RefreshCw,
  Users,
} from 'lucide-react';
import { LoadingSpinner } from '@/components/agora-loading';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  MARKETPLACE_PRESENCE_POLL_MS,
  type LivePresenceSession,
} from '@/lib/marketplace-presence';

type LiveMonitorSnapshot = {
  generatedAt: string;
  activeMembers: number;
  activePageCategories: number;
  sessions: LivePresenceSession[];
  truncated: boolean;
  activeWindowSeconds: number;
};

type ChartSample = { time: string; label: string; activeMembers: number };
type ChartWindow = '5m' | '15m' | '1h';
const maxRetryIntervalMs = 60_000;

function isLiveMonitorSnapshot(value: unknown): value is LiveMonitorSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<LiveMonitorSnapshot>;
  return typeof snapshot.generatedAt === 'string'
    && Number.isSafeInteger(snapshot.activeMembers)
    && Number.isSafeInteger(snapshot.activePageCategories)
    && Array.isArray(snapshot.sessions)
    && typeof snapshot.truncated === 'boolean'
    && Number.isSafeInteger(snapshot.activeWindowSeconds);
}

function useLocalTime(value: string) {
  return new Intl.DateTimeFormat('en-GH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

export function SuperAdminLiveMonitor() {
  const [snapshot, setSnapshot] = useState<LiveMonitorSnapshot | null>(null);
  const [samples, setSamples] = useState<ChartSample[]>([]);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [chartWindow, setChartWindow] = useState<ChartWindow>('15m');
  const nextPollDelay = useRef(MARKETPLACE_PRESENCE_POLL_MS);
  const failures = useRef(0);
  const lastLoggedError = useRef('');
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const response = await fetch('/api/super/analytics/live', {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : 'Live presence could not be loaded.';
        throw new Error(message);
      }
      if (!isLiveMonitorSnapshot(payload)) throw new Error('The live presence response was invalid.');

      const sampleTime = new Date(payload.generatedAt);
      setSnapshot(payload);
      setLastUpdated(payload.generatedAt);
      setError('');
      failures.current = 0;
      lastLoggedError.current = '';
      nextPollDelay.current = MARKETPLACE_PRESENCE_POLL_MS;
      setSamples((currentSamples) => [
        ...currentSamples,
        {
          time: payload.generatedAt,
          label: new Intl.DateTimeFormat('en-GH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(sampleTime),
          activeMembers: payload.activeMembers,
        },
      ].slice(-80));
    } catch (refreshError) {
      const message = refreshError instanceof Error ? refreshError.message : 'Live presence could not be loaded.';
      failures.current += 1;
      nextPollDelay.current = Math.min(maxRetryIntervalMs, MARKETPLACE_PRESENCE_POLL_MS * 2 ** Math.min(failures.current, 2));
      if (lastLoggedError.current !== message) {
        console.error('Super Admin live monitor refresh failed:', refreshError);
        lastLoggedError.current = message;
      }
      setError(message);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    let active = true;
    let timeout: number | undefined;
    const poll = async () => {
      await refresh();
      if (active) timeout = window.setTimeout(() => void poll(), nextPollDelay.current);
    };
    void poll();
    return () => {
      active = false;
      if (timeout) window.clearTimeout(timeout);
    };
  }, [paused, refresh]);

  const connectionFresh = Boolean(lastUpdated && Date.now() - new Date(lastUpdated).getTime() < MARKETPLACE_PRESENCE_POLL_MS * 2);
  const freshSnapshot = snapshot && Date.now() - new Date(snapshot.generatedAt).getTime() < snapshot.activeWindowSeconds * 1_000
    ? snapshot
    : null;
  const visibleSamples = samples.filter((sample) => {
    const windowMs = chartWindow === '5m' ? 5 * 60_000 : chartWindow === '15m' ? 15 * 60_000 : 60 * 60_000;
    return Date.now() - new Date(sample.time).getTime() <= windowMs;
  });

  return (
    <div className="relative overflow-hidden rounded-[24px] border border-amber-500/35 bg-[#04080d] p-2 shadow-[0_0_0_1px_rgba(250,204,21,0.08),0_28px_80px_rgba(15,23,42,0.9)] backdrop-blur-sm sm:p-3">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(245,158,11,0.18),transparent_32%),radial-gradient(circle_at_bottom_right,_rgba(14,116,144,0.12),transparent_25%)]" />
      <div className="relative space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080e15]/95 px-3 py-2.5 shadow-inner shadow-amber-500/5 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-amber-300/60 bg-amber-300/10 text-amber-200 shadow-[0_0_18px_rgba(251,191,36,0.18)]">
              <Activity className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-wide text-amber-300">AGORA <span className="text-slate-500">/</span> PRESENCE</p>
              <p className="truncate text-[10px] text-slate-500">Marketplace live monitoring terminal</p>
            </div>
            <span className="hidden h-8 w-px bg-white/10 sm:block" />
            <div className="hidden sm:block">
              <p className="text-[9px] uppercase tracking-wider text-slate-500">Active accounts</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-white">{freshSnapshot ? freshSnapshot.activeMembers.toLocaleString('en-GH') : '—'}</p>
            </div>
            <div className="hidden sm:block">
              <p className="text-[9px] uppercase tracking-wider text-slate-500">Activity window</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-amber-200">{snapshot?.activeWindowSeconds ?? 60}s</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[9px] font-semibold uppercase tracking-wider ${connectionFresh ? 'border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-300' : 'border-amber-300/20 bg-amber-300/[0.05] text-amber-200'}`}>
              <span className={`size-1.5 rounded-full ${connectionFresh ? 'motion-safe:animate-pulse bg-emerald-400' : 'bg-amber-300'}`} />
              {connectionFresh ? 'Connected' : error ? 'Unavailable' : loading ? 'Connecting' : 'Waiting'}
            </span>
            <button type="button" onClick={() => setPaused((value) => !value)} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.02] px-2 text-[10px] text-slate-300 transition hover:border-amber-300/30 hover:text-amber-100">
              {paused ? <CirclePlay className="size-3.5" /> : <CirclePause className="size-3.5" />}
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" aria-label={loading ? 'Refreshing live presence' : 'Refresh live presence'} aria-busy={loading} onClick={() => void refresh()} disabled={loading} className="inline-flex size-8 items-center justify-center rounded-md border border-white/10 bg-white/[0.02] text-slate-300 transition hover:border-amber-300/30 hover:text-amber-100 disabled:opacity-50">
              {loading ? <LoadingSpinner size="sm" /> : <RefreshCw className="size-3.5" />}
            </button>
          </div>
        </div>

        <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/15 bg-[#070d14]/95 px-3 py-2.5 shadow-inner shadow-amber-500/5 sm:px-4">
          <div className="flex items-center gap-3">
            <span className="relative flex size-2.5">
              {connectionFresh && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-50" />}
              <span className={`relative inline-flex size-2.5 rounded-full ${connectionFresh ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]' : 'bg-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.8)]'}`} />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-200">SESSION ACTIVITY <span className="text-amber-300">· OPT-IN</span></p>
              <p className="mt-1 text-[10px] text-slate-500">
                {paused ? 'Updates paused' : connectionFresh ? 'Connected · opt-in authenticated sessions' : loading ? 'Connecting to the presence service' : error ? 'Connection unavailable' : 'Waiting for a fresh update'}
                {lastUpdated && ` · Updated ${useLocalTime(lastUpdated)}`}
              </p>
            </div>
          </div>
          <span className="rounded border border-amber-300/15 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-amber-100">Live · {snapshot?.activeWindowSeconds ?? 60}s window</span>
        </header>

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[0.04] p-4 text-sm text-amber-50 shadow-[inset_0_0_0_1px_rgba(252,211,77,0.08)]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <p>{error}</p>
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <article className="rounded-xl border border-emerald-400/20 bg-[linear-gradient(180deg,rgba(8,13,18,0.96),rgba(12,20,26,0.94))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-slate-400"><Users className="size-3.5 text-emerald-300" />Active opted-in accounts</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-white">{freshSnapshot ? freshSnapshot.activeMembers.toLocaleString('en-GH') : '—'}</p>
            <p className="mt-1 text-[11px] text-slate-500">Unique signed-in accounts, active in the last {snapshot?.activeWindowSeconds ?? 60}s</p>
          </article>
          <article className="rounded-xl border border-amber-400/20 bg-[linear-gradient(180deg,rgba(16,10,6,0.92),rgba(9,12,16,0.94))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.12em] text-slate-400"><Activity className="size-3.5 text-amber-300" />Active page categories</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-white">{freshSnapshot ? freshSnapshot.activePageCategories.toLocaleString('en-GH') : '—'}</p>
            <p className="mt-1 text-[11px] text-slate-500">Broad current route categories only; URL parameters are not stored</p>
          </article>
          <article className="rounded-xl border border-white/10 bg-[#090d12] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
          <p className="flex items-center gap-2 text-xs text-slate-400"><Radio className="size-3.5 text-slate-400" />Anonymous visitors</p>
          <p className="mt-3 text-lg font-semibold text-slate-300">Not instrumented</p>
          <p className="mt-1 text-[11px] text-slate-500">This monitor does not claim a total visitor count</p>
        </article>
        <article className="rounded-xl border border-white/[0.08] bg-[#090b0f] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
          <p className="flex items-center gap-2 text-xs text-slate-400"><Clock3 className="size-3.5 text-slate-400" />Commerce event stream</p>
          <p className="mt-3 text-lg font-semibold text-slate-300">Not connected</p>
          <p className="mt-1 text-[11px] text-slate-500">Orders and payments remain in the verified historical analytics</p>
        </article>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.65fr_1fr]">
        <section className="overflow-hidden rounded-xl border border-amber-300/15 bg-[#060b11]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
          <header className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.07] px-3 py-2.5 sm:px-4">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-100">Active account trend</h2>
              <p className="mt-1 text-[10px] text-slate-500">Measured samples collected while this monitor is open</p>
            </div>
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-black/20 p-0.5">
              {(['5m', '15m', '1h'] as const).map((range) => (
                <button key={range} type="button" onClick={() => setChartWindow(range)} aria-pressed={chartWindow === range} className={`rounded px-2 py-1 font-mono text-[9px] transition ${chartWindow === range ? 'bg-amber-300/15 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.12)]' : 'text-slate-500 hover:text-slate-200'}`}>
                  {range}
                </button>
              ))}
            </div>
          </header>
          <div className="h-[300px] border-b border-white/[0.06] p-2 sm:h-[390px] sm:p-3">
            {visibleSamples.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={visibleSamples} margin={{ top: 12, right: 10, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="presenceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#fbbf24" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#ffffff14" strokeDasharray="3 5" vertical />
                  <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 9 }} tickLine={false} axisLine={{ stroke: '#ffffff18' }} minTickGap={30} />
                  <YAxis allowDecimals={false} width={34} tick={{ fill: '#64748b', fontSize: 9 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ background: '#080d13', border: '1px solid #fbbf2440', borderRadius: 6, color: '#e2e8f0', fontSize: 11 }}
                    labelStyle={{ color: '#94a3b8' }}
                    formatter={(value) => [value, 'Active opted-in accounts']}
                  />
                  <Area type="monotone" dataKey="activeMembers" stroke="#fbbf24" strokeWidth={1.8} fill="url(#presenceFill)" activeDot={{ r: 3, fill: '#fff1b8', stroke: '#f59e0b', strokeWidth: 2 }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <Activity className="size-5 text-amber-200/60" />
                <p className="text-sm text-slate-400">{loading ? 'Waiting for the first live sample…' : 'No live samples are available.'}</p>
                <p className="max-w-md text-xs leading-5 text-slate-600">Samples are measured only after the authorized server endpoint responds. A blank chart is intentional when telemetry is not configured.</p>
              </div>
            )}
          </div>
          {freshSnapshot?.truncated && <p className="border-t border-amber-200/10 px-4 py-2 text-[11px] text-amber-100">Presence result reached its safety limit; the displayed count is a lower bound.</p>}
        </section>

        <section className="overflow-hidden rounded-xl border border-amber-300/15 bg-[#060b11]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
          <header className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-3 py-2.5 sm:px-4">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-100">Current session activity</h2>
              <p className="mt-1 text-[10px] text-slate-500">Latest broad page category · no account identifiers</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-400/20 px-2 py-1 font-mono text-[9px] text-emerald-300"><span className="size-1.5 rounded-full bg-emerald-400" />LIVE</span>
          </header>
          <div className="max-h-[390px] divide-y divide-white/[0.05] overflow-y-auto">
            {freshSnapshot?.sessions.length ? freshSnapshot.sessions.map((session, index) => (
              <div key={`${session.page}-${session.pageViewedAt}-${index}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-[10px] tabular-nums text-slate-400">{String(index + 1).padStart(2, '0')}</span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-200">Page viewed: <span className="text-amber-100">/{session.page}</span></p>
                    <p className="mt-1 text-[10px] text-slate-600">No account identifier exposed</p>
                  </div>
                </div>
                <time dateTime={session.pageViewedAt} className="shrink-0 text-[10px] tabular-nums text-slate-500">{useLocalTime(session.pageViewedAt)}</time>
              </div>
            )) : (
              <div className="flex min-h-44 flex-col items-center justify-center gap-2 px-5 text-center">
                <Clock3 className="size-4 text-slate-600" />
                <p className="text-xs text-slate-500">{loading ? 'Loading current sessions…' : error || !freshSnapshot ? 'Current session records are unavailable.' : 'No opted-in accounts are active.'}</p>
                <p className="text-[10px] text-slate-600">Page categories expire after the configured activity window.</p>
              </div>
            )}
          </div>
        </section>
      </div>

      <p className="px-1 text-[10px] leading-5 text-slate-600">
        Privacy and coverage: presence is optional, account-linked internally, and limited to signed-in users who opted in. Anonymous visitors, product impressions, searches, cart events, conversions, and live order/payment transitions are not measured by this stream. No financial or operational action is triggered.
      </p>
    </div>
    </div>
  );
}
