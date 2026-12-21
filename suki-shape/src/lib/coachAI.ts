import { BASELINE, DAY_PLANS, EXERCISES, MAIN_LIFTS, TARGETS, WEEK_SCHEDULE } from '../plan';
import type { AppData } from '../store';
import { addDays, type ISODate } from './date';
import { typeFor, weekOf } from './schedule';
import { avgWeightAt, bestSet, proteinOf } from './stats';

/** Built-in Claude of the artifact viewer. Resolves null outside the viewer or when not granted. */
export type Sample = ((input: { role: 'user' | 'assistant'; content: string }[], opts?: {
  cache?: boolean; signal?: AbortSignal; onText?: (p: { text: string; delta: string }) => void;
}) => Promise<{ text: string; truncated?: boolean }>);

export async function getSample(): Promise<Sample | null> {
  try {
    const use = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
    return typeof use === 'function' ? ((await use('sample')) as Sample | null) : null;
  } catch {
    return null;
  }
}

const RULES = `Bạn là coach tập luyện. Xưng "t", gọi người dùng là "m". Trả lời tiếng Việt, ngắn, thực tế: tối đa khoảng 100 chữ, gạch đầu dòng khi liệt kê, không đùa, không cổ vũ sáo rỗng, không emoji.
Luôn tuân thủ:
- Không bao giờ gợi ý ăn dưới ${TARGETS.kcalFloor} kcal/ngày (mức hợp lý ${TARGETS.kcalText}). Không bao giờ gợi ý bỏ bữa hay nhịn ăn.
- Không nhận xét chê bai cơ thể. Ưu tiên sức mạnh, số đo, ảnh và InBody hơn số cân.
- Nếu trung bình cân giảm hơn 1 kg/tuần trong 2 tuần: bảo m ăn thêm.
- Nếu m nói bị đau (không phải mỏi cơ): bảo m dừng bài đó và đi khám.
- Không chẩn đoán bệnh, không gợi ý thuốc.
- Thiếu dữ liệu thì nói là chưa có, không đoán.`;

export function buildPrompt(data: AppData, todayISO: ISODate, question: string): string {
  const { settings, days, sessions, measurements, inbody } = data;
  const recent = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(todayISO, -i);
    const log = days.get(d);
    const lifts = sessions.filter((s) => s.date === d);
    recent.push({
      d, plan: DAY_PLANS[typeFor(d, log)].name,
      lift: lifts.length ? lifts.map((s) => ({
        done: !!s.finishedAt,
        sets: Object.fromEntries(Object.entries(s.sets).map(([k, v]) => [EXERCISES[k]?.name ?? k, v.map((z) => `${z.w}x${z.r}`).join(' ')])),
      })) : undefined,
      cardio: log?.cardio ? `${log.cardio.kind} ${log.cardio.minutes}p` : undefined,
      protein_g: log?.protein.length ? proteinOf(log) : undefined,
      water_ml: log?.waterMl || undefined, steps: log?.steps, sleep_h: log?.sleepH, weight: log?.weight,
      no_sugar: log?.noSugar || undefined,
    });
  }
  const best = Object.fromEntries(MAIN_LIFTS.flatMap((id) => {
    const b = bestSet(sessions.flatMap((s) => s.sets[id] ?? []));
    return b ? [[EXERCISES[id].name, `${b.w}kg x${b.r}`]] : [];
  }));
  const avg = avgWeightAt([...days.values()], todayISO);
  const ctx = {
    today: todayISO, week: `${weekOf(settings.startDate, todayISO)}/26`,
    schedule: WEEK_SCHEDULE.map((t) => DAY_PLANS[t].name),
    goals: settings.goals,
    targets: { protein_g: `${TARGETS.proteinMin}-${TARGETS.proteinMax}`, kcal: TARGETS.kcalText, sleep_h: TARGETS.sleepH, steps: TARGETS.steps },
    baseline_inbody: BASELINE, inbody: inbody.slice(-3), measurements: measurements.slice(-3),
    weight_avg_7d: avg ? Math.round(avg * 10) / 10 : null, best_lifts: best, last_14_days: recent,
  };
  return `${RULES}\n\nDữ liệu của m (JSON):\n${JSON.stringify(ctx)}\n\nCâu hỏi của m: ${question}`;
}
