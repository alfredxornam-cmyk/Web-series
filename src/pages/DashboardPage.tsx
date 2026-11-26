import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  LayoutGrid,
  LogOut,
  Menu,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  X,
} from 'lucide-react';
import {
  BreakdownBars,
  InteractiveTrendChart,
  type TimeseriesPoint,
} from '../components/AnalyticsCharts.tsx';
import { useAuth } from '../context/AuthContext.tsx';

export interface DashboardWidgetConfig {
  id: string;
  type:
    | 'kpi_overview'
    | 'realtime_stream'
    | 'category_breakdown'
    | 'mood_wellbeing'
    | 'sync_health'
    | 'recent_sessions'
    | 'quick_checkin';
  title: string;
  colSpan: 1 | 2 | 3;
  visible: boolean;
  order: number;
}

interface CompanionSessionRow {
  id: number;
  companionName: string;
  memberAlias: string;
  category: string;
  channel: string;
  durationMinutes: number;
  satisfactionScore: number;
  responseLatencyMs: number;
  moodState: string;
  notes?: string;
  hasEncryptedNotes: boolean;
  syncStatus: string;
  recordedAt: string;
}

interface SyncEventRow {
  id: number;
  region: string;
  payloadType: string;
  recordsSynced: number;
  latencyMs: number;
  checksum: string;
  status: string;
  createdAt: string;
}

interface AnalyticsSummary {
  window: string;
  kpis: {
    totalSessions: number;
    avgSatisfaction: number;
    avgDurationMin: number;
    avgLatencyMs: number;
    syncHealthPercent: number;
  };
  categories: Array<{ name: string; count: number }>;
  channels: Array<{ name: string; count: number }>;
  moods: Array<{ name: string; count: number }>;
  timeseries: TimeseriesPoint[];
  syncEvents: SyncEventRow[];
  sessions: CompanionSessionRow[];
}

interface DashboardLayoutState {
  gridColumns: 2 | 3;
  density: 'comfortable' | 'compact';
  widgets: DashboardWidgetConfig[];
}

