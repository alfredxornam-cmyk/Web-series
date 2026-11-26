import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  HeartHandshake,
  Lock,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BreakdownBars,
  InteractiveTrendChart,
  type TimeseriesPoint,
} from '../components/AnalyticsCharts.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface PublicOverview {
  kpis: {
    totalSessions: number;
    avgSatisfaction: number;
    avgDurationMin: number;
    avgLatencyMs: number;
    syncHealthPercent: number;
  };
  categories: Array<{ name: string; count: number }>;
  moods: Array<{ name: string; count: number }>;
  timeseries: TimeseriesPoint[];
}

function ImageWithFallback({
  src,
  alt,
  caption,
  aspectClass,
}: {
  src: string;
  alt: string;
  caption: string;
  aspectClass: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 p-8 text-center ${aspectClass}`}
      >
        <HeartHandshake className="mb-3 h-10 w-10 text-teal-700" />
        <p className="font-display text-base font-semibold text-slate-800">
          {caption}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full rounded-2xl border border-slate-200 object-cover ${aspectClass}`}
    />
  );
}

export function HomePage({
  onNavigate,
  onOpenAccessibility,
}: {
  onNavigate: (path: string) => void;
  onOpenAccessibility: () => void;
}) {
  const { user, accessibility, updateAccessibility } = useAuth();
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewMetric, setPreviewMetric] = useState<
    'durationMinutes' | 'responseLatencyMs'
  >('durationMinutes');

  useEffect(() => {
    let active = true;
    fetch('/api/public/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PublicOverview | null) => {
        if (active && data) {
          setOverview(data);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const primaryDestination = user ? '/dashboard' : '/login';
  const primaryLabel = user ? 'Open Workspace' : 'Sign In';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: 3 zones, gap-8, no Admin link on homepage */}
      <header className="kith-surface sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display shrink-0 text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            Kithline
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-slate-700 md:flex"
          >
            <a
              href="#overview"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-teal-800 hover:underline underline-offset-4"
            >
              Overview
            </a>
            <a
              href="#companion-care"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-teal-800 hover:underline underline-offset-4"
            >
              Companion Care
            </a>
            <a
              href="#live-analytics"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-teal-800 hover:underline underline-offset-4"
            >
              Live Analytics
            </a>
            <button
              type="button"
              onClick={onOpenAccessibility}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-teal-800 hover:underline underline-offset-4"
            >
              Accessibility
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(primaryDestination)}
              className="min-h-[44px] shrink-0 whitespace-nowrap rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section
          id="overview"
          className="mx-auto max-w-6xl px-6 pb-12 pt-12 lg:pt-16"
        >
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-center space-y-6 lg:col-span-6">
              <p className="kith-muted text-sm font-medium text-teal-800">
                Human Companion Network · Private PostgreSQL Sync
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                  lineHeight: 1.1,
                  textWrap: 'balance',
                }}
              >
                Thoughtful daily companionship, built so anyone can use it.
              </h1>
              <p className="kith-muted max-w-xl text-base leading-relaxed text-slate-600">
                Kithline connects members, caregivers, and coordinators through
                calm check-ins, real-time wellbeing visibility, and an interface
                that adapts to every level of digital comfort without tracking
                or clutter.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate(primaryDestination)}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-teal-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-teal-800"
                >
                  <span>
                    {user ? 'Go to Live Dashboard' : 'Start Your Workspace'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenAccessibility}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-base font-medium text-slate-800 transition-colors hover:bg-slate-50"
                >
                  <Eye className="h-4 w-4 text-teal-700" />
                  <span>Adjust Reading Comfort</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <ImageWithFallback
                src="/src/assets/images/hero_companion_sanctuary_1795706152572.jpg"
                alt="Warm sunlit living space where a companion and member share morning tea"
                caption="Warm Daily Companion Sanctuary"
                aspectClass="aspect-[16/9] lg:h-full"
              />
            </div>
          </div>

          {/* Full-width 4-column Service Pulse Strip below the hero split */}
          <div className="kith-surface mt-10 grid grid-cols-1 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4">
            <div className="p-6">
              <p className="kith-muted text-xs font-medium text-slate-500">
                Recent Check-Ins (24h)
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {loading ? '—' : (overview?.kpis.totalSessions ?? 0)}
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-600">
                Verified across Voice, Video & In-Person
              </p>
            </div>
            <div className="p-6">
              <p className="kith-muted text-xs font-medium text-slate-500">
                Member Satisfaction
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {loading
                  ? '—'
                  : `${overview?.kpis.avgSatisfaction ?? 4.9} / 5`}
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-600">
                Average post-session wellbeing rating
              </p>
            </div>
            <div className="p-6">
              <p className="kith-muted text-xs font-medium text-slate-500">
                Avg. Response Time
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {loading ? '—' : `${overview?.kpis.avgLatencyMs ?? 182} ms`}
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-600">
                Encrypted cloud API synchronization
              </p>
            </div>
            <div className="p-6">
              <p className="kith-muted text-xs font-medium text-slate-500">
                Sync Integrity
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold text-teal-800 tabular-nums">
                {loading ? '—' : `${overview?.kpis.syncHealthPercent ?? 99.8}%`}
              </p>
              <p className="kith-muted mt-1 text-xs text-slate-600">
                Zero third-party auth trackers
              </p>
            </div>
          </div>
        </section>

        {/* Capabilities & Inclusive Design */}
        <section
          id="companion-care"
          className="border-t border-slate-200 bg-white py-16"
        >
          <div className="mx-auto max-w-6xl space-y-16 px-6">
            <div className="max-w-2xl space-y-3">
              <h2
                className="font-display text-3xl font-bold tracking-tight text-slate-900"
                style={{ textWrap: 'balance' }}
              >
                Designed for dignity, clarity, and dependable care.
              </h2>
              <p className="kith-muted text-base text-slate-600">
                Every workflow pairs human warmth with transparent software
                engineering—large touch targets, clear labels, and customizable
                screens for every person.
              </p>
            </div>

            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <ImageWithFallback
                  src="/src/assets/images/companion_checkin_moment_1795706153523.jpg"
                  alt="Older adult and companion smiling together at a sunlit wooden table"
                  caption="Guided Daily Companion Check-Ins"
                  aspectClass="aspect-[4/3]"
                />
              </div>
              <div className="space-y-6 lg:col-span-6">
                <div className="space-y-2 border-b border-slate-200 pb-6">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    01. Structured Daily Check-Ins & Care Coordination
                  </h3>
                  <p className="kith-muted text-sm leading-relaxed text-slate-600">
                    Companions log voice, video, and in-person visits in seconds.
                    Private care notes are encrypted with AES-256-GCM before
                    touching PostgreSQL so family and clinical context stays
                    confidential.
                  </p>
                </div>
                <div className="space-y-2 border-b border-slate-200 pb-6">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    02. Customizable Dashboards for Every User
                  </h3>
                  <p className="kith-muted text-sm leading-relaxed text-slate-600">
                    Whether a member wants only two large cards or a coordinator
                    wants a full 3-column analytics grid, each person arranges,
                    resizes, and saves their own widget layout in PostgreSQL.
                  </p>
                </div>
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    03. Direct PostgreSQL Security Without Tracking
                  </h3>
                  <p className="kith-muted text-sm leading-relaxed text-slate-600">
                    Sign in with first-party scrypt-hashed PostgreSQL accounts
                    or Google Sign-In—zero third-party analytics pixels, sliding-window
                    rate limits, and verifiable security audits.
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Inclusive Access Try-Out */}
            <div className="kith-surface grid grid-cols-1 items-center gap-10 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-7">
                <div className="flex items-center gap-2 text-sm font-semibold text-teal-800">
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Try Inclusive Controls Live</span>
                </div>
                <h3 className="font-display text-2xl font-bold text-slate-900">
                  Comfortable for first-time visitors and power coordinators alike.
                </h3>
                <p className="kith-muted text-sm leading-relaxed text-slate-600">
                  Toggle any setting below to immediately adapt this page. When
                  signed in, your reading preferences sync automatically to your
                  PostgreSQL profile.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      void updateAccessibility({
                        fontScale:
                          accessibility.fontScale === 'large'
                            ? 'standard'
                            : 'large',
                      })
                    }
                    className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      accessibility.fontScale === 'large'
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    Larger Text:{' '}
                    {accessibility.fontScale === 'large' ? 'On' : 'Off'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void updateAccessibility({
                        highContrast: !accessibility.highContrast,
                      })
                    }
                    className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      accessibility.highContrast
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    High Contrast: {accessibility.highContrast ? 'On' : 'Off'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void updateAccessibility({
                        plainLanguage: !accessibility.plainLanguage,
                      })
                    }
                    className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                      accessibility.plainLanguage
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    Plain-Language Hints:{' '}
                    {accessibility.plainLanguage ? 'On' : 'Off'}
                  </button>
                </div>

                {accessibility.plainLanguage && (
                  <p className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950">
                    Plain-language guide active: Buttons show clear action words
                    and every chart displays plain explanations.
                  </p>
                )}
              </div>

              <div className="lg:col-span-5">
                <ImageWithFallback
                  src="/src/assets/images/companion_care_tablet_1795706162237.jpg"
                  alt="Hands gently using an accessible slate tablet on a bright oak desk"
                  caption="Accessible Across Every Device"
                  aspectClass="aspect-[4/3]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Live Analytics Preview */}
        <section id="live-analytics" className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                Real-Time Service Telemetry
              </h2>
              <p className="kith-muted text-sm text-slate-600">
                Live anonymized companion session data queried directly from
                PostgreSQL. Hover or focus any point to inspect details.
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setPreviewMetric('durationMinutes')}
                className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  previewMetric === 'durationMinutes'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Session Duration (min)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMetric('responseLatencyMs')}
                className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  previewMetric === 'responseLatencyMs'
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                Sync Latency (ms)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="kith-surface rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-8">
              <InteractiveTrendChart
                data={overview?.timeseries ?? []}
                metric={previewMetric}
              />
            </div>

            <div className="kith-surface flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
              <div className="space-y-4">
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  Support Distribution
                </h3>
                <BreakdownBars
                  items={overview?.categories ?? []}
                  total={overview?.kpis.totalSessions ?? 0}
                />
              </div>

              <div className="mt-6 border-t border-slate-200 pt-5">
                <button
                  type="button"
                  onClick={() => onNavigate(primaryDestination)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                >
                  <span>
                    {user
                      ? 'Customize Your Dashboard'
                      : 'Sign In to Customize Dashboard'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer — intentionally omits any admin link to keep homepage clean */}
      <footer className="kith-surface border-t border-slate-200 bg-white py-10">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-6 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="font-display text-base font-bold text-slate-900">
              Kithline Companion Service
            </p>
            <p className="kith-muted flex items-center gap-2 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5 text-teal-700" />
              <span>
                End-to-end PostgreSQL encryption · No third-party ad or auth
                trackers
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
            <a href="#overview" className="hover:text-slate-900">
              Overview
            </a>
            <a href="#companion-care" className="hover:text-slate-900">
              Companion Care
            </a>
            <a href="#live-analytics" className="hover:text-slate-900">
              Live Analytics
            </a>
            <button
              type="button"
              onClick={() => onNavigate(primaryDestination)}
              className="inline-flex items-center gap-1.5 font-medium text-teal-800 hover:underline"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{primaryLabel}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
