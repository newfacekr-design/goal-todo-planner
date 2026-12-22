import type { Day } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 0 = 월요일 … 6 = 일요일 */
export function dayOf(d: Date): Day {
  return ((d.getDay() + 6) % 7) as Day;
}

/** 로컬 시간 기준, 날짜가 속한 주의 월요일 */
export function weekStartOf(d: Date): string {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dayOf(d));
  return toISODate(monday);
}

export function addWeeks(weekStart: string, n: number): string {
  const d = parseISODate(weekStart);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n * 7));
}

export function dateOfDay(weekStart: string, day: Day): string {
  const d = parseISODate(weekStart);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + day));
}

export function formatWeekRange(weekStart: string): string {
  const start = parseISODate(weekStart);
  const end = parseISODate(dateOfDay(weekStart, 6));
  const f = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  return `${start.getFullYear()}. ${f(start)} – ${f(end)}`;
}
