import { ACCESSORY_FROM_WEEK, DAY_PLANS, EXERCISES, type DayType } from '../plan';
import { db, type Session, type Settings } from '../db';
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

export async function startSession(date: ISODate, type: DayType, week: number, settings: Settings, light: boolean): Promise<number> {
  const order = exerciseOrder(type, week, settings);
  const target = Object.fromEntries(order.map((id) => [id, setsFor(id, week, light)]));
  return (await db.sessions.add({ date, type, week, startedAt: Date.now(), sets: {}, order, target, light })) as number;
}

/** Swap an exercise for its alternative (or back) in this session and remember the choice. */
export async function swapExercise(s: Session, fromId: string, settings: Settings): Promise<string> {
  const original = Object.keys(EXERCISES).find((k) => EXERCISES[k].swap === fromId);
  const toId = original ?? EXERCISES[fromId].swap;
  if (!toId) return fromId;
  const base = original ?? fromId;
  const swaps = { ...settings.swaps };
  if (original) delete swaps[base];
  else swaps[base] = toId;
  await db.settings.update('app', { swaps });
  const order = s.order.map((id) => (id === fromId ? toId : id));
  const target = { ...s.target, [toId]: setsFor(toId, s.week, !!s.light) };
  delete target[fromId];
  const sets = { ...s.sets };
  delete sets[fromId];
  await db.sessions.update(s.id as number, { order, target, sets });
  return toId;
}

export async function finishSession(id: number): Promise<Session> {
  const all = await db.sessions.toArray();
  const s = all.find((x) => x.id === id) as Session;
  const pbs: string[] = [];
  for (const ex of s.order) {
    const sets = s.sets[ex] ?? [];
    const pb = personalBest(EXERCISES[ex], sets, historyFor(ex, all.filter((x) => x.finishedAt), undefined, id));
    if (pb) pbs.push(`${EXERCISES[ex].name}: ${pb}`);
  }
  const done = { ...s, finishedAt: Date.now(), pbs };
  await db.sessions.put(done);
  return done;
}
