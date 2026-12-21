import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../plan';
import type { DayLog, Session } from '../db';
import { addDays, mondayOf, weekNumber, weekday } from './date';
import { personalBest, suggest } from './progression';
import { dueInBody, dueMeasurement, isDeload, missedThisWeek, moveOffer, plannedType, weekProgress } from './schedule';
import { losingTooFast, movingAverage } from './stats';
import { coachTips } from './coach';

const s = (w: number, ...reps: number[]) => reps.map((r, i) => ({ w, r, at: i }));

describe('dates', () => {
  it('weeks are Monday-based and start at 1', () => {
    expect(weekday('2026-12-21')).toBe(0); // Monday
    expect(weekday('2026-12-27')).toBe(6); // Sunday
    expect(mondayOf('2026-12-24')).toBe('2026-12-21');
    expect(weekNumber('2026-12-23', '2026-12-21')).toBe(1);
    expect(weekNumber('2026-12-23', '2026-12-28')).toBe(2);
    expect(weekNumber('2026-12-21', addDays('2026-12-21', 7 * 7))).toBe(8);
  });
  it('maps weekdays to the plan', () => {
    expect(plannedType('2026-12-21')).toBe('legA');
    expect(plannedType('2026-12-22')).toBe('upperA');
    expect(plannedType('2026-12-23')).toBe('cardio');
    expect(plannedType('2026-12-24')).toBe('legB');
    expect(plannedType('2026-12-25')).toBe('upperB');
    expect(plannedType('2026-12-26')).toBe('cardioLong');
    expect(plannedType('2026-12-27')).toBe('rest');
    expect(isDeload(8) && isDeload(16) && !isDeload(9)).toBe(true);
  });
});

describe('double progression', () => {
  const hip = EXERCISES.hipThrust;
  it('first time uses the starting load', () => {
    expect(suggest(hip, [], 3)).toEqual({ weight: 12, reps: [10, 10, 10], chip: null, text: null });
  });
  it('adds one step when every set hit the top of the range', () => {
    const r = suggest(hip, [s(20, 12, 12, 12)], 3);
    expect(r.weight).toBe(21);
    expect(r.chip).toBe('up');
    expect(r.reps).toEqual([10, 10, 10]);
  });
  it('uses 0.5 kg steps for small dumbbells', () => {
    expect(suggest(EXERCISES.shoulderPress, [s(4, 12, 12, 12)], 3).weight).toBe(4.5);
  });
  it('jumps from bodyweight to the first load', () => {
    expect(suggest(EXERCISES.splitSquat, [s(0, 10, 10, 10)], 3).weight).toBe(3);
  });
  it('repeats last reps when the top was not reached', () => {
    const r = suggest(hip, [s(20, 12, 11, 10)], 3);
    expect(r).toMatchObject({ weight: 20, reps: [12, 11, 10], chip: null });
  });
  it('suggests staying after missing the bottom twice', () => {
    const r = suggest(hip, [s(22, 10, 9, 8), s(22, 10, 9, 9)], 3);
    expect(r.chip).toBe('stay');
    expect(r.weight).toBe(22);
  });
  it('does not progress during a deload or from a short session', () => {
    expect(suggest(hip, [s(20, 12, 12, 12)], 2, true).chip).toBeNull();
    expect(suggest(hip, [s(20, 12, 12)], 3).chip).toBeNull();
  });
  it('timed holds add 5 seconds', () => {
    expect(suggest(EXERCISES.plank, [s(0, 45, 45, 45)], 3)).toMatchObject({ chip: 'up', reps: [50, 50, 50] });
  });
  it('finds personal bests', () => {
    expect(personalBest(hip, s(22, 10), [s(20, 12, 12, 12)])).toBe('22 kg');
    expect(personalBest(hip, s(20, 13), [s(20, 12, 12, 12)])).toBe('20 kg × 13');
    expect(personalBest(hip, s(20, 12), [s(20, 12)])).toBeNull();
    expect(personalBest(hip, s(20, 12), [])).toBeNull();
  });
});

