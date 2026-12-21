import { DAY_PLANS, DELOAD_WEEKS, INBODY_WEEKS, MEASURE_EVERY_DAYS, PHOTO_EVERY_DAYS, PLAN_WEEKS, PLANNED_PER_WEEK, STRENGTH_TYPES, WEEK_SCHEDULE, type DayType } from '../plan';
import type { DayLog, Session } from '../db';
import { addDays, diffDays, mondayOf, weekDates, weekNumber, weekday, type ISODate } from './date';

export const isStrength = (t: DayType) => STRENGTH_TYPES.includes(t);
export const isCardio = (t: DayType) => t === 'cardio' || t === 'cardioLong';
export const isDeload = (week: number) => DELOAD_WEEKS.includes(week);

export function plannedType(date: ISODate): DayType {
  return WEEK_SCHEDULE[weekday(date)];
}

export function typeFor(date: ISODate, day?: DayLog): DayType {
  return day?.override ?? plannedType(date);
}

export function clampWeek(w: number): number {
  return Math.min(Math.max(w, 1), PLAN_WEEKS);
}

export function weekOf(start: ISODate, date: ISODate): number {
  return weekNumber(start, date);
}

export type DayStatus = 'done' | 'partial' | 'todo' | 'missed' | 'rest' | 'moved';

export function dayStatus(date: ISODate, todayISO: ISODate, day: DayLog | undefined, sessions: Session[]): DayStatus {
  const t = typeFor(date, day);
  if (t === 'rest') return 'rest';
  const s = sessions.filter((x) => x.date === date);
  if (isStrength(t)) {
    if (s.some((x) => x.finishedAt)) return 'done';
    if (s.length) return 'partial';
  } else if (day?.cardio) return 'done';
  // A strength day whose workout was done later in the week counts as moved, not missed.
  return date < todayISO ? 'missed' : 'todo';
}

/** Strength workouts planned before `date` this week that were not done on any day of the week. */
export function missedThisWeek(date: ISODate, sessions: Session[]): DayType[] {
  const mon = mondayOf(date);
  const week = weekDates(mon);
  const doneTypes = new Set(sessions.filter((s) => s.finishedAt && s.date >= mon && s.date <= week[6]).map((s) => s.type));
  const out: DayType[] = [];
  for (const d of week) {
    if (d >= date) break;
    const t = plannedType(d);
    if (isStrength(t) && !doneTypes.has(t) && !out.includes(t)) out.push(t);
  }
  return out;
}

/**
 * On a cardio day, offer to do a missed strength workout instead. Sunday stays a full rest day.
 * Returns the workout to offer, or null.
 */
export function moveOffer(date: ISODate, days: Map<ISODate, DayLog>, sessions: Session[]): DayType | null {
  const day = days.get(date);
  if (day?.override || day?.cardio) return null;
  if (!isCardio(plannedType(date))) return null;
  if (sessions.some((s) => s.date === date)) return null;
  return missedThisWeek(date, sessions)[0] ?? null;
}

export interface WeekProgress { done: number; planned: number; strength: number; cardio: number }

export function weekProgress(monday: ISODate, days: Map<ISODate, DayLog>, sessions: Session[]): WeekProgress {
  const dates = weekDates(monday);
  const strengthDone = new Set(sessions.filter((s) => s.finishedAt && s.date >= dates[0] && s.date <= dates[6]).map((s) => s.type)).size;
  let cardio = 0;
  for (const d of dates) {
    const day = days.get(d);
    if (day?.cardio && isCardio(typeFor(d, day))) cardio++;
  }
  const strength = Math.min(strengthDone, 4);
  cardio = Math.min(cardio, 2);
  return { done: strength + cardio, planned: PLANNED_PER_WEEK, strength, cardio };
}

/** A free meal unlocks once 5 of the 6 planned workouts are done: one slip never costs the reward. */
export const FREE_MEAL_AT = 5;

export function dueMeasurement(todayISO: ISODate, last: ISODate | undefined): boolean {
  return !last || diffDays(todayISO, last) >= MEASURE_EVERY_DAYS;
}

export function duePhoto(todayISO: ISODate, last: ISODate | undefined): boolean {
  return !last || diffDays(todayISO, last) >= PHOTO_EVERY_DAYS;
}

export function dueInBody(start: ISODate, todayISO: ISODate, entries: { date: ISODate }[]): boolean {
  const w = weekOf(start, todayISO);
  if (!INBODY_WEEKS.includes(w)) return false;
  const mon = mondayOf(todayISO);
  return !entries.some((e) => e.date >= mon && e.date <= addDays(mon, 6));
}

export function dayPlan(t: DayType) {
  return DAY_PLANS[t];
}
