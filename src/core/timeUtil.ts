/**
 * Clock helpers. The app clock is America/New_York wall time.
 * Before the 1883 railway time standardisation Washington kept local mean time
 * (longitude / 15 h), which is what we use for those dates so the sun sits where
 * the period clocks said it did (see docs/ACCURACY_NOTES.md).
 */
import type { SeasonName } from './types';

const NY_TZ = 'America/New_York';
const LON_WH = -77.0365;
/** Local mean time offset of the White House site, minutes east of UTC (negative = west). */
const LMT_OFFSET_MIN = (LON_WH / 15) * 60;
/** Standard time was adopted 18 Nov 1883 (12:00 local). Before that we use LMT. */
const STANDARD_TIME_MS = Date.UTC(1883, 10, 18, 17, 0, 0);

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: NY_TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric'
});

function partsToMs(parts: Intl.DateTimeFormatPart[]): number {
  const g = (t: string): number => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
}

/** UTC offset (minutes, local − UTC) of America/New_York at a UTC instant. */
export function nyOffsetMinutes(utcMs: number): number {
  if (utcMs < STANDARD_TIME_MS) return LMT_OFFSET_MIN;
  const localAsUtc = partsToMs(fmt.formatToParts(new Date(utcMs)));
  return Math.round((localAsUtc - utcMs) / 60000);
}

/** Convert a New York wall-clock date/time to a UTC epoch (ms). */
export function nyLocalToUtcMs(year: number, month: number, day: number, minutes: number): number {
  const naive = Date.UTC(year, month - 1, day, 0, 0, 0) + minutes * 60000;
  let off = nyOffsetMinutes(naive);
  let utc = naive - off * 60000;
  const off2 = nyOffsetMinutes(utc);
  if (off2 !== off) {
    off = off2;
    utc = naive - off * 60000;
  }
  return utc;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function dayOfYear(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
}

export function clampDay(year: number, month: number, day: number): number {
  return Math.min(Math.max(1, day), daysInMonth(year, month));
}

/** Astronomical season for the northern hemisphere. */
export function seasonOf(month: number, day: number): SeasonName {
  const md = month * 100 + day;
  if (md >= 320 && md < 621) return 'spring';
  if (md >= 621 && md < 922) return 'summer';
  if (md >= 922 && md < 1221) return 'autumn';
  return 'winter';
}

export function formatClock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseClock(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

export function formatClock12(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  const ap = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ap}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}