export function DashboardPage({
  onNavigate,
  onOpenAccessibility,
}: {
  onNavigate: (path: string) => void;
  onOpenAccessibility: () => void;
}) {
  const { user, token, accessibility, apiFetch, logout } = useAuth();

  const [windowKey, setWindowKey] = useState<'15m' | '1h' | '24h' | '7d'>(
    '24h'
  );
  const [liveStreamActive, setLiveStreamActive] = useState(true);
  const [streamConnected, setStreamConnected] = useState(false);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [layout, setLayout] = useState<DashboardLayoutState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutNotice, setLayoutNotice] = useState<string | null>(null);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);

  // Widget interactive state
  const [chartMetric, setChartMetric] = useState<
    'durationMinutes' | 'responseLatencyMs' | 'satisfactionScore'
  >('durationMinutes');
  const [breakdownTab, setBreakdownTab] = useState<'categories' | 'channels'>(
    'categories'
  );
  const [sessionSearch, setSessionSearch] = useState('');
  const [syncingNow, setSyncingNow] = useState(false);

  // Quick check-in form state
  const [companionName, setCompanionName] = useState('');
  const [memberAlias, setMemberAlias] = useState('');
  const [category, setCategory] = useState('Daily Check-In');
  const [channel, setChannel] = useState('Voice');
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [satisfactionScore, setSatisfactionScore] = useState(5);
  const [moodState, setMoodState] = useState('Calm');
  const [notes, setNotes] = useState('');
  const [submittingSession, setSubmittingSession] = useState(false);
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      onNavigate('/login');
    }
  }, [user, onNavigate]);

  const loadInitialData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, layoutRes] = await Promise.all([
        apiFetch(`/api/analytics/summary?window=${windowKey}`),
        apiFetch('/api/dashboard/layout'),
      ]);
      if (!summaryRes.ok) {
        throw new Error('Unable to load analytics data.');
      }
      const summaryData = (await summaryRes.json()) as AnalyticsSummary;
      setSummary(summaryData);

      if (layoutRes.ok) {
        const layoutData = (await layoutRes.json()) as {
          layout: DashboardLayoutState;
        };
        setLayout(layoutData.layout);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, token, windowKey]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Real-Time SSE stream via fetch ReadableStream (keeps Bearer token out of URLs)
  useEffect(() => {
    if (!token || !liveStreamActive) {
      setStreamConnected(false);
      return;
    }

    const controller = new AbortController();

    async function connectStream() {
      try {
        const res = await fetch(
          `/api/analytics/stream?window=${encodeURIComponent(windowKey)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        if (!res.ok || !res.body) {
          setStreamConnected(false);
          return;
        }
        setStreamConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const line = frame.trim();
            if (line.startsWith('data:')) {
              const jsonText = line.slice(5).trim();
              try {
                const parsed = JSON.parse(jsonText) as AnalyticsSummary;
                setSummary(parsed);
              } catch {
                // Ignore partial JSON frame
              }
            }
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setStreamConnected(false);
        }
      }
    }

    void connectStream();
    return () => {
      controller.abort();
      setStreamConnected(false);
    };
  }, [token, windowKey, liveStreamActive]);

  const sortedWidgets = useMemo(() => {
    if (!layout) return [];
    return [...layout.widgets].sort((a, b) => a.order - b.order);
  }, [layout]);

  const filteredSessions = useMemo(() => {
    if (!summary) return [];
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return summary.sessions;
    return summary.sessions.filter(
      (s) =>
        s.companionName.toLowerCase().includes(q) ||
        s.memberAlias.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.moodState.toLowerCase().includes(q)
    );
  }, [summary, sessionSearch]);

  const handleSaveLayout = async () => {
    if (!layout) return;
    setSavingLayout(true);
    setLayoutNotice(null);
    try {
      const res = await apiFetch('/api/dashboard/layout', {
        method: 'PUT',
        body: JSON.stringify(layout),
      });
      if (!res.ok) {
        throw new Error('Could not save layout.');
      }
      setLayoutNotice('Custom layout saved to PostgreSQL.');
    } catch (err) {
      setLayoutNotice(
        err instanceof Error ? err.message : 'Unable to save layout.'
      );
    } finally {
      setSavingLayout(false);
    }
  };

  const handleResetLayout = async () => {
    setSavingLayout(true);
    setLayoutNotice(null);
    try {
      const res = await apiFetch('/api/dashboard/layout', {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = (await res.json()) as { layout: DashboardLayoutState };
        setLayout(data.layout);
        setLayoutNotice('Restored default layout.');
      }
    } finally {
      setSavingLayout(false);
    }
  };

  const moveWidget = (id: string, direction: -1 | 1) => {
    if (!layout) return;
    const ordered = [...layout.widgets].sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((w) => w.id === id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;
    const swapped = [...ordered];
    const [moved] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, moved);
    setLayout({
      ...layout,
      widgets: swapped.map((w, i) => ({ ...w, order: i })),
    });
  };

  const handleDropWidget = (targetId: string) => {
    if (!layout || !draggedWidgetId || draggedWidgetId === targetId) return;
    const ordered = [...layout.widgets].sort((a, b) => a.order - b.order);
    const fromIdx = ordered.findIndex((w) => w.id === draggedWidgetId);
    const toIdx = ordered.findIndex((w) => w.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const updated = [...ordered];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);
    setLayout({
      ...layout,
      widgets: updated.map((w, i) => ({ ...w, order: i })),
    });
    setDraggedWidgetId(null);
  };

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSession(true);
    setSessionFeedback(null);
    try {
      const res = await apiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          companionName,
          memberAlias,
          category,
          channel,
          durationMinutes,
          satisfactionScore,
          moodState,
          notes,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not log companion session.');
      }
      setCompanionName('');
      setMemberAlias('');
      setNotes('');
      setSessionFeedback('Session encrypted & saved to PostgreSQL.');
      await loadInitialData();
    } catch (err) {
      setSessionFeedback(
        err instanceof Error ? err.message : 'Unable to save session.'
      );
    } finally {
      setSubmittingSession(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncingNow(true);
    try {
      await apiFetch('/api/sync/push', { method: 'POST' });
      await loadInitialData();
    } finally {
      setSyncingNow(false);
    }
  };

  const handleExportCsv = () => {
    if (!summary) return;
    const header =
      'ID,Companion,Member,Category,Channel,DurationMin,Satisfaction,LatencyMs,Mood,RecordedAt\n';
    const rows = summary.sessions
      .map(
        (s) =>
          `${s.id},"${s.companionName}","${s.memberAlias}","${s.category}","${s.channel}",${s.durationMinutes},${s.satisfactionScore},${s.responseLatencyMs},"${s.moodState}","${s.recordedAt}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kithline-telemetry-${windowKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!user) {
    return null;
  }

  const gridColsClass =
    layout?.gridColumns === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3';
  const cardPaddingClass = layout?.density === 'compact' ? 'p-4' : 'p-6';

  function getSpanClass(colSpan: 1 | 2 | 3): string {
    if (layout?.gridColumns === 2) {
      return colSpan >= 2 ? 'lg:col-span-2' : 'lg:col-span-1';
    }
    if (colSpan === 3) return 'lg:col-span-3';
    if (colSpan === 2) return 'lg:col-span-2';
    return 'lg:col-span-1';
  }

  const renderWidgetBody = (widget: DashboardWidgetConfig) => {
    if (!summary) {
      return (
        <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
      );
    }

    switch (widget.type) {
      case 'kpi_overview':
        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="kith-muted text-xs font-medium text-slate-600">
                Active Check-Ins
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {summary.kpis.totalSessions}
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-500">
                Window: {windowKey}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="kith-muted text-xs font-medium text-slate-600">
                Satisfaction Score
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {summary.kpis.avgSatisfaction} / 5.0
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-500">
                Verified member feedback
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="kith-muted text-xs font-medium text-slate-600">
                Avg. Session Length
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {summary.kpis.avgDurationMin} min
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-500">
                Across all care channels
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="kith-muted text-xs font-medium text-slate-600">
                API Response Latency
              </p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-teal-800 tabular-nums">
                {summary.kpis.avgLatencyMs} ms
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-500">
                Sync health {summary.kpis.syncHealthPercent}%
              </p>
            </div>
          </div>
        );

      case 'realtime_stream':
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setChartMetric('durationMinutes')}
                  className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                    chartMetric === 'durationMinutes'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Duration
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('responseLatencyMs')}
                  className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                    chartMetric === 'responseLatencyMs'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Latency
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('satisfactionScore')}
                  className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                    chartMetric === 'satisfactionScore'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Satisfaction
                </button>
              </div>
              {accessibility.plainLanguage && (
                <p className="text-xs text-teal-800">
                  Tip: Hover or press Tab across dots to inspect each visit.
                </p>
              )}
            </div>
            <InteractiveTrendChart
              data={summary.timeseries}
              metric={chartMetric}
            />
          </div>
        );

      case 'mood_wellbeing':
        return (
          <div className="space-y-4">
            <BreakdownBars
              items={summary.moods}
              total={summary.kpis.totalSessions}
            />
            {accessibility.plainLanguage && (
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                Shows how members felt after recent companion conversations.
              </p>
            )}
          </div>
        );

      case 'category_breakdown':
        return (
          <div className="space-y-4">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 w-fit">
              <button
                type="button"
                onClick={() => setBreakdownTab('categories')}
                className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                  breakdownTab === 'categories'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Service Category
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab('channels')}
                className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                  breakdownTab === 'channels'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Channel
              </button>
            </div>
            <BreakdownBars
              items={
                breakdownTab === 'categories'
                  ? summary.categories
                  : summary.channels
              }
              total={summary.kpis.totalSessions}
            />
          </div>
        );

      case 'sync_health':
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                Region: europe-west2
              </span>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncingNow}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`}
                />
                <span>{syncingNow ? 'Syncing...' : 'Sync Now'}</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {summary.syncEvents.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {ev.payloadType}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {ev.checksum} · {ev.recordsSynced} records
                    </p>
                  </div>
                  <div className="text-right font-mono text-slate-700 tabular-nums">
                    <p>{ev.latencyMs} ms</p>
                    <p className="text-[11px] text-emerald-700">{ev.status}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'recent_sessions':
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="search"
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="Filter by companion, member, or mood..."
                aria-label="Filter recent companion sessions"
                className="min-h-[40px] w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
              />
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {filteredSessions.length} entries
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 pr-4">Companion</th>
                    <th className="py-2.5 pr-4">Member</th>
                    <th className="py-2.5 pr-4">Category & Channel</th>
                    <th className="py-2.5 pr-4">Mood</th>
                    <th className="py-2.5 pr-4 text-right">Duration</th>
                    <th className="py-2.5 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.slice(0, 8).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        <div>{row.companionName}</div>
                        {row.notes && (
                          <div className="mt-0.5 text-xs font-normal text-slate-500">
                            {row.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {row.memberAlias}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {row.category} · {row.channel}
                      </td>
                      <td className="py-3 pr-4 text-slate-800">
                        {row.moodState}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-700">
                        {row.durationMinutes}m
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                        {row.satisfactionScore}/5
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'quick_checkin':
        return (
          <form onSubmit={handleLogSession} className="space-y-3">
            {sessionFeedback && (
              <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-900">
                {sessionFeedback}
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sess-comp"
                  className="block text-xs font-medium text-slate-700"
                >
                  Companion Name
                </label>
                <input
                  id="sess-comp"
                  type="text"
                  required
                  value={companionName}
                  onChange={(e) => setCompanionName(e.target.value)}
                  placeholder="Clara Bennett"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="sess-mem"
                  className="block text-xs font-medium text-slate-700"
                >
                  Member Alias
                </label>
                <input
                  id="sess-mem"
                  type="text"
                  required
                  value={memberAlias}
                  onChange={(e) => setMemberAlias(e.target.value)}
                  placeholder="Member #412"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sess-cat"
                  className="block text-xs font-medium text-slate-700"
                >
                  Category
                </label>
                <select
                  id="sess-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option>Daily Check-In</option>
                  <option>Wellness Support</option>
                  <option>Care Coordination</option>
                  <option>Community Call</option>
                  <option>Mobility Assist</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="sess-chan"
                  className="block text-xs font-medium text-slate-700"
                >
                  Channel
                </label>
                <select
                  id="sess-chan"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option>Voice</option>
                  <option>Video</option>
                  <option>In-Person</option>
                  <option>Message</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="sess-dur"
                  className="block text-xs font-medium text-slate-700"
                >
                  Minutes
                </label>
                <input
                  id="sess-dur"
                  type="number"
                  min={1}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="sess-sat"
                  className="block text-xs font-medium text-slate-700"
                >
                  Rating (1-5)
                </label>
                <input
                  id="sess-sat"
                  type="number"
                  min={1}
                  max={5}
                  value={satisfactionScore}
                  onChange={(e) =>
                    setSatisfactionScore(Number(e.target.value))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="sess-mood"
                  className="block text-xs font-medium text-slate-700"
                >
                  Mood
                </label>
                <select
                  id="sess-mood"
                  value={moodState}
                  onChange={(e) => setMoodState(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                >
                  <option>Calm</option>
                  <option>Engaged</option>
                  <option>Supported</option>
                  <option>Needs Follow-Up</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="sess-notes"
                className="block text-xs font-medium text-slate-700"
              >
                Private Notes (AES-256-GCM Encrypted)
              </label>
              <textarea
                id="sess-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Encrypted before storage in PostgreSQL..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submittingSession}
              className="min-h-[44px] w-full rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {submittingSession ? 'Encrypting & Saving...' : 'Record Check-In'}
            </button>
          </form>
        );
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="kith-surface hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-5 lg:flex">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-left text-xl font-bold tracking-tight text-slate-900"
          >
            Kithline
          </button>

          <nav className="space-y-1.5" aria-label="Workspace navigation">
            <button
              type="button"
              onClick={() => setCustomizerOpen(false)}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-lg bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-900"
            >
              <LayoutGrid className="h-4 w-4" />
              <span>Live Analytics</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <Sliders className="h-4 w-4" />
              <span>Customize Widgets</span>
            </button>

            <button
              type="button"
              onClick={onOpenAccessibility}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <Eye className="h-4 w-4" />
              <span>Reading Comfort</span>
            </button>

            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <Shield className="h-4 w-4 text-teal-700" />
                <span>Admin Console</span>
              </button>
            )}
          </nav>
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="text-xs">
            <p className="font-semibold text-slate-900">{user.displayName}</p>
            <p className="kith-muted truncate text-slate-500">
              {user.email} · {user.role}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void logout().then(() => onNavigate('/'));
            }}
            className="flex min-h-[40px] w-full items-center gap-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex bg-slate-900/40 lg:hidden">
          <div className="kith-surface flex h-full w-72 flex-col justify-between bg-white p-5">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-bold">Kithline</span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setCustomizerOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  <Sliders className="h-4 w-4" />
                  <span>Customize Widgets</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAccessibility();
                    setMobileMenuOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
                >
                  <Eye className="h-4 w-4" />
                  <span>Reading Comfort</span>
                </button>
                {user.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin')}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
                  >
                    <Shield className="h-4 w-4 text-teal-700" />
                    <span>Admin Console</span>
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void logout().then(() => onNavigate('/'));
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header className="kith-surface sticky top-0 z-20 border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setMobileMenuOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="kith-muted text-xs text-slate-500">
                  Workspace / Live Analytics
                </p>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Companion Telemetry Dashboard
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Time Window Filter */}
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(['15m', '1h', '24h', '7d'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWindowKey(w)}
                    className={`min-h-[36px] rounded-md px-2.5 py-1 font-mono text-xs font-semibold whitespace-nowrap ${
                      windowKey === w
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setLiveStreamActive((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                {liveStreamActive ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-teal-700" />
                    <span>
                      {streamConnected ? 'Live Stream On' : 'Connecting...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-slate-600" />
                    <span>Stream Paused</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setCustomizerOpen((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Customize Layout</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          {/* Layout & Widget Customizer Panel */}
          {customizerOpen && layout && (
            <section
              aria-label="Dashboard layout customizer"
              className="kith-surface rounded-2xl border border-teal-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Customize Your Dashboard Layout & Widgets
                  </h2>
                  <p className="kith-muted mt-1 text-sm text-slate-600">
                    Show or hide widgets, drag or use arrows to reorder, adjust
                    column widths, and save directly to your PostgreSQL profile.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetLayout}
                    disabled={savingLayout}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Default</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveLayout}
                    disabled={savingLayout}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{savingLayout ? 'Saving...' : 'Save Layout'}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close customizer"
                    onClick={() => setCustomizerOpen(false)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {layoutNotice && (
                <p className="mt-3 text-xs font-medium text-teal-800">
                  {layoutNotice}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-6 border-b border-slate-200 pb-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">
                    Grid Columns
                  </span>
                  <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                    {([2, 3] as const).map((cols) => (
                      <button
                        key={cols}
                        type="button"
                        onClick={() =>
                          setLayout({ ...layout, gridColumns: cols })
                        }
                        className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold ${
                          layout.gridColumns === cols
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {cols} Columns
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">
                    Card Spacing Density
                  </span>
                  <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                    {(['comfortable', 'compact'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setLayout({ ...layout, density: d })}
                        className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                          layout.density === d
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {sortedWidgets.map((widget, idx) => (
                  <div
                    key={widget.id}
                    draggable
                    onDragStart={() => setDraggedWidgetId(widget.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropWidget(widget.id)}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-slate-500">
                        {idx + 1}.
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {widget.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Width for ${widget.title}`}
                        value={widget.colSpan}
                        onChange={(e) => {
                          const nextSpan = Number(e.target.value) as 1 | 2 | 3;
                          setLayout({
                            ...layout,
                            widgets: layout.widgets.map((w) =>
                              w.id === widget.id
                                ? { ...w, colSpan: nextSpan }
                                : w
                            ),
                          });
                        }}
                        className="min-h-[36px] rounded-md border border-slate-300 bg-white px-2 text-xs font-medium"
                      >
                        <option value={1}>1 Column</option>
                        <option value={2}>2 Columns</option>
                        <option value={3}>Full Width</option>
                      </select>

                      <button
                        type="button"
                        aria-label={`Move ${widget.title} up`}
                        disabled={idx === 0}
                        onClick={() => moveWidget(widget.id, -1)}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${widget.title} down`}
                        disabled={idx === sortedWidgets.length - 1}
                        onClick={() => moveWidget(widget.id, 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setLayout({
                            ...layout,
                            widgets: layout.widgets.map((w) =>
                              w.id === widget.id
                                ? { ...w, visible: !w.visible }
                                : w
                            ),
                          })
                        }
                        className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold ${
                          widget.visible
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {widget.visible ? 'Visible' : 'Hidden'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Dynamic Customizable Widget Grid */}
          {loading && !summary ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : (
            <div className={`grid grid-cols-1 gap-6 ${gridColsClass}`}>
              {sortedWidgets
                .filter((w) => w.visible)
                .map((widget) => (
                  <section
                    key={widget.id}
                    className={`kith-surface rounded-2xl border border-slate-200 bg-white ${cardPaddingClass} ${getSpanClass(
                      widget.colSpan
                    )}`}
                  >
                    <h2 className="font-display mb-4 text-base font-bold text-slate-900">
                      {widget.title}
                    </h2>
                    {renderWidgetBody(widget)}
                  </section>
                ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
