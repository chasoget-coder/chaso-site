import {ArrowLeft, Download, ExternalLink, Pin, RefreshCw} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {ReviewArticle} from '../data/reviews';
import {
  AnalyticsEventRecord,
  downloadAnalyticsEventsCsv,
  downloadArticleSummaryCsv,
  fetchAnalyticsEvents,
  formatCountryLabel,
} from '../lib/analytics';

type WindowDays = 7 | 14 | 30;
type AnalyticsView = 'overview' | 'articles';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface AnalyticsPanelProps {
  reviews?: ReviewArticle[];
  selectedArticleSlug?: string | null;
  onSelectArticle?: (slug: string | null) => void;
}

function utcDayString(daysAgo: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function formatShortDay(isoDay: string): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDay;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(d);
}

function formatTimestamp(ms: number): string {
  const d = new Date(ms);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(d);
}

function formatHourRange(hour: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hour)}:00–${pad((hour + 1) % 24)}:00 UTC`;
}

function formatDelta(current: number, previous: number, days: WindowDays): string {
  if (previous === 0) {
    return current > 0 ? `First ${days}d with data` : `No prior ${days}d data`;
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return `Level vs prior ${days}d`;
  return `${pct > 0 ? '+' : ''}${pct}% vs prior ${days}d`;
}

function extractReviewSlugFromPath(path: string): string | null {
  if (!path || !path.startsWith('/reviews/')) return null;
  const raw = path.slice('/reviews/'.length).replace(/\/+$/, '').split('?')[0];
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function tally(rows: AnalyticsEventRecord[], keyFn: (r: AnalyticsEventRecord) => string) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = keyFn(r) || 'Unknown';
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({label, count}))
    .sort((a, b) => b.count - a.count);
}

function RankedBarList({
  title,
  subtitle,
  items,
  total,
  emptyLabel,
  barColor = 'bg-[#3B2A20]',
}: {
  title: string;
  subtitle?: string;
  items: {label: string; count: number; meta?: string}[];
  total: number;
  emptyLabel: string;
  barColor?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
      <h3 className="text-sm font-semibold text-[#3B2A20]">{title}</h3>
      {subtitle && <p className="mt-1 text-xs leading-relaxed text-[#5E564D]">{subtitle}</p>}
      {items.length === 0 ? (
        <p className="mt-4 text-xs text-[#5E564D]">{emptyLabel}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item) => {
            const share = total > 0 ? Math.round((item.count / total) * 100) : 0;
            const widthPct = Math.max(4, Math.round((item.count / max) * 100));
            return (
              <li key={`${item.label}-${item.meta ?? ''}`} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="truncate font-medium text-[#3B2A20]">
                    {item.label}
                    {item.meta ? (
                      <span className="ml-1.5 font-normal text-[#5E564D]">· {item.meta}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-[#5E564D]">
                    {item.count} ({share}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5DFD3]">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{width: `${widthPct}%`}}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AnalyticsPanel({
  reviews = [],
  selectedArticleSlug = null,
  onSelectArticle,
}: AnalyticsPanelProps) {
  const [windowDays, setWindowDays] = useState<WindowDays>(7);
  const [internalView, setInternalView] = useState<AnalyticsView>(
    selectedArticleSlug ? 'articles' : 'overview',
  );
  const [internalSlug, setInternalSlug] = useState<string | null>(selectedArticleSlug);
  const [events, setEvents] = useState<AnalyticsEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isControlled = typeof onSelectArticle === 'function';
  const activeSlug = isControlled ? selectedArticleSlug : internalSlug;
  const view: AnalyticsView = activeSlug ? 'articles' : internalView;

  useEffect(() => {
    if (selectedArticleSlug) {
      setInternalView('articles');
      setInternalSlug(selectedArticleSlug);
    }
  }, [selectedArticleSlug]);

  const setActiveArticle = useCallback(
    (slug: string | null) => {
      if (isControlled) {
        onSelectArticle?.(slug);
      } else {
        setInternalSlug(slug);
      }
      if (slug) {
        setInternalView('articles');
      }
    },
    [isControlled, onSelectArticle],
  );

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAnalyticsEvents(1000);
      setEvents(data);
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('permission')
          ? 'Permission denied reading analytics. Confirm updated firestore.rules are deployed and you are signed in as admin.'
          : 'Could not load analytics from Firestore right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const {currentDayKeys, currentEvents, prevEvents} = useMemo(() => {
    const keys: string[] = [];
    const currentSet = new Set<string>();
    const prevSet = new Set<string>();

    for (let i = windowDays - 1; i >= 0; i -= 1) {
      const key = utcDayString(i);
      keys.push(key);
      currentSet.add(key);
    }
    for (let i = windowDays * 2 - 1; i >= windowDays; i -= 1) {
      prevSet.add(utcDayString(i));
    }

    return {
      currentDayKeys: keys,
      currentEvents: events.filter((e) => currentSet.has(e.day)),
      prevEvents: events.filter((e) => prevSet.has(e.day)),
    };
  }, [events, windowDays]);

  // Review directory merged with any slugs seen in historical events
  const articleSummaries = useMemo(() => {
    const reviewBySlug = new Map<string, ReviewArticle>();
    for (const r of reviews) {
      reviewBySlug.set(r.slug, r);
    }

    const slugSet = new Set<string>(reviewBySlug.keys());
    for (const ev of currentEvents) {
      if (ev.type === 'review_view' && ev.label) slugSet.add(ev.label);
      if (ev.type === 'click_review' && ev.label) slugSet.add(ev.label);
      const fromPath = extractReviewSlugFromPath(ev.path);
      if (fromPath) slugSet.add(fromPath);
    }

    const rows = [...slugSet].map((slug) => {
      const article = reviewBySlug.get(slug);
      const views = currentEvents.filter(
        (e) =>
          e.type === 'review_view' &&
          (e.label === slug || extractReviewSlugFromPath(e.path) === slug),
      );
      const prevViews = prevEvents.filter(
        (e) =>
          e.type === 'review_view' &&
          (e.label === slug || extractReviewSlugFromPath(e.path) === slug),
      );
      const fromTable = currentEvents.filter(
        (e) => e.type === 'click_review' && e.label === slug,
      );
      const outbound = currentEvents.filter(
        (e) =>
          (e.type === 'click_ad' || e.type === 'click_source') &&
          extractReviewSlugFromPath(e.path) === slug,
      );
      const adClicks = outbound.filter((e) => e.type === 'click_ad').length;
      const sourceClicks = outbound.filter((e) => e.type === 'click_source').length;

      // Peak day
      const dayCounts = new Map<string, number>();
      for (const v of views) {
        dayCounts.set(v.day, (dayCounts.get(v.day) ?? 0) + 1);
      }
      let peakDay: string | null = null;
      let peakDayCount = 0;
      for (const [d, c] of dayCounts.entries()) {
        if (c > peakDayCount) {
          peakDay = d;
          peakDayCount = c;
        }
      }

      return {
        slug,
        title: article?.title || slug,
        category: article?.category || 'Archived / unlisted',
        isPinned: Boolean(article?.isPinned),
        isPublished: Boolean(article),
        viewsCount: views.length,
        prevViewsCount: prevViews.length,
        fromTableCount: fromTable.length,
        outboundCount: outbound.length,
        adClicksCount: adClicks,
        sourceClicksCount: sourceClicks,
        peakDay,
        peakDayCount,
      };
    });

    return rows.sort((a, b) => {
      if (b.viewsCount !== a.viewsCount) return b.viewsCount - a.viewsCount;
      if (b.fromTableCount !== a.fromTableCount) return b.fromTableCount - a.fromTableCount;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
  }, [reviews, currentEvents, prevEvents]);

  // Site-wide overview stats
  const stats = useMemo(() => {
    const visits = currentEvents.filter((e) => e.type === 'visit');
    const prevVisits = prevEvents.filter((e) => e.type === 'visit');
    const adClicks = currentEvents.filter((e) => e.type === 'click_ad');
    const sourceClicks = currentEvents.filter((e) => e.type === 'click_source');
    const tableReviewClicks = currentEvents.filter((e) => e.type === 'click_review');
    const reviewViews = currentEvents.filter((e) => e.type === 'review_view');
    const errors = currentEvents.filter((e) => e.type === 'error');
    const prevErrors = prevEvents.filter((e) => e.type === 'error');

    const dailyMap = new Map<string, {visits: number; clicks: number; errors: number}>();
    for (const day of currentDayKeys) {
      dailyMap.set(day, {visits: 0, clicks: 0, errors: 0});
    }
    for (const ev of currentEvents) {
      const bucket = dailyMap.get(ev.day);
      if (!bucket) continue;
      if (ev.type === 'visit') bucket.visits += 1;
      else if (ev.type === 'click_ad' || ev.type === 'click_source') bucket.clicks += 1;
      else if (ev.type === 'error') bucket.errors += 1;
    }

    const dailySeries = currentDayKeys.map((day) => ({
      day,
      ...(dailyMap.get(day) ?? {visits: 0, clicks: 0, errors: 0}),
    }));

    const peakDayBucket = dailySeries.reduce(
      (best, row) => (row.visits > best.visits ? row : best),
      {day: currentDayKeys[0] ?? '', visits: 0, clicks: 0, errors: 0},
    );

    const hourCounts = Array.from({length: 24}, () => 0);
    const weekdayCounts = Array.from({length: 7}, () => 0);
    for (const v of visits) {
      if (v.hour >= 0 && v.hour <= 23) hourCounts[v.hour] += 1;
      const d = new Date(`${v.day}T00:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        weekdayCounts[d.getUTCDay()] += 1;
      }
    }
    let peakHour = 0;
    for (let h = 1; h < 24; h += 1) {
      if (hourCounts[h] > hourCounts[peakHour]) peakHour = h;
    }
    let peakWeekday = 0;
    for (let w = 1; w < 7; w += 1) {
      if (weekdayCounts[w] > weekdayCounts[peakWeekday]) peakWeekday = w;
    }

    const referrers = tally(visits, (r) => r.referrer || 'Direct').slice(0, 6);
    const devices = tally(visits, (r) => {
      if (r.device === 'mobile') return 'Mobile';
      if (r.device === 'tablet') return 'Tablet';
      return 'Desktop';
    });
    const countries = tally(visits, (r) => formatCountryLabel(r.country)).slice(0, 6);

    const clickMap = new Map<string, {label: string; meta: string; count: number}>();
    for (const ev of [...adClicks, ...sourceClicks, ...tableReviewClicks, ...reviewViews]) {
      const meta =
        ev.type === 'click_ad'
          ? 'Ad click'
          : ev.type === 'click_source'
            ? 'Price source'
            : ev.type === 'click_review'
              ? 'Table → review'
              : 'Review read';
      const key = `${ev.type}:${ev.label || ev.path}`;
      const existing = clickMap.get(key);
      if (existing) existing.count += 1;
      else clickMap.set(key, {label: ev.label || ev.path, meta, count: 1});
    }
    const topContent = [...clickMap.values()].sort((a, b) => b.count - a.count).slice(0, 8);

    const totalClicks = adClicks.length + sourceClicks.length;
    const ctrPct = visits.length > 0 ? Math.round((totalClicks / visits.length) * 100) : 0;
    const errorRatePct =
      visits.length > 0 ? ((errors.length / visits.length) * 100).toFixed(1) : '0.0';

    return {
      totalVisits: visits.length,
      prevVisits: prevVisits.length,
      totalClicks,
      adClicksCount: adClicks.length,
      sourceClicksCount: sourceClicks.length,
      tableReviewClicksCount: tableReviewClicks.length,
      reviewViewsCount: reviewViews.length,
      ctrPct,
      errorsCount: errors.length,
      prevErrorsCount: prevErrors.length,
      errorRatePct,
      dailySeries,
      peakDay: peakDayBucket.visits > 0 ? peakDayBucket : null,
      hourCounts,
      peakHour: visits.length > 0 ? peakHour : null,
      weekdayCounts,
      peakWeekday: visits.length > 0 ? peakWeekday : null,
      referrers,
      devices,
      countries,
      topContent,
      recentErrors: errors.slice(0, 8),
      hasAnyData: currentEvents.length > 0,
    };
  }, [currentDayKeys, currentEvents, prevEvents]);

  // Selected single-article drill-down stats
  const selectedArticleDetail = useMemo(() => {
    if (!activeSlug) return null;
    const summary = articleSummaries.find((a) => a.slug === activeSlug) ?? {
      slug: activeSlug,
      title: reviews.find((r) => r.slug === activeSlug)?.title || activeSlug,
      category: reviews.find((r) => r.slug === activeSlug)?.category || 'Post',
      isPinned: Boolean(reviews.find((r) => r.slug === activeSlug)?.isPinned),
      isPublished: reviews.some((r) => r.slug === activeSlug),
      viewsCount: 0,
      prevViewsCount: 0,
      fromTableCount: 0,
      outboundCount: 0,
      adClicksCount: 0,
      sourceClicksCount: 0,
      peakDay: null,
      peakDayCount: 0,
    };

    const views = currentEvents.filter(
      (e) =>
        e.type === 'review_view' &&
        (e.label === activeSlug || extractReviewSlugFromPath(e.path) === activeSlug),
    );
    const outbound = currentEvents.filter(
      (e) =>
        (e.type === 'click_ad' || e.type === 'click_source') &&
        extractReviewSlugFromPath(e.path) === activeSlug,
    );

    const dailyMap = new Map<string, {views: number; clicks: number}>();
    for (const day of currentDayKeys) {
      dailyMap.set(day, {views: 0, clicks: 0});
    }
    for (const v of views) {
      const b = dailyMap.get(v.day);
      if (b) b.views += 1;
    }
    for (const c of outbound) {
      const b = dailyMap.get(c.day);
      if (b) b.clicks += 1;
    }
    const dailySeries = currentDayKeys.map((day) => ({
      day,
      ...(dailyMap.get(day) ?? {views: 0, clicks: 0}),
    }));

    const hourCounts = Array.from({length: 24}, () => 0);
    for (const v of views) {
      if (v.hour >= 0 && v.hour <= 23) hourCounts[v.hour] += 1;
    }
    let peakHour = 0;
    for (let h = 1; h < 24; h += 1) {
      if (hourCounts[h] > hourCounts[peakHour]) peakHour = h;
    }

    const linkMap = new Map<string, {label: string; meta: string; count: number}>();
    for (const ev of outbound) {
      const meta = ev.type === 'click_ad' ? 'Ad click' : 'Source link';
      const key = `${ev.type}:${ev.label || 'Link'}`;
      const existing = linkMap.get(key);
      if (existing) existing.count += 1;
      else linkMap.set(key, {label: ev.label || 'Link', meta, count: 1});
    }
    const topLinks = [...linkMap.values()].sort((a, b) => b.count - a.count).slice(0, 6);

    const ctrPct =
      views.length > 0 ? Math.round((outbound.length / views.length) * 100) : 0;

    return {
      summary,
      dailySeries,
      peakHour: views.length > 0 ? peakHour : null,
      ctrPct,
      referrers: tally(views, (r) => r.referrer || 'Direct').slice(0, 6),
      devices: tally(views, (r) => {
        if (r.device === 'mobile') return 'Mobile';
        if (r.device === 'tablet') return 'Tablet';
        return 'Desktop';
      }),
      countries: tally(views, (r) => formatCountryLabel(r.country)).slice(0, 6),
      topLinks,
    };
  }, [activeSlug, articleSummaries, currentDayKeys, currentEvents, reviews]);

  const maxDailyVal = Math.max(1, ...stats.dailySeries.map((d) => Math.max(d.visits, d.clicks)));
  const maxHourVal = Math.max(1, ...stats.hourCounts);
  const maxWeekdayVal = Math.max(1, ...stats.weekdayCounts);
  const maxErrVal = Math.max(1, ...stats.dailySeries.map((d) => d.errors));

  return (
    <div className="mt-6 space-y-6">
      {/* Header, view switcher & range switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#3B2A20]">Analytics</h2>
          <p className="mt-0.5 text-xs text-[#5E564D]">
            Cookieless, IP-free first-party activity on public routes (excluding /admin).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Analytics view"
            className="inline-flex rounded-lg border border-[#3B2A20]/12 bg-[#E5DFD3] p-0.5"
          >
            <button
              type="button"
              onClick={() => {
                setInternalView('overview');
                setActiveArticle(null);
              }}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                view === 'overview'
                  ? 'bg-[#3B2A20] text-[#EFEAE0]'
                  : 'text-[#5E564D] hover:text-[#3B2A20]'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => {
                setInternalView('articles');
                setActiveArticle(null);
              }}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                view === 'articles'
                  ? 'bg-[#3B2A20] text-[#EFEAE0]'
                  : 'text-[#5E564D] hover:text-[#3B2A20]'
              }`}
            >
              Articles ({articleSummaries.length})
            </button>
          </div>

          <div
            role="group"
            aria-label="Analytics date range"
            className="inline-flex rounded-lg border border-[#3B2A20]/12 bg-[#E5DFD3] p-0.5"
          >
            {([7, 14, 30] as WindowDays[]).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  windowDays === days
                    ? 'bg-[#3B2A20] text-[#EFEAE0]'
                    : 'text-[#5E564D] hover:text-[#3B2A20]'
                }`}
              >
                {days}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => downloadAnalyticsEventsCsv(events)}
            disabled={loading || events.length === 0}
            title="Download all recorded analytics events as CSV (ready for spreadsheets or Gemini)"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#F6F3EC] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void loadEvents()}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#F6F3EC] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[#7A3520]/35 bg-[#F6E8E4] px-4 py-3 text-xs font-medium text-[#7A3520]"
        >
          {error}
        </p>
      )}

      {/* VIEW: SINGLE ARTICLE DRILL-DOWN */}
      {view === 'articles' && selectedArticleDetail && (() => {
        const {summary, dailySeries, peakHour, ctrPct, referrers, devices, countries, topLinks} =
          selectedArticleDetail;
        const maxArtVal = Math.max(1, ...dailySeries.map((d) => Math.max(d.views, d.clicks)));
        return (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 rounded-2xl border border-[#3B2A20]/12 bg-[#F6F3EC] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E564D] hover:text-[#3B2A20]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>All articles</span>
                </button>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-[#3B2A20] sm:text-lg">
                    {summary.title}
                  </h3>
                  {summary.isPinned && (
                    <span className="inline-flex items-center gap-1 rounded border border-[#7A5237]/30 bg-[#E5DFD3] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#7A5237]">
                      <Pin className="h-2.5 w-2.5" strokeWidth={1.5} />
                      Pinned
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#5E564D]">
                  {summary.category} · <span className="font-mono">/reviews/{summary.slug}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Jump to another article"
                  value={summary.slug}
                  onChange={(e) => setActiveArticle(e.target.value || null)}
                  className="min-h-[36px] max-w-[240px] rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-2.5 py-1.5 text-xs text-[#3B2A20]"
                >
                  {articleSummaries.map((a) => (
                    <option key={a.slug} value={a.slug}>
                      {a.title} ({a.viewsCount})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const postEvents = events.filter(
                      (e) =>
                        (e.type === 'review_view' &&
                          (e.label === summary.slug ||
                            extractReviewSlugFromPath(e.path) === summary.slug)) ||
                        (e.type === 'click_review' && e.label === summary.slug) ||
                        extractReviewSlugFromPath(e.path) === summary.slug,
                    );
                    downloadAnalyticsEventsCsv(
                      postEvents,
                      `chaso-article-${summary.slug}-${new Date().toISOString().slice(0, 10)}.csv`,
                    );
                  }}
                  disabled={loading}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Post CSV</span>
                </button>
                {summary.isPublished && (
                  <a
                    href={`/reviews/${encodeURIComponent(summary.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3]"
                  >
                    <span>Open post</span>
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </a>
                )}
              </div>
            </div>

            {/* 4 simple stat cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
                <p className="text-xs font-medium text-[#5E564D]">Article views</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#3B2A20]">
                  {loading ? '—' : summary.viewsCount.toLocaleString('en-GB')}
                </p>
                <p className="mt-1 text-xs text-[#5E564D]">
                  {formatDelta(summary.viewsCount, summary.prevViewsCount, windowDays)}
                </p>
              </div>

              <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
                <p className="text-xs font-medium text-[#5E564D]">From comparison table</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#3B2A20]">
                  {loading ? '—' : summary.fromTableCount.toLocaleString('en-GB')}
                </p>
                <p className="mt-1 text-xs text-[#5E564D]">
                  Clicks on &ldquo;Read review →&rdquo;
                </p>
              </div>

              <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
                <p className="text-xs font-medium text-[#5E564D]">Clicks from article</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#3B2A20]">
                  {loading ? '—' : summary.outboundCount.toLocaleString('en-GB')}
                </p>
                <p className="mt-1 text-xs text-[#5E564D]">
                  {summary.adClicksCount} Ad · {summary.sourceClicksCount} source ({ctrPct}% CTR)
                </p>
              </div>

              <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
                <p className="text-xs font-medium text-[#5E564D]">Busiest period</p>
                <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#3B2A20]">
                  {loading ? '—' : summary.peakDay ? formatShortDay(summary.peakDay) : 'No data'}
                </p>
                <p className="mt-1 text-xs text-[#5E564D]">
                  {peakHour !== null
                    ? `${summary.peakDayCount} view${summary.peakDayCount === 1 ? '' : 's'} · peak ${formatHourRange(peakHour)}`
                    : 'Waiting for first read'}
                </p>
              </div>
            </div>

            {/* Article daily bar chart */}
            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5 sm:p-6">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#3B2A20]">
                    Views &amp; clicks (last {windowDays} days, UTC)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#5E564D]">
                    Dark bars show article reads; ochre bars show outbound Ad &amp; source clicks from this post.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#5E564D]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#3B2A20]" aria-hidden="true" />
                    Views
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#B98A45]" aria-hidden="true" />
                    Clicks
                  </span>
                </div>
              </div>

              <div className="mt-5 flex h-40 items-end gap-1.5 overflow-x-auto pb-2 sm:gap-2">
                {dailySeries.map((row, idx) => {
                  const viewH = row.views > 0 ? Math.max(6, Math.round((row.views / maxArtVal) * 100)) : 2;
                  const clickH = row.clicks > 0 ? Math.max(6, Math.round((row.clicks / maxArtVal) * 100)) : 0;
                  const showLabel =
                    windowDays <= 7 ||
                    (windowDays === 14 && idx % 2 === 0) ||
                    idx % 5 === 0 ||
                    idx === dailySeries.length - 1;
                  return (
                    <div
                      key={row.day}
                      className="flex h-full min-w-[20px] flex-1 flex-col items-center justify-end gap-1.5"
                      title={`${formatShortDay(row.day)}: ${row.views} views, ${row.clicks} clicks`}
                    >
                      <div className="flex h-full w-full items-end justify-center gap-0.5 border-b border-[#3B2A20]/10 pb-0.5">
                        <div
                          className={`w-full max-w-[14px] rounded-t-sm ${
                            row.views > 0 ? 'bg-[#3B2A20]' : 'bg-[#E5DFD3]'
                          }`}
                          style={{height: `${viewH}%`}}
                        />
                        {clickH > 0 && (
                          <div
                            className="w-full max-w-[10px] rounded-t-sm bg-[#B98A45]"
                            style={{height: `${clickH}%`}}
                          />
                        )}
                      </div>
                      <span className="h-4 font-mono text-[10px] tabular-nums text-[#5E564D] whitespace-nowrap">
                        {showLabel ? formatShortDay(row.day).replace(' ', '\u00A0') : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Article breakdowns */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <RankedBarList
                title="Links clicked on this article"
                subtitle="Affiliate (Ad) and source links clicked while reading this post."
                items={topLinks}
                total={summary.outboundCount}
                emptyLabel="No outbound clicks recorded from this article yet."
                barColor="bg-[#7A5237]"
              />
              <RankedBarList
                title="Top referrers"
                subtitle="Where readers opened this article from."
                items={referrers}
                total={summary.viewsCount}
                emptyLabel="No referrer data recorded for this article yet."
              />
              <RankedBarList
                title="Devices"
                subtitle="Device split across reads of this article."
                items={devices}
                total={summary.viewsCount}
                emptyLabel="No device data recorded for this article yet."
              />
              <RankedBarList
                title="Locations"
                subtitle="Country estimated from browser timezone/locale."
                items={countries}
                total={summary.viewsCount}
                emptyLabel="No location data recorded for this article yet."
              />
            </div>
          </div>
        );
      })()}

      {/* VIEW: ALL ARTICLES LIST */}
      {view === 'articles' && !selectedArticleDetail && (
        <div className="overflow-hidden rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC]">
          <div className="flex flex-col gap-3 border-b border-[#3B2A20]/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#3B2A20]">
                Article analytics (last {windowDays} days)
              </h3>
              <p className="mt-0.5 text-xs text-[#5E564D]">
                Select any review or guide to view its daily trend, referrers, devices, and outbound clicks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadArticleSummaryCsv(articleSummaries, windowDays)}
              disabled={loading || articleSummaries.length === 0}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#3B2A20]/18 bg-[#EFEAE0] px-3 py-1.5 text-xs font-medium text-[#3B2A20] hover:bg-[#E5DFD3] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Summary CSV</span>
            </button>
          </div>

          {articleSummaries.length === 0 ? (
            <p className="px-5 py-8 text-center text-xs text-[#5E564D]">
              No reviews or guides found yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="border-b border-[#3B2A20]/10 bg-[#EFEAE0]/70 text-[#5E564D]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Article</th>
                    <th className="px-4 py-3 text-right font-medium">Views</th>
                    <th className="px-4 py-3 text-right font-medium">From table</th>
                    <th className="px-4 py-3 text-right font-medium">Outbound</th>
                    <th className="px-4 py-3 font-medium">Peak day</th>
                    <th className="px-5 py-3 text-right font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#3B2A20]/10">
                  {articleSummaries.map((row) => (
                    <tr
                      key={row.slug}
                      onClick={() => setActiveArticle(row.slug)}
                      className="cursor-pointer transition-colors hover:bg-[#EFEAE0]/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-[#3B2A20]">{row.title}</span>
                          {row.isPinned && (
                            <span className="inline-flex items-center gap-1 rounded border border-[#7A5237]/30 bg-[#E5DFD3] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#7A5237]">
                              <Pin className="h-2.5 w-2.5" strokeWidth={1.5} />
                              Pinned
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[#5E564D]">
                          {row.category} · <span className="font-mono">/reviews/{row.slug}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm font-medium tabular-nums text-[#3B2A20]">
                        {loading ? '—' : row.viewsCount}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5E564D]">
                        {loading ? '—' : row.fromTableCount}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#5E564D]">
                        {loading ? '—' : row.outboundCount}
                        {!loading && row.adClicksCount > 0 ? (
                          <span className="ml-1 text-[#7A5237]">({row.adClicksCount} Ad)</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[#5E564D]">
                        {loading ? '—' : row.peakDay ? formatShortDay(row.peakDay) : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="font-medium text-[#7A5237] hover:text-[#3B2A20]">
                          View →
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW: SITE-WIDE OVERVIEW */}
      {view === 'overview' && (
        <>
          {/* Stat summary row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
              <p className="text-xs font-medium text-[#5E564D]">Total visits</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#3B2A20]">
                {loading ? '—' : stats.totalVisits.toLocaleString('en-GB')}
              </p>
              <p className="mt-1 text-xs text-[#5E564D]">
                {formatDelta(stats.totalVisits, stats.prevVisits, windowDays)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
              <p className="text-xs font-medium text-[#5E564D]">Outbound clicks</p>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#3B2A20]">
                {loading ? '—' : stats.totalClicks.toLocaleString('en-GB')}
              </p>
              <p className="mt-1 text-xs text-[#5E564D]">
                {stats.adClicksCount} Ad · {stats.sourceClicksCount} source ({stats.ctrPct}% CTR) · {stats.tableReviewClicksCount} table → review
              </p>
            </div>

            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
              <p className="text-xs font-medium text-[#5E564D]">Busiest period</p>
              <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-[#3B2A20]">
                {loading ? '—' : stats.peakDay ? formatShortDay(stats.peakDay.day) : 'No data'}
              </p>
              <p className="mt-1 text-xs text-[#5E564D]">
                {stats.peakHour !== null
                  ? `${stats.peakDay?.visits ?? 0} visits · peak ${formatHourRange(stats.peakHour)}`
                  : 'Waiting for first visit'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5">
              <p className="text-xs font-medium text-[#5E564D]">Error rate</p>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  stats.errorsCount > 0 ? 'text-[#7A3520]' : 'text-[#3B2A20]'
                }`}
              >
                {loading ? '—' : `${stats.errorRatePct}%`}
              </p>
              <p className="mt-1 text-xs text-[#5E564D]">
                {stats.errorsCount} error{stats.errorsCount === 1 ? '' : 's'} ({formatDelta(stats.errorsCount, stats.prevErrorsCount, windowDays)})
              </p>
            </div>
          </div>

          {!loading && !stats.hasAnyData && !error && (
            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-6 text-center">
              <p className="text-sm font-medium text-[#3B2A20]">No live analytics recorded yet</p>
              <p className="mt-1 text-xs text-[#5E564D]">
                Once visitors open chaso.site, click affiliate or price-source links, or trigger an error, live charts appear here automatically.
              </p>
            </div>
          )}

          {/* Main daily chart: Visits & click-throughs */}
          <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5 sm:p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#3B2A20]">
                  Visits &amp; click-throughs (last {windowDays} days, UTC)
                </h3>
                <p className="mt-0.5 text-xs text-[#5E564D]">
                  Dark bars show session visits; ochre bars show outbound Ad &amp; price source clicks.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#5E564D]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#3B2A20]" aria-hidden="true" />
                  Visits
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#B98A45]" aria-hidden="true" />
                  Clicks
                </span>
              </div>
            </div>

            <div className="mt-5 flex h-44 items-end gap-1.5 overflow-x-auto pb-2 sm:gap-2">
              {stats.dailySeries.map((row, idx) => {
                const visitH = row.visits > 0 ? Math.max(6, Math.round((row.visits / maxDailyVal) * 100)) : 2;
                const clickH = row.clicks > 0 ? Math.max(6, Math.round((row.clicks / maxDailyVal) * 100)) : 0;
                const showLabel =
                  windowDays <= 7 ||
                  (windowDays === 14 && idx % 2 === 0) ||
                  idx % 5 === 0 ||
                  idx === stats.dailySeries.length - 1;
                return (
                  <div
                    key={row.day}
                    className="flex h-full min-w-[20px] flex-1 flex-col items-center justify-end gap-1.5"
                    title={`${formatShortDay(row.day)}: ${row.visits} visits, ${row.clicks} clicks, ${row.errors} errors`}
                  >
                    <div className="flex h-full w-full items-end justify-center gap-0.5 border-b border-[#3B2A20]/10 pb-0.5">
                      <div
                        className={`w-full max-w-[14px] rounded-t-sm ${
                          row.visits > 0 ? 'bg-[#3B2A20]' : 'bg-[#E5DFD3]'
                        }`}
                        style={{height: `${visitH}%`}}
                      />
                      {clickH > 0 && (
                        <div
                          className="w-full max-w-[10px] rounded-t-sm bg-[#B98A45]"
                          style={{height: `${clickH}%`}}
                        />
                      )}
                    </div>
                    <span className="h-4 font-mono text-[10px] tabular-nums text-[#5E564D] whitespace-nowrap">
                      {showLabel ? formatShortDay(row.day).replace(' ', '\u00A0') : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Article Performance strip */}
          {articleSummaries.length > 0 && (
            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#3B2A20]">Blog &amp; guide performance</h3>
                  <p className="mt-0.5 text-xs text-[#5E564D]">
                    Click any post to open its individual analytics breakdown.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInternalView('articles');
                    setActiveArticle(null);
                  }}
                  className="text-xs font-medium text-[#7A5237] underline underline-offset-4 hover:text-[#3B2A20]"
                >
                  View all {articleSummaries.length} →
                </button>
              </div>
              <div className="mt-4 divide-y divide-[#3B2A20]/10 overflow-hidden rounded-xl border border-[#3B2A20]/10 bg-[#EFEAE0]">
                {articleSummaries.slice(0, 5).map((row) => (
                  <button
                    key={row.slug}
                    type="button"
                    onClick={() => setActiveArticle(row.slug)}
                    className="flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-[#E5DFD3]/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#3B2A20]">{row.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#5E564D]">
                        /reviews/{row.slug}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-4 font-mono text-xs tabular-nums text-[#5E564D]">
                      <span>{row.viewsCount} view{row.viewsCount === 1 ? '' : 's'}</span>
                      <span>{row.fromTableCount} from table</span>
                      <span>{row.outboundCount} click{row.outboundCount === 1 ? '' : 's'}</span>
                      <span className="font-sans font-medium text-[#7A5237]">→</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Peak hour & busiest weekday */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5 lg:col-span-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#3B2A20]">Visits by hour (UTC)</h3>
                {stats.peakHour !== null && (
                  <span className="font-mono text-xs text-[#7A5237]">
                    Peak: {formatHourRange(stats.peakHour)}
                  </span>
                )}
              </div>
              <div className="mt-4 flex h-24 items-end gap-1 border-b border-[#3B2A20]/10 pb-0.5">
                {stats.hourCounts.map((count, h) => {
                  const heightPct = count > 0 ? Math.max(8, Math.round((count / maxHourVal) * 100)) : 3;
                  const isPeak = stats.peakHour === h && count > 0;
                  return (
                    <div
                      key={h}
                      className="flex h-full flex-1 flex-col items-center justify-end"
                      title={`${String(h).padStart(2, '0')}:00 UTC — ${count} visits`}
                    >
                      <div
                        className={`w-full rounded-t-sm ${
                          isPeak ? 'bg-[#7A5237]' : count > 0 ? 'bg-[#3B2A20]/75' : 'bg-[#E5DFD3]'
                        }`}
                        style={{height: `${heightPct}%`}}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#5E564D]">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>23:00</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5 lg:col-span-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#3B2A20]">Busiest day</h3>
                {stats.peakWeekday !== null && (
                  <span className="font-mono text-xs text-[#7A5237]">
                    {WEEKDAYS[stats.peakWeekday]}
                  </span>
                )}
              </div>
              <ul className="mt-4 space-y-2">
                {WEEKDAYS.map((day, idx) => {
                  const count = stats.weekdayCounts[idx] ?? 0;
                  const widthPct = count > 0 ? Math.max(6, Math.round((count / maxWeekdayVal) * 100)) : 0;
                  return (
                    <li key={day} className="flex items-center gap-2.5 text-xs">
                      <span className="w-8 font-mono text-[#5E564D]">{day}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E5DFD3]">
                        {widthPct > 0 && (
                          <div
                            className={`h-full rounded-full ${
                              stats.peakWeekday === idx ? 'bg-[#7A5237]' : 'bg-[#3B2A20]'
                            }`}
                            style={{width: `${widthPct}%`}}
                          />
                        )}
                      </div>
                      <span className="w-7 text-right font-mono tabular-nums text-[#5E564D]">
                        {count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Breakdowns grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <RankedBarList
              title="Top referrers"
              subtitle="Where visitors arrived from (hostname only, no query strings)."
              items={stats.referrers}
              total={stats.totalVisits}
              emptyLabel="No referral visits recorded in this window."
            />
            <RankedBarList
              title="Device breakdown"
              subtitle="Split across desktop, mobile, and tablet visits."
              items={stats.devices}
              total={stats.totalVisits}
              emptyLabel="No device data recorded in this window."
            />
            <RankedBarList
              title="Location insights"
              subtitle="Country estimated from browser timezone/locale — no IP tracking or cookies."
              items={stats.countries}
              total={stats.totalVisits}
              emptyLabel="No region data recorded in this window."
            />
            <RankedBarList
              title="Top clicked pouches & reviews"
              subtitle={`Outbound clicks, table → review clicks (${stats.tableReviewClicksCount}), and review reads (${stats.reviewViewsCount}).`}
              items={stats.topContent}
              total={stats.totalClicks + stats.tableReviewClicksCount + stats.reviewViewsCount}
              emptyLabel="No outbound clicks or review reads yet."
              barColor="bg-[#7A5237]"
            />
          </div>

          {/* Error timeline & recent log */}
          <div className="rounded-2xl border border-[#3B2A20]/10 bg-[#F6F3EC] p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#3B2A20]">App health &amp; error timeline</h3>
                <p className="mt-0.5 text-xs text-[#5E564D]">
                  Runtime JS, promise rejection, and React boundary errors (capped at 5 per visitor session).
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#5E564D]">
                {stats.errorsCount} total in {windowDays}d
              </span>
            </div>

            <div className="mt-4 flex h-12 items-end gap-1 border-b border-[#3B2A20]/10 pb-0.5">
              {stats.dailySeries.map((row) => {
                const h = row.errors > 0 ? Math.max(20, Math.round((row.errors / maxErrVal) * 100)) : 4;
                return (
                  <div
                    key={row.day}
                    className="flex h-full flex-1 flex-col items-center justify-end"
                    title={`${formatShortDay(row.day)}: ${row.errors} errors`}
                  >
                    <div
                      className={`w-full rounded-t-sm ${row.errors > 0 ? 'bg-[#7A3520]' : 'bg-[#E5DFD3]'}`}
                      style={{height: `${h}%`}}
                    />
                  </div>
                );
              })}
            </div>

            {stats.recentErrors.length === 0 ? (
              <p className="mt-4 text-xs text-[#5E564D]">No runtime errors recorded in this period.</p>
            ) : (
              <div className="mt-4 divide-y divide-[#3B2A20]/10 overflow-hidden rounded-xl border border-[#3B2A20]/10 bg-[#EFEAE0]">
                {stats.recentErrors.map((err) => (
                  <div key={err.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs text-[#7A3520]">{err.label || 'Unknown error'}</p>
                      <p className="mt-0.5 text-xs text-[#5E564D]">
                        {err.path} · {err.device}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[#5E564D]">
                      {formatTimestamp(err.createdAtMs)} UTC
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
