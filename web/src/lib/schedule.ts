// The repeating weekly schedule from My Schedule (GET/PUT/DELETE /api/schedule).
// Hours are kept in the person's own local time.
import { api } from '../api/client';
import { DAYS } from './time';
import type { WeekAvailability } from '../types';

export async function loadSchedule(): Promise<WeekAvailability> {
  const data = await api<{ availability?: WeekAvailability }>('GET', '/schedule');
  const out: WeekAvailability = {};
  for (const [day, hours] of Object.entries(data?.availability ?? {})) {
    out[day] = (hours || []).map((h) => String(h).slice(0, 5));
  }
  return out;
}

export async function saveSchedule(map: WeekAvailability) {
  const availability: WeekAvailability = {};
  for (const day of DAYS) {
    if (map[day]?.length) availability[day] = [...new Set(map[day])].sort();
  }
  if (Object.keys(availability).length === 0) await api('DELETE', '/schedule');
  else await api('PUT', '/schedule', { availability });
}

export function splitEmails(text: string) {
  return text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Only plain hex colors from the server go into inline styles
export function safeColor(value: unknown, fallback: string) {
  return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : fallback;
}
