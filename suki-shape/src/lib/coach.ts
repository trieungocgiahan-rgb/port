import { TARGETS, type DayType } from '../plan';
import type { DayLog, Session } from '../db';
import { addDays, WEEKDAY_LONG, weekday, type ISODate } from './date';
import { dayPlan, isDeload, isStrength, missedThisWeek, typeFor, weekOf } from './schedule';
import { losingTooFast, proteinOf } from './stats';

export interface Tip {
  id: string;
  area: 'legs' | 'upper' | 'cardio' | 'rest' | 'protein';
  title: string;
  body: string;
  action?: { label: string; kind: 'move'; type: DayType };
}

/** Next day this week (from today) whose plan is cardio, where a missed workout can go. */
function nextFreeDay(todayISO: ISODate, days: Map<ISODate, DayLog>, sessions: Session[]): ISODate | null {
  for (let i = 0; i < 7; i++) {
    const d = addDays(todayISO, i);
    if (weekday(d) === 6) return null; // Sunday stays rest
    const log = days.get(d);
    if (log?.cardio || log?.override || sessions.some((s) => s.date === d)) continue;
    const t = typeFor(d);
    if (t === 'cardio' || t === 'cardioLong') return d;
  }
  return null;
}

export function coachTips(start: ISODate, todayISO: ISODate, days: Map<ISODate, DayLog>, sessions: Session[]): Tip[] {
  const tips: Tip[] = [];
  const week = weekOf(start, todayISO);
  const todayLog = days.get(todayISO);
  const tType = typeFor(todayISO, todayLog);

  if (isDeload(week)) {
    tips.push({
      id: 'deload', area: 'rest', title: `Tuần ${week} là tuần nhẹ`,
      body: 'Mỗi bài 2 hiệp, giữ mức tạ cũ. Cơ thể hồi phục để tuần sau khoẻ hơn.',
    });
  }

  if (todayLog?.sleepH != null && todayLog.sleepH < TARGETS.sleepMinH && isStrength(tType)) {
    tips.push({
      id: 'sleep', area: 'rest', title: 'Đêm qua ngủ hơi ít',
      body: 'Nên tập nhẹ: bật "Tập nhẹ" để mỗi bài bớt 1 hiệp, giữ tạ cũ. Tối nay lên giường trước ' + TARGETS.bedtime + '.',
    });
  }

  const last3 = [1, 2, 3].map((i) => days.get(addDays(todayISO, -i)));
  const loggedDays = last3.filter((d) => d && d.protein.length).length;
  if (loggedDays >= 2 && last3.every((d) => proteinOf(d) < TARGETS.proteinMin)) {
    tips.push({
      id: 'protein', area: 'protein', title: 'Đạm thiếu 3 ngày liền',
      body: 'Cách dễ: thêm 1 hộp sữa chua Hy Lạp và 2 quả trứng là được thêm khoảng 22 g. Hoặc 1 muỗng whey sau tập.',
    });
  }

  const missed = missedThisWeek(todayISO, sessions);
  if (missed.length) {
    const t = missed[0];
    const free = nextFreeDay(todayISO, days, sessions);
    const todayFree = free === todayISO;
    tips.push({
      id: 'missed', area: dayPlan(t).area,
      title: `${dayPlan(t).name} tuần này chưa tập`,
      body: free
        ? `Có thể dời sang ${free === todayISO ? 'hôm nay' : WEEKDAY_LONG[weekday(free)].toLowerCase()}.`
        : 'Tuần này không còn ngày trống. Tuần sau tập theo lịch như bình thường.',
      action: todayFree ? { label: `Tập ${dayPlan(t).name} hôm nay`, kind: 'move', type: t } : undefined,
    });
  }

  if (losingTooFast([...days.values()], todayISO)) {
    tips.push({
      id: 'fast-loss', area: 'protein', title: 'Cân đang giảm hơi nhanh',
      body: 'Trung bình giảm hơn 1 kg mỗi tuần, 2 tuần liền. Ăn thêm một chút (1 bát cơm hoặc 1 bữa phụ) để giữ cơ.',
    });
  }

  if (!tips.length) {
    tips.push({
      id: 'ok', area: 'cardio', title: 'Mọi thứ đang ổn',
      body: 'Giữ lịch như hiện tại. Theo dõi số đo, ảnh và mức tạ, không chỉ số cân.',
    });
  }
  return tips;
}
