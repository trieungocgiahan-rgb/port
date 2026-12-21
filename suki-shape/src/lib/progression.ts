import type { Exercise } from '../plan';
import type { SetLog } from '../db';

export interface Suggestion {
  weight: number;
  reps: number[];
  chip: 'up' | 'stay' | null;
  text: string | null;
}

const maxW = (sets: SetLog[]) => sets.reduce((m, s) => Math.max(m, s.w), 0);
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Double progression. `history` is this exercise's past sessions, most recent first, each a list of sets.
 * - All planned sets at the top of the range last time → add one weight step ("Lên tạ nhé").
 * - Bottom of the range missed in each of the last two sessions → keep the weight ("Giữ mức này").
 * - Otherwise repeat last time's weight and reps.
 */
export function suggest(ex: Exercise, history: SetLog[][], sets: number, deload = false): Suggestion {
  const last = history.find((h) => h.length > 0);
  const fill = (vals: number[], fallback: number) =>
    Array.from({ length: sets }, (_, i) => vals[i] ?? vals[vals.length - 1] ?? fallback);

  if (!last) {
    return { weight: ex.start, reps: fill([], ex.repMin), chip: null, text: null };
  }

  const w = maxW(last);
  const lastReps = last.map((s) => s.r);
  const fullSession = last.length >= ex.sets;
  const topHit = ex.repMax != null && fullSession && last.every((s) => s.r >= (ex.repMax as number));

  if (topHit && !deload) {
    if (ex.unit === 'kg') {
      const next = w === 0 && ex.firstLoad ? ex.firstLoad : round(w + ex.step);
      if (ex.optionalLoad && w === 0 && !ex.firstLoad) {
        return { weight: 0, reps: fill([], ex.repMax as number), chip: 'up', text: 'Thêm lần nhé' };
      }
      return { weight: next, reps: fill([], ex.repMin), chip: 'up', text: 'Lên tạ nhé' };
    }
    if (ex.unit === 'sec') {
      return { weight: 0, reps: fill([], (ex.repMax as number) + 5), chip: 'up', text: 'Thêm 5 giây nhé' };
    }
    return { weight: 0, reps: fill([], (ex.repMax as number) + 2), chip: 'up', text: 'Thêm 2 lần nhé' };
  }

  const prev = history.filter((h) => h.length > 0)[1];
  const missedBottom = (h: SetLog[]) => h.some((s) => s.r < ex.repMin);
  if (prev && missedBottom(last) && missedBottom(prev) && maxW(prev) === w && w > 0) {
    return { weight: w, reps: fill(lastReps, ex.repMin), chip: 'stay', text: 'Giữ mức này thêm buổi nữa' };
  }

  return { weight: w, reps: fill(lastReps, ex.repMin), chip: null, text: null };
}

/** Personal best: heavier than ever, or more reps than ever at the heaviest weight. First session is never a PB. */
export function personalBest(ex: Exercise, sets: SetLog[], history: SetLog[][]): string | null {
  const past = history.flat();
  if (!past.length || !sets.length) return null;
  const unit = ex.unit === 'sec' ? ' giây' : ' lần';
  if (ex.unit === 'kg') {
    const pw = maxW(past);
    const w = maxW(sets);
    if (w > pw && w > 0) return `${fmt(w)} kg`;
    if (w === pw) {
      const pr = Math.max(...past.filter((s) => s.w === pw).map((s) => s.r));
      const r = Math.max(...sets.filter((s) => s.w === w).map((s) => s.r));
      if (r > pr) return `${fmt(w)} kg × ${r}`;
    }
    return null;
  }
  const pr = Math.max(...past.map((s) => s.r));
  const r = Math.max(...sets.map((s) => s.r));
  return r > pr ? `${r}${unit}` : null;
}

export function fmt(n: number): string {
  return n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
}
