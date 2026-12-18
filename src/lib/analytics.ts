/**
 * Cookieless, IP-free first-party analytics for Chaso (chaso.site).
 *
 * Tracks aggregate usage events in Firestore /analyticsEvents (append-only,
 * admin-only reads):
 *  - visit: once per browser tab session on public routes
 *  - click_ad: affiliate ("Ad") outbound clicks
 *  - click_source: non-affiliate price source clicks
 *  - review_view: review/guide article opens
 *  - error: throttled runtime/boundary errors
 *
 * Location is estimated strictly from browser timezone/locale (no IP logging,
 * no cookies, no third-party tracking pixels).
 */

import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import {auth, BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType} from './firebase';

export type AnalyticsEventType =
  | 'visit'
  | 'click_ad'
  | 'click_source'
  | 'click_review'
  | 'review_view'
  | 'error';
export type DeviceCategory = 'desktop' | 'mobile' | 'tablet';

export interface AnalyticsEventRecord {
  id: string;
  type: AnalyticsEventType;
  day: string;
  hour: number;
  device: DeviceCategory;
  referrer: string;
  country: string;
  label: string;
  path: string;
  createdAtMs: number;
}

const SESSION_VISIT_KEY = 'chaso_session_visit_v1';
const ERROR_COUNT_KEY = 'chaso_session_err_count_v1';
const MAX_ERRORS_PER_SESSION = 5;

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'Europe/Dublin': 'IE',
  'Europe/Paris': 'FR',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Lisbon': 'PT',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Helsinki': 'FI',
  'Europe/Warsaw': 'PL',
  'Europe/Zurich': 'CH',
  'Europe/Vienna': 'AT',
  'Europe/Prague': 'CZ',
  'Europe/Athens': 'GR',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU',
  'Pacific/Auckland': 'NZ',
  'Asia/Tokyo': 'JP',
  'Asia/Singapore': 'SG',
  'Asia/Hong_Kong': 'HK',
  'Asia/Dubai': 'AE',
  'Asia/Kolkata': 'IN',
  'Africa/Johannesburg': 'ZA',
};

function isLikelyAdminSession(): boolean {
  const email = auth.currentUser?.email?.toLowerCase();
  return Boolean(email && email === BOOTSTRAPPED_ADMIN_EMAIL);
}

function getSafePathname(): string {
  if (typeof window === 'undefined') return '/';
  return (window.location.pathname || '/').slice(0, 120);
}

function detectDevice(): DeviceCategory {
  if (typeof window === 'undefined') return 'desktop';
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(ua)) {
    return 'tablet';
  }
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/.test(ua)) {
    return 'mobile';
  }
  const width = window.innerWidth || 1280;
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

function detectReferrerHost(): string {
  if (typeof document === 'undefined' || !document.referrer) return 'Direct';
  try {
    const parsed = new URL(document.referrer);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const current = window.location.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || host === current) return 'Direct';
    return host.slice(0, 80);
  } catch {
    return 'Direct';
  }
}

function estimateCountry(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_TO_COUNTRY[tz]) {
      return TIMEZONE_TO_COUNTRY[tz];
    }
    const lang = navigator.language || '';
    const match = lang.match(/[-_]([A-Za-z]{2})$/);
    if (match?.[1]) {
      return match[1].toUpperCase();
    }
  } catch {
    // Ignore Intl errors in older browsers
  }
  return 'Unknown';
}

function generateEventId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
}

function getUtcDayAndHour(): {day: string; hour: number} {
  const now = new Date();
  return {
    day: now.toISOString().slice(0, 10),
    hour: now.getUTCHours(),
  };
}