describe('schedule and rescheduling', () => {
  const session = (date: string, type: Session['type'], finished = true): Session =>
    ({ id: Math.random(), date, type, week: 1, startedAt: 1, finishedAt: finished ? 2 : undefined, sets: {}, order: [], target: {} });
  it('offers a missed strength workout on the next cardio day, never on Sunday', () => {
    const days = new Map<string, DayLog>();
    const sessions = [session('2026-12-22', 'upperA')];
    expect(missedThisWeek('2026-12-23', sessions)).toEqual(['legA']);
    expect(moveOffer('2026-12-23', days, sessions)).toBe('legA');
    expect(moveOffer('2026-12-24', days, sessions)).toBeNull(); // Thursday is a lift day
    expect(moveOffer('2026-12-27', days, sessions)).toBeNull();
  });
  it('a workout done on another day counts as not missed', () => {
    const sessions = [session('2026-12-23', 'legA'), session('2026-12-22', 'upperA')];
    expect(missedThisWeek('2026-12-24', sessions)).toEqual([]);
  });
  it('counts weekly progress', () => {
    const days = new Map<string, DayLog>([['2026-12-23', { date: '2026-12-23', protein: [], waterMl: 0, cardio: { kind: 'Bơi ếch', minutes: 35, at: 1 } }]]);
    const p = weekProgress('2026-12-21', days, [session('2026-12-21', 'legA'), session('2026-12-22', 'upperA', false)]);
    expect(p).toEqual({ done: 2, planned: 6, strength: 1, cardio: 1 });
  });
  it('prompts on time', () => {
    expect(dueMeasurement('2026-12-21', undefined)).toBe(true);
    expect(dueMeasurement('2026-12-21', '2026-12-10')).toBe(false);
    expect(dueMeasurement('2026-12-24', '2026-12-10')).toBe(true);
    const start = '2026-12-21';
    const wk8 = addDays(start, 7 * 7 + 2);
    expect(dueInBody(start, wk8, [])).toBe(true);
    expect(dueInBody(start, wk8, [{ date: wk8 }])).toBe(false);
    expect(dueInBody(start, addDays(start, 3), [])).toBe(false);
  });
});

describe('weight and coach rules', () => {
  const series = (start: string, from: number, perDay: number, n: number): DayLog[] =>
    Array.from({ length: n }, (_, i) => ({ date: addDays(start, i), protein: [], waterMl: 0, weight: from + perDay * i }));
  it('7-day moving average smooths daily swings', () => {
    const ma = movingAverage([60, 61, 60, 61, 60, 61, 60].map((w, i) => ({ date: addDays('2026-12-01', i), protein: [], waterMl: 0, weight: w })));
    expect(ma.at(-1)?.avg).toBeCloseTo(60.43, 1);
  });
  it('flags losing more than 1 kg/week for 2 weeks', () => {
    expect(losingTooFast(series('2026-12-01', 62, -0.2, 21), '2026-12-21')).toBe(true);
    expect(losingTooFast(series('2026-12-01', 62, -0.05, 21), '2026-12-21')).toBe(false);
  });
  it('suggests protein after 3 low days and never shames', () => {
    const days = new Map<string, DayLog>();
    for (let i = 1; i <= 3; i++) {
      const d = addDays('2026-12-24', -i);
      days.set(d, { date: d, protein: [{ label: 'Trứng', g: 40, at: 1 }], waterMl: 0 });
    }
    const tips = coachTips('2026-12-21', '2026-12-24', days, []);
    expect(tips.map((t) => t.id)).toContain('protein');
    const text = tips.map((t) => t.title + t.body).join(' ');
    expect(text).not.toMatch(/béo|mập|lười|thất bại/i);
  });
  it('moves a missed workout to the next free day, not a day already used', () => {
    const sessions = [{ id: 1, date: '2026-12-21', type: 'legA', week: 1, startedAt: 1, finishedAt: 2, sets: {}, order: [], target: {} } as Session];
    const days = new Map<string, DayLog>([['2026-12-23', { date: '2026-12-23', protein: [], waterMl: 0, cardio: { kind: 'Bơi ếch', minutes: 30, at: 1 } }]]);
    const tip = coachTips('2026-12-21', '2026-12-23', days, sessions).find((t) => t.id === 'missed');
    expect(tip?.body).toContain('Thứ bảy');
    expect(tip?.action).toBeUndefined();
    const tip2 = coachTips('2026-12-21', '2026-12-23', new Map(), sessions).find((t) => t.id === 'missed');
    expect(tip2?.action?.type).toBe('upperA');
  });
});
