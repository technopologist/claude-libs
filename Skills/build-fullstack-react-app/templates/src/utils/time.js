// Calendar-date helpers shared by the server and the React app. Dates are
// 'YYYY-MM-DD' strings in the venue's time zone (DOMAIN.timezone); instants
// are ISO strings from the API. Uses only Intl, so it runs in Node too.
import { DOMAIN } from '../config/domain.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(s + 'T12:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Today's calendar date where the venue is.
export function todayIn(timeZone = DOMAIN.timezone) {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Noon UTC keeps the arithmetic clear of DST edges.
export function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekdayOf = (date) => new Date(date + 'T12:00:00Z').getUTCDay();

const tz = { timeZone: DOMAIN.timezone };
const fmtTime = new Intl.DateTimeFormat(undefined, { ...tz, hour: 'numeric', minute: '2-digit' });
const fmtDateTime = new Intl.DateTimeFormat(undefined, { ...tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtLongDate = new Intl.DateTimeFormat(undefined, { ...tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
// Calendar dates are formatted in UTC because they are parsed at UTC noon.
const fmtDay = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

export const formatTime = (iso) => fmtTime.format(new Date(iso));
export const formatDateTime = (iso) => fmtDateTime.format(new Date(iso));
export const formatLongDate = (iso) => fmtLongDate.format(new Date(iso));
export const formatDay = (date) => fmtDay.format(new Date(date + 'T12:00:00Z'));
export const formatRange = (startIso, endIso) => `${formatDateTime(startIso)} – ${formatTime(endIso)}`;

export function formatDuration(minutes) {
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes === 1440 ? '' : 's'}`;
  if (minutes % 60 === 0) return `${minutes / 60} hr`;
  return minutes > 60 ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min` : `${minutes} min`;
}
