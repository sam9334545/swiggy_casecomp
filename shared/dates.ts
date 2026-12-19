export function getDateKeyInTimezone(date: Date, timeZone = 'Asia/Kolkata'): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date); // YYYY-MM-DD
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Converts a local date + hour/minute in an IANA timezone to a UTC ISO timestamp.
 * Handles Asia/Kolkata (UTC+5:30) and standard offsets accurately using Intl.
 */
export function localDateTimeToIso(
  dateKey: string,
  hour: number,
  minute: number,
  timeZone = 'Asia/Kolkata'
): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  // Start with UTC guess matching the wall clock time
  const utcGuess = Date.UTC(y, m - 1, d, hour, minute, 0, 0);
  const tzOffsetMs = getTimezoneOffsetMs(new Date(utcGuess), timeZone);
  return new Date(utcGuess - tzOffsetMs).toISOString();
}

function getTimezoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = dtf.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  return asUtc - date.getTime();
}

export function formatDateTimeInTz(
  iso: string,
  timeZone = 'Asia/Kolkata',
  opts?: Intl.DateTimeFormatOptions
): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    ...opts,
  }).format(new Date(iso));
}

export function formatDateShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatTimezoneAbbr(timeZone = 'Asia/Kolkata'): string {
  if (timeZone === 'Asia/Kolkata') return 'IST';
  return timeZone;
}
