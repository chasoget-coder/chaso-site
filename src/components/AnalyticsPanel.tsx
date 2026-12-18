import {RefreshCw} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AnalyticsEventRecord,
  fetchAnalyticsEvents,
  formatCountryLabel,
} from '../lib/analytics';

type WindowDays = 7 | 14 | 30;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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

export function AnalyticsPanel() {
  const [windowDays, setWindowDays] = useState<WindowDays>(7);
  const [events, setEvents] = useState<AnalyticsEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const stats = useMemo(() => {
    const currentDayKeys: string[] = [];
    const currentDaySet = new Set<string>();
    const prevDaySet = new Set<string>();

    for (let i = windowDays - 1; i >= 0; i -= 1) {
      const key = utcDayString(i);
      currentDayKeys.push(key);
      currentDaySet.add(key);
    }
    for (let i = windowDays * 2 - 1; i >= windowDays; i -= 1) {
      prevDaySet.add(utcDayString(i));
    }

    const currentEvents = events.filter((e) => currentDaySet.has(e.day));
    const prevEvents = events.filter((e) => prevDaySet.has(e.day));

    const visits = currentEvents.filter((e) => e.type === 'visit');
    const prevVisits = prevEvents.filter((e) => e.type === 'visit');
    const adClicks = currentEvents.filter((e) => e.type === 'click_ad');
    const sourceClicks = currentEvents.filter((e) => e.type === 'click_source');
    const reviewViews = currentEvents.filter((e) => e.type === 'review_view');
    const errors = currentEvents.filter((e) => e.type === 'error');
    const prevErrors = prevEvents.filter((e) => e.type === 'error');

    // Daily series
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

    // Hour & weekday distribution (visits only)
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

    // Breakdown counters
    const tally = (rows: AnalyticsEventRecord[], keyFn: (r: AnalyticsEventRecord) => string) => {
      const map = new Map<string, number>();
      for (const r of rows) {
        const key = keyFn(r) || 'Unknown';
        map.set(key, (map.get(key) ?? 0) + 1);
      }
      return [...map.entries()]
        .map(([label, count]) => ({label, count}))
        .sort((a, b) => b.count - a.count);
    };

    const referrers = tally(visits, (r) => r.referrer || 'Direct').slice(0, 6);
    const devices = tally(visits, (r) => {
      if (r.device === 'mobile') return 'Mobile';
      if (r.device === 'tablet') return 'Tablet';
      return 'Desktop';
    });
    const countries = tally(visits, (r) => formatCountryLabel(r.country)).slice(0, 6);

    const clickMap = new Map<string, {label: string; meta: string; count: number}>();
    for (const ev of [...adClicks, ...sourceClicks, ...reviewViews]) {
      const meta =
        ev.type === 'click_ad'
          ? 'Ad click'
          : ev.type === 'click_source'
            ? 'Price source'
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
  }, [events, windowDays]);

  const maxDailyVal = Math.max(1, ...stats.dailySeries.map((d) => Math.max(d.visits, d.clicks)));
  const maxHourVal = Math.max(1, ...stats.hourCounts);
  const maxWeekdayVal = Math.max(1, ...stats.weekdayCounts);
  const maxErrVal = Math.max(1, ...stats.dailySeries.map((d) => d.errors));

  return (
    <div className="mt-6 space-y-6">
      {/* Header & range switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#3B2A20]">Site analytics</h2>
          <p className="mt-0.5 text-xs text-[#5E564D]">
            Cookieless, IP-free first-party activity captured on public Chaso routes (excluding /admin visits).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          <p className="text-xs font-medium text-[#5E564D]">Click-throughs</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#3B2A20]">
            {loading ? '—' : stats.totalClicks.toLocaleString('en-GB')}
          </p>
          <p className="mt-1 text-xs text-[#5E564D]">
            {stats.adClicksCount} Ad · {stats.sourceClicksCount} source ({stats.ctrPct}% CTR)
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
          {stats.dailySeries.map((row) => {
            const visitH = row.visits > 0 ? Math.max(6, Math.round((row.visits / maxDailyVal) * 100)) : 2;
            const clickH = row.clicks > 0 ? Math.max(6, Math.round((row.clicks / maxDailyVal) * 100)) : 0;
            const showLabel =
              windowDays <= 7 ||
              (windowDays === 14 && stats.dailySeries.indexOf(row) % 2 === 0) ||
              stats.dailySeries.indexOf(row) % 5 === 0 ||
              stats.dailySeries.indexOf(row) === stats.dailySeries.length - 1;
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
          subtitle={`Outbound clicks and review reads (${stats.reviewViewsCount} review views).`}
          items={stats.topContent}
          total={stats.totalClicks + stats.reviewViewsCount}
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
    </div>
  );
}
