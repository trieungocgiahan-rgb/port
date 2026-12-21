import Anthropic from '@anthropic-ai/sdk';
import { BASELINE, DAY_PLANS, EXERCISES, TARGETS, WEEK_SCHEDULE } from '../plan';
import type { DayLog, InBodyEntry, Measurement, Session, Settings } from '../db';
import { addDays, type ISODate } from './date';
import { typeFor, weekOf } from './schedule';
import { avgWeightAt, bestSet, proteinOf } from './stats';

export const COACH_MODEL = 'claude-opus-5-5';

const SYSTEM = `Bạn là coach tập luyện của một bạn nữ trẻ, đang theo kế hoạch 6 tháng trong app Suki Shape.
Trả lời bằng tiếng Việt thân thiện, xưng "mình", gọi "bạn". Ngắn gọn, thực tế: tối đa khoảng 120 chữ, ưu tiên gạch đầu dòng, tối đa 1 emoji.
Dựa vào dữ liệu JSON được gửi kèm (14 ngày gần nhất, kế hoạch, mục tiêu). Nếu thiếu dữ liệu thì nói thẳng là chưa có.

Luôn tuân thủ:
- Không bao giờ khuyên ăn dưới ${TARGETS.kcalFloor} kcal mỗi ngày. Mức gợi ý là ${TARGETS.kcalText}.
- Không bao giờ khuyên bỏ bữa hay nhịn ăn.
- Không chê bai cơ thể, không so sánh ngoại hình, không dùng từ gây tội lỗi.
- Nhấn mạnh sức mạnh, số đo vòng, ảnh tiến độ và InBody hơn là con số trên cân.
- Nếu trung bình cân giảm hơn 1 kg/tuần trong 2 tuần liền: bảo bạn ấy ăn thêm.
- Nếu bạn ấy nhắc đến đau (không phải mỏi cơ bình thường): dừng bài đó và đi khám, đừng tập xuyên cơn đau.
- Đạm mục tiêu ${TARGETS.proteinMin}–${TARGETS.proteinMax} g/ngày, ngủ ${TARGETS.sleepH} tiếng, đi ngủ trước ${TARGETS.bedtime}, ${TARGETS.steps} bước/ngày.
- Không chẩn đoán bệnh, không kê thuốc hay thực phẩm chức năng.`;

export function buildContext(
  settings: Settings, todayISO: ISODate, days: Map<ISODate, DayLog>, sessions: Session[],
  measurements: Measurement[], inbody: InBodyEntry[],
): string {
  const from = addDays(todayISO, -13);
  const recent = [] as unknown[];
  for (let i = 0; i < 14; i++) {
    const d = addDays(from, i);
    const log = days.get(d);
    const s = sessions.filter((x) => x.date === d);
    recent.push({
      d, plan: DAY_PLANS[typeFor(d, log)].name,
      lift: s.length ? s.map((x) => ({
        done: !!x.finishedAt,
        sets: Object.fromEntries(Object.entries(x.sets).map(([k, v]) => [EXERCISES[k]?.name ?? k, v.map((z) => `${z.w}x${z.r}`).join(' ')])),
      })) : undefined,
      cardio: log?.cardio ? `${log.cardio.kind} ${log.cardio.minutes}'` : undefined,
      protein_g: log?.protein.length ? proteinOf(log) : undefined,
      water_ml: log?.waterMl || undefined,
      steps: log?.steps, sleep_h: log?.sleepH, weight: log?.weight, no_sugar: log?.noSugar || undefined,
    });
  }
  const best = Object.fromEntries(
    ['squat', 'splitSquat', 'rdl', 'hipThrust', 'latPulldown', 'seatedRow', 'shoulderPress'].flatMap((id) => {
      const all = sessions.flatMap((s) => s.sets[id] ?? []);
      const b = bestSet(all);
      return b ? [[EXERCISES[id].name, `${b.w}kg x${b.r}`]] : [];
    }),
  );
  const avg = avgWeightAt([...days.values()], todayISO);
  return JSON.stringify({
    today: todayISO,
    week: `${weekOf(settings.startDate, todayISO)}/26`,
    schedule: WEEK_SCHEDULE.map((t) => DAY_PLANS[t].name),
    goals: settings.goals,
    targets: { protein_g: `${TARGETS.proteinMin}-${TARGETS.proteinMax}`, kcal: TARGETS.kcalText, sleep_h: TARGETS.sleepH, steps: TARGETS.steps },
    baseline_inbody: BASELINE,
    inbody: inbody.slice(-3),
    measurements: measurements.slice(-3),
    weight_avg_7d: avg ? Math.round(avg * 10) / 10 : null,
    best_lifts: best,
    last_14_days: recent,
  });
}

export interface ChatTurn { role: 'user' | 'assistant'; text: string }

/** Streams a coach reply. Server-side fallback is on, so a declined request is retried on another model. */
export async function streamCoach(
  apiKey: string, context: string, turns: ChatTurn[], onText: (snapshot: string) => void, signal?: AbortSignal,
): Promise<string> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const history = turns.slice(-12);
  const messages = history.map((t, i) => ({
    role: t.role,
    content: i === history.length - 1 && t.role === 'user'
      ? `<du_lieu>${context}</du_lieu>\n\n${t.text}`
      : t.text,
  }));
  const stream = client.beta.messages.stream(
    {
      model: COACH_MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages,
    },
    { signal },
  );
  stream.on('text', (_d, snap) => onText(snap));
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') {
    return 'Câu này mình chưa trả lời được. Bạn hỏi cách khác, hoặc hỏi về tập luyện, ăn uống, giấc ngủ nha.';
  }
  return msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
}