async function writeAnalyticsEvent(
  type: AnalyticsEventType,
  label: string,
  options?: {allowOnAdmin?: boolean},
): Promise<void> {
  if (typeof window === 'undefined') return;
  const path = getSafePathname();
  if (!options?.allowOnAdmin && (path.startsWith('/admin') || isLikelyAdminSession())) {
    return;
  }

  const {day, hour} = getUtcDayAndHour();
  const safeId = generateEventId(type);
  const safeLabel = label.replace(/\s+/g, ' ').trim().slice(0, 160);

  try {
    await setDoc(doc(db, 'analyticsEvents', safeId), {
      type,
      day,
      hour,
      device: detectDevice(),
      referrer: detectReferrerHost(),
      country: estimateCountry(),
      label: safeLabel,
      path,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Analytics must never interrupt or break the visitor experience
  }
}

export function trackSessionVisit(): void {
  if (typeof window === 'undefined') return;
  const path = getSafePathname();
  if (path.startsWith('/admin')) return;
  try {
    if (window.sessionStorage.getItem(SESSION_VISIT_KEY) === '1') {
      return;
    }
    window.sessionStorage.setItem(SESSION_VISIT_KEY, '1');
  } catch {
    // Ignore storage access errors in strict private modes
  }
  void writeAnalyticsEvent('visit', path);
}

export function trackClickThrough(
  kind: 'click_ad' | 'click_source' | 'click_review',
  label: string,
): void {
  void writeAnalyticsEvent(kind, label);
}

export function trackReviewView(slug: string): void {
  void writeAnalyticsEvent('review_view', slug);
}

function canLogErrorThisSession(): boolean {
  try {
    const raw = window.sessionStorage.getItem(ERROR_COUNT_KEY);
    const count = raw ? parseInt(raw, 10) : 0;
    if (count >= MAX_ERRORS_PER_SESSION) return false;
    window.sessionStorage.setItem(ERROR_COUNT_KEY, String(count + 1));
    return true;
  } catch {
    return true;
  }
}

export function reportRuntimeError(rawMessage: string): void {
  if (typeof window === 'undefined') return;
  if (!canLogErrorThisSession()) return;
  const cleaned = (rawMessage || 'Unknown error').replace(/https?:\/\/[^\s]+/g, '[url]').slice(0, 160);
  void writeAnalyticsEvent('error', cleaned, {allowOnAdmin: true});
}

let errorListenersInstalled = false;

export function installGlobalErrorTracking(): () => void {
  if (typeof window === 'undefined' || errorListenersInstalled) {
    return () => {};
  }
  errorListenersInstalled = true;

  const onError = (event: ErrorEvent) => {
    const msg = event.message || (event.error instanceof Error ? event.error.message : 'Script error');
    reportRuntimeError(msg);
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    reportRuntimeError(msg);
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    errorListenersInstalled = false;
  };
}

export async function fetchAnalyticsEvents(maxEvents = 1000): Promise<AnalyticsEventRecord[]> {
  const path = 'analyticsEvents';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(Math.min(maxEvents, 2000)),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
      return {
        id: docSnap.id,
        type: (['visit', 'click_ad', 'click_source', 'click_review', 'review_view', 'error'].includes(d.type)
          ? d.type
          : 'visit') as AnalyticsEventType,
        day: typeof d.day === 'string' ? d.day : new Date(ts).toISOString().slice(0, 10),
        hour: typeof d.hour === 'number' ? d.hour : new Date(ts).getUTCHours(),
        device: (['desktop', 'mobile', 'tablet'].includes(d.device)
          ? d.device
          : 'desktop') as DeviceCategory,
        referrer: typeof d.referrer === 'string' ? d.referrer : 'Direct',
        country: typeof d.country === 'string' ? d.country : 'Unknown',
        label: typeof d.label === 'string' ? d.label : '',
        path: typeof d.path === 'string' ? d.path : '/',
        createdAtMs: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function formatCountryLabel(code: string): string {
  if (!code || code === 'Unknown') return 'Unknown';
  try {
    const names = new Intl.DisplayNames(['en-GB'], {type: 'region'});
    return names.of(code.toUpperCase()) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

const WEEKDAY_NAMES_UTC = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function extractSlugForCsv(path: string): string {
  if (!path || !path.startsWith('/reviews/')) return '';
  const raw = path.slice('/reviews/'.length).replace(/\/+$/, '').split('?')[0];
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function csvCell(raw: string | number | boolean | null | undefined): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  // Guard against spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerCsvDownload(filename: string, lines: string[]): void {
  if (typeof window === 'undefined') return;
  const content = `\uFEFF${lines.join('\r\n')}\r\n`;
  const blob = new Blob([content], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadAnalyticsEventsCsv(
  events: AnalyticsEventRecord[],
  filename = `chaso-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
): void {
  const header = [
    'timestamp_utc',
    'day_utc',
    'hour_utc',
    'weekday_utc',
    'event_type',
    'path',
    'review_slug',
    'label',
    'referrer',
    'device',
    'country_code',
    'country_name',
  ].join(',');

  const rows = events.map((ev) => {
    const dt = new Date(ev.createdAtMs);
    const iso = Number.isNaN(dt.getTime()) ? '' : dt.toISOString();
    const dayDate = new Date(`${ev.day}T00:00:00Z`);
    const weekday = Number.isNaN(dayDate.getTime()) ? '' : WEEKDAY_NAMES_UTC[dayDate.getUTCDay()];
    const slug =
      ev.type === 'review_view' || ev.type === 'click_review'
        ? ev.label || extractSlugForCsv(ev.path)
        : extractSlugForCsv(ev.path);
    return [
      iso,
      ev.day,
      ev.hour,
      weekday,
      ev.type,
      ev.path,
      slug,
      ev.label,
      ev.referrer,
      ev.device,
      ev.country,
      formatCountryLabel(ev.country),
    ]
      .map(csvCell)
      .join(',');
  });

  triggerCsvDownload(filename, [header, ...rows]);
}

export interface ArticleAnalyticsCsvRow {
  slug: string;
  title: string;
  category: string;
  isPinned: boolean;
  viewsCount: number;
  fromTableCount: number;
  outboundCount: number;
  adClicksCount: number;
  sourceClicksCount: number;
  peakDay: string | null;
  peakDayCount: number;
}

export function downloadArticleSummaryCsv(
  rows: ArticleAnalyticsCsvRow[],
  windowDays: number,
  filename = `chaso-article-analytics-${windowDays}d-${new Date().toISOString().slice(0, 10)}.csv`,
): void {
  const header = [
    'slug',
    'title',
    'category',
    'is_pinned',
    'window_days',
    'views',
    'from_comparison_table',
    'outbound_clicks',
    'ad_clicks',
    'source_clicks',
    'ctr_percent',
    'peak_day_utc',
    'peak_day_views',
  ].join(',');

  const csvRows = rows.map((row) => {
    const ctr =
      row.viewsCount > 0 ? Math.round((row.outboundCount / row.viewsCount) * 1000) / 10 : 0;
    return [
      row.slug,
      row.title,
      row.category,
      row.isPinned ? 'true' : 'false',
      windowDays,
      row.viewsCount,
      row.fromTableCount,
      row.outboundCount,
      row.adClicksCount,
      row.sourceClicksCount,
      ctr,
      row.peakDay ?? '',
      row.peakDayCount,
    ]
      .map(csvCell)
      .join(',');
  });

  triggerCsvDownload(filename, [header, ...csvRows]);
}
