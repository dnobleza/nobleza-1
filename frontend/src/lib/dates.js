// Date formatting with Intl, which is built into JavaScript (no library).

// Every date is shown as it is in the Philippines, wherever the browser is.
const TIME_ZONE = 'Asia/Manila';

const shortDate = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  month: 'short',
  day: 'numeric',
});
const longDate = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const dateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
// The "en-CA" (Canadian English) style writes a date as 2026-11-13.
const isoDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
// numeric: 'auto' gives "yesterday" instead of "1 day ago".
const relative = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });

const DAY_IN_MS = 24 * 60 * 60 * 1000;

// "Nov 12"
export function formatShortDate(isoText) {
  return shortDate.format(new Date(isoText));
}

// "Nov 12, 2026"
export function formatLongDate(isoText) {
  return longDate.format(new Date(isoText));
}

// "Nov 12, 2026, 3:04 PM"
export function formatDateTime(isoText) {
  return dateTime.format(new Date(isoText));
}

// "today", "2 days ago", "last week", "last month"
export function formatRelative(isoText, now = new Date()) {
  // Compare Manila calendar days, not exact hours. Date.parse turns
  // "2026-11-13" into a number (milliseconds) we can subtract.
  const dayOfThen = Date.parse(isoDay.format(new Date(isoText)));
  const dayOfNow = Date.parse(isoDay.format(new Date(now)));
  const days = Math.round((dayOfNow - dayOfThen) / DAY_IN_MS);

  if (days < 7) return relative.format(-days, 'day');
  if (days < 30) return relative.format(-Math.floor(days / 7), 'week');
  if (days < 365) return relative.format(-Math.floor(days / 30), 'month');
  return relative.format(-Math.floor(days / 365), 'year');
}
