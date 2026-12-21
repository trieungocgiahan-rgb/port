// Local calendar dates as 'YYYY-MM-DD' strings. All math is done on local noon to dodge DST edges.

export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function today(now: Date = new Date()): ISODate {
  return toISO(now);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(a).getTime() - fromISO(b).getTime()) / 86400000);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(s: ISODate): number {
  return (fromISO(s).getDay() + 6) % 7;
}

export function mondayOf(s: ISODate): ISODate {
  return addDays(s, -weekday(s));
}

/** Week 1 is the Monday-to-Sunday week that holds the start date. */
export function weekNumber(start: ISODate, s: ISODate): number {
  return Math.floor(diffDays(mondayOf(s), mondayOf(start)) / 7) + 1;
}

export function weekDates(monday: ISODate): ISODate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export const WEEKDAY_LONG = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
export const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function dayMonth(s: ISODate): string {
  const d = fromISO(s);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

export function fmtNum(n: number, digits = 1): string {
  return n.toLocaleString('vi-VN', { maximumFractionDigits: digits });
}
