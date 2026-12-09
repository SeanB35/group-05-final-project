// Dates and times. The API stores UTC; everything on screen is in the
// viewer's own time zone.
import type { CSSProperties } from 'react';
import type { Slot } from '../types';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAYS_SUN_FIRST = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const HOUR_MS = 60 * 60 * 1000;

const two = (n: number) => String(n).padStart(2, '0');
export const padHour = (n: number) => two(n) + ':00';

// Hours shown in the grids, one hour each, in the viewer's local time.
// FIRST_HOUR is when the first cell starts and LAST_HOUR is when the last cell ends,
// so 0 and 24 give the whole day, midnight to midnight.
export const FIRST_HOUR = 0;
export const LAST_HOUR = 24;
export const HOURS = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => padHour(FIRST_HOUR + i));

// Tells the .week grid in theme.css how many hour columns to draw
export const WEEK_GRID_STYLE = { '--hour-count': HOURS.length } as CSSProperties;

// The grids open scrolled sideways to this hour, so people see the morning first
// instead of midnight. They can still scroll back to the early hours.
export const SCROLL_START_HOUR = 8;
const DAY_COLUMN_PX = 105; // width of the day name column in theme.css

// Use as the ref on a .week-wrap: scrolls the hours so SCROLL_START_HOUR is the first one showing
export function scrollToStartHour(wrap: HTMLDivElement | null) {
  if (!wrap) return;
  const hourWidth = (wrap.scrollWidth - DAY_COLUMN_PX) / HOURS.length;
  wrap.scrollLeft = hourWidth * Math.max(0, SCROLL_START_HOUR - FIRST_HOUR);
}

// '13:00' -> '01:00 PM'
export function hourLabel(hour24: string) {
  const n = parseInt(hour24, 10);
  const h12 = n % 12 === 0 ? 12 : n % 12;
  return two(h12) + ':00 ' + (n >= 12 ? 'PM' : 'AM');
}

export function formatLocal(iso: string | null | undefined) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatClockLocal(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

// "Mon, Dec 7, 3:00 PM to 4:00 PM" (full end date if it is another day)
export function formatRange(startIso: string | null, endIso: string | null) {
  if (!startIso) return '';
  if (!endIso) return formatLocal(startIso);
  const sameDay = new Date(startIso).toDateString() === new Date(endIso).toDateString();
  return formatLocal(startIso) + ' to ' + (sameDay ? formatClockLocal(endIso) : formatLocal(endIso));
}

// Short name of the viewer's zone, like "EST"
export function zoneName() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date());
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? 'your time zone';
}

// ---------- local day grid for picking event times ----------
export function localDateString(d: Date) {
  return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
}

export function localDate(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// Today and the next few days, in local time
export function nextDates(count: number) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) =>
    localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)),
  );
}

export function dateLabel(dateStr: string) {
  return localDate(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function cellToMs(dateStr: string, hour: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, parseInt(hour, 10)).getTime();
}

// milliseconds -> local cell key "YYYY-MM-DD|HH:00", or null if not on the hour
export function msToCell(ms: number) {
  const d = new Date(ms);
  if (d.getMinutes() !== 0 || d.getSeconds() !== 0) return null;
  return localDateString(d) + '|' + padHour(d.getHours());
}

// API slot (UTC date + times; 24:00 = next midnight) -> [startMs, endMs]
export function slotToMs(s: Slot): [number, number] {
  return [
    Date.parse(s.date + 'T' + s.startTime.slice(0, 5) + ':00Z'),
    Date.parse(s.date + 'T' + s.endTime.slice(0, 5) + ':00Z'),
  ];
}

// [startMs, endMs] -> API slots. A slot must stay inside one UTC date, so
// split at midnight UTC; 24:00 means the end of that date.
export function msToSlots(start: number, end: number): Slot[] {
  const slots: Slot[] = [];
  let cur = start;
  while (cur < end) {
    const s = new Date(cur);
    const nextMidnight = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate() + 1);
    const stop = Math.min(end, nextMidnight);
    slots.push({
      date: s.toISOString().slice(0, 10),
      startTime: s.toISOString().slice(11, 16),
      endTime: stop === nextMidnight ? '24:00' : new Date(stop).toISOString().slice(11, 16),
    });
    cur = stop;
  }
  return slots;
}

// Saved UTC slots -> local cell keys. Slots that don't line up with the grid
// (another day, or a half-hour time zone) come back as `other`, unchanged.
export function slotsToCells(slots: Slot[], dates: string[]) {
  const gridKeys = new Set(dates.flatMap((d) => HOURS.map((h) => d + '|' + h)));
  const picked = new Set<string>();
  const other: Slot[] = [];
  for (const s of slots) {
    const [start, end] = slotToMs(s);
    const keys: string[] = [];
    let fits = (end - start) % HOUR_MS === 0;
    for (let t = start; fits && t < end; t += HOUR_MS) {
      const key = msToCell(t);
      if (!key || !gridKeys.has(key)) fits = false;
      else keys.push(key);
    }
    if (fits) keys.forEach((k) => picked.add(k));
    else other.push(s);
  }
  return { picked, other };
}

// Local cell keys -> UTC slots, joining back-to-back hours into one stretch
export function cellsToSlots(picked: Set<string>): Slot[] {
  const times = [...picked]
    .map((key) => {
      const [date, hour] = key.split('|');
      return cellToMs(date, hour);
    })
    .sort((a, b) => a - b);

  const slots: Slot[] = [];
  let i = 0;
  while (i < times.length) {
    let j = i;
    while (j + 1 < times.length && times[j + 1] === times[j] + HOUR_MS) j++;
    slots.push(...msToSlots(times[i], times[j] + HOUR_MS));
    i = j + 1;
  }
  return slots;
}
