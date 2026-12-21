import { ACCESSORY_FROM_WEEK, DAY_PLANS, EXERCISES, type DayType } from '../plan';
import type { Session, Settings } from '../db';
import type { ISODate } from './date';
import { isDeload } from './schedule';
import { historyFor } from './stats';
import { personalBest } from './progression';

export function setsFor(exId: string, week: number, light: boolean): number {
  const n = EXERCISES[exId].sets;
  if (isDeload(week)) return 2;
  return light ? Math.max(2, n - 1) : n;
}

/** The exercise list for a workout, with the user's preferred swaps and optional accessory applied. */
export function exerciseOrder(type: DayType, week: number, settings: Settings): string[] {
  const p = DAY_PLANS[type];
  const list = p.exercises.map((id) => settings.swaps[id] ?? id);
  if (p.accessory && week >= ACCESSORY_FROM_WEEK && settings.accessories) list.push(settings.swaps[p.accessory] ?? p.accessory);
  return list;
}

/** A new session. Its id is its start time, so it stays the same on every synced device. */
export function newSession(date: ISODate, type: DayType, week: number, settings: Settings, light: boolean, now = Date.now()): Session {
  const order = exerciseOrder(type, week, settings);
  const target = Object.fromEntries(order.map((id) => [id, setsFor(id, week, light)]));
  return { id: now, date, type, week, startedAt: now, sets: {}, order, target, light };
}

/** The exercise to switch to for "Ngại máy?", and back. */
export function swapTarget(exId: string): { to: string; base: string; back: boolean } | null {
  const original = Object.keys(EXERCISES).find((k) => EXERCISES[k].swap === exId);
  if (original) return { to: original, base: original, back: true };
  const to = EXERCISES[exId].swap;
  return to ? { to, base: exId, back: false } : null;
}

export function applySwap(s: Session, fromId: string, toId: string): void {
  s.order = s.order.map((id) => (id === fromId ? toId : id));
  s.target[toId] = setsFor(toId, s.week, !!s.light);
  delete s.target[fromId];
  delete s.sets[fromId];
}

/** Personal bests of a session against every earlier finished one. */
export function sessionPBs(s: Session, all: Session[]): string[] {
  const past = all.filter((x) => x.finishedAt && x.id !== s.id);
  const pbs: string[] = [];
  for (const ex of s.order) {
    const pb = personalBest(EXERCISES[ex], s.sets[ex] ?? [], historyFor(ex, past));
    if (pb) pbs.push(`${EXERCISES[ex].name}: ${pb}`);
  }
  return pbs;
}
