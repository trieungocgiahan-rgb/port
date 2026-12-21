import { EXERCISES, MAIN_LIFTS } from '../plan';
import type { DayLog, Session, SetLog } from '../db';
import { addDays, weekDates, type ISODate } from './date';
import { weekProgress, type WeekProgress } from './schedule';

export const proteinOf = (d?: DayLog) => (d?.protein ?? []).reduce((s, p) => s + p.g, 0);

/** Average of the weights logged in the 7 days ending on each date (only dates with a weigh-in get a point). */
export function movingAverage(days: DayLog[]): { date: ISODate; weight: number; avg: number }[] {
  const logged = days.filter((d) => typeof d.weight === 'number').sort((a, b) => a.date.localeCompare(b.date));
  return logged.map((d) => {
    const from = addDays(d.date, -6);
    const win = logged.filter((x) => x.date >= from && x.date <= d.date);
    const avg = win.reduce((s, x) => s + (x.weight as number), 0) / win.length;
    return { date: d.date, weight: d.weight as number, avg: Math.round(avg * 100) / 100 };
  });
}

/** 7-day average weight ending on `date`, or null without data in that window. */
export function avgWeightAt(days: DayLog[], date: ISODate): number | null {
  const from = addDays(date, -6);
  const win = days.filter((d) => typeof d.weight === 'number' && d.date >= from && d.date <= date);
  if (win.length < 3) return null;
  return win.reduce((s, x) => s + (x.weight as number), 0) / win.length;
}

/** True when the 7-day average fell more than 1 kg in each of the last two weeks. */
export function losingTooFast(days: DayLog[], todayISO: ISODate): boolean {
  const a0 = avgWeightAt(days, todayISO);
  const a1 = avgWeightAt(days, addDays(todayISO, -7));
  const a2 = avgWeightAt(days, addDays(todayISO, -14));
  if (a0 == null || a1 == null || a2 == null) return false;
  return a1 - a0 > 1 && a2 - a1 > 1;
}

/** Sets of one exercise per finished session, most recent first. */
export function historyFor(exId: string, sessions: Session[], beforeDate?: ISODate, excludeId?: number): SetLog[][] {
  return sessions
    .filter((s) => s.id !== excludeId && (!beforeDate || s.date <= beforeDate) && (s.sets[exId]?.length ?? 0) > 0)
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((s) => s.sets[exId]);
}

export function bestSet(sets: SetLog[]): SetLog | null {
  return sets.reduce<SetLog | null>((b, s) => (!b || s.w > b.w || (s.w === b.w && s.r > b.r) ? s : b), null);
}

export function strengthSeries(exId: string, sessions: Session[]): { date: ISODate; w: number; r: number }[] {
  return sessions
    .filter((s) => (s.sets[exId]?.length ?? 0) > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => {
      const b = bestSet(s.sets[exId]) as SetLog;
      return { date: s.date, w: b.w, r: b.r };
    });
}

export interface WeekSummary {
  progress: WeekProgress;
  avgProtein: number | null;
  avgSleep: number | null;
  avgSteps: number | null;
  noSugarDays: number;
  bestLift: { name: string; from: number; to: number } | null;
}

function avg(nums: number[]): number | null {
  return nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null;
}

export function weekSummary(monday: ISODate, days: Map<ISODate, DayLog>, sessions: Session[]): WeekSummary {
  const dates = weekDates(monday);
  const logs = dates.map((d) => days.get(d)).filter((d): d is DayLog => !!d);
  let bestLift: WeekSummary['bestLift'] = null;
  for (const id of MAIN_LIFTS) {
    const before = sessions.filter((s) => s.date < monday).flatMap((s) => s.sets[id] ?? []);
    const during = sessions.filter((s) => s.date >= monday && s.date <= dates[6]).flatMap((s) => s.sets[id] ?? []);
    if (!before.length || !during.length) continue;
    const from = Math.max(...before.map((s) => s.w));
    const to = Math.max(...during.map((s) => s.w));
    if (to > from && (!bestLift || to - from > bestLift.to - bestLift.from)) bestLift = { name: EXERCISES[id].name, from, to };
  }
  return {
    progress: weekProgress(monday, days, sessions),
    avgProtein: avg(logs.filter((d) => d.protein.length).map(proteinOf)),
    avgSleep: avg(logs.filter((d) => d.sleepH != null).map((d) => d.sleepH as number)),
    avgSteps: avg(logs.filter((d) => d.steps != null).map((d) => d.steps as number)),
    noSugarDays: logs.filter((d) => d.noSugar).length,
    bestLift,
  };
}
