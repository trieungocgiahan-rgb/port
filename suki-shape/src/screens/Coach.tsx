import { useEffect, useRef, useState } from 'react';
import { useStore, type AppData } from '../store';
import type { ISODate } from '../lib/date';
import { coachTips } from '../lib/coach';
import { buildPrompt, getSample, type Sample } from '../lib/coachAI';
import { Icon, useToast } from '../components/ui';
import { NutritionSheet } from '../components/sheets';

const SUGGESTED = ['Hôm nay ăn gì cho đủ đạm?', 'Tuần này tập vậy ổn không?', 'Squat bị đau gối thì sao?'];

interface QA { q: string; a: string; error?: string }

export default function Coach({ data, todayISO, goToday }: { data: AppData; todayISO: ISODate; goToday: () => void }) {
  const { actions } = useStore();
  const toast = useToast();
  const tips = coachTips(data.settings.startDate, todayISO, data.days, data.sessions);
  const [nutrition, setNutrition] = useState(false);

  // undefined: still asking the viewer; null: no built-in Claude here (the tips stay).
  const [sample, setSample] = useState<Sample | null | undefined>(undefined);
  const [blocked, setBlocked] = useState('');
  const [log, setLog] = useState<QA[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    getSample().then((s) => { if (alive) setSample(s); });
    return () => { alive = false; abort.current?.abort(); };
  }, []);
  useEffect(() => { if (log.length) end.current?.scrollIntoView({ block: 'nearest' }); }, [log]);

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || !sample || busy) return;
    setInput('');
    setBusy(true);
    setLog((l) => [...l, { q, a: '' }]);
    const set = (p: Partial<QA>) => setLog((l) => l.map((x, i) => (i === l.length - 1 ? { ...x, ...p } : x)));
    abort.current = new AbortController();
    try {
      const res = await sample([{ role: 'user', content: buildPrompt(data, todayISO, q) }], {
        cache: false, signal: abort.current.signal, onText: ({ text: t }) => set({ a: t }),
      });
      set({ a: res.text });
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'not_granted') {
        setBlocked('Claude chưa được phép trả lời ở đây. Gợi ý ở trên vẫn dùng được.');
        setSample(null);
        set({ error: 'Chưa được phép hỏi Claude.' });
      } else if (code === 'rate_limited') {
        set({ error: 'Đang hỏi quá nhiều. Thử lại sau vài phút.' });
      } else if ((e as Error)?.name !== 'AbortError') {
        set({ error: 'Chưa trả lời được. Thử lại sau.' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6">
      <header className="grid">
        <p className="meta">Theo dữ liệu 14 ngày gần nhất</p>
        <h1>Coach</h1>
      </header>

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        <section className="section" aria-label="Gợi ý">
          <h2 className="section-h">Gợi ý hôm nay</h2>
          <div className="list">
            {tips.map((t) => (
              <div key={t.id} className={`grid gap-1 py-3 a-${t.area}`}>
                <div className="flex items-center gap-2"><span className="dot" aria-hidden="true" /><h3>{t.title}</h3></div>
                <p className="meta">{t.body}</p>
                {t.action && (
                  <button type="button" className="btn btn-text justify-self-start !px-0" onClick={() => {
                    actions.patchDay(todayISO, (d) => { d.override = t.action?.type; });
                    toast({ text: 'Đã đổi bài hôm nay' });
                    goToday();
                  }}>{t.action.label}</button>
                )}
              </div>
            ))}
            <button type="button" className="row" onClick={() => setNutrition(true)}>
              <span className="grid flex-1"><span>Ăn bao nhiêu là đủ?</span><span className="meta">~1.800–1.900 kcal, thực đơn mẫu</span></span>
              <span className="muted"><Icon name="chevron" size={18} /></span>
            </button>
          </div>
        </section>

        {sample ? (
          <section className="section" aria-label="Hỏi coach">
            <h2 className="section-h">Hỏi coach</h2>
            <div className="card grid gap-3">
              {log.length === 0 && <p className="meta">Coach đọc kế hoạch, mục tiêu và 14 ngày gần nhất của m. Mỗi câu hỏi là một lần hỏi riêng.</p>}
              <div className="grid gap-3" aria-live="polite">
                {log.map((x, i) => (
                  <div key={i} className="grid gap-1.5">
                    <p className="justify-self-end max-w-[88%] rounded-2xl bg-[var(--tint)] px-3 py-2">{x.q}</p>
                    {x.error ? <p className="notice">{x.error}</p>
                      : <p className="whitespace-pre-wrap max-w-[92%]">{x.a || <span className="meta">Đang trả lời…</span>}</p>}
                  </div>
                ))}
                <div ref={end} />
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Câu hỏi gợi ý">
                {SUGGESTED.map((s) => <button key={s} type="button" className="chip" disabled={busy} onClick={() => ask(s)}>{s}</button>)}
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
                <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Hỏi coach…" aria-label="Câu hỏi cho coach" enterKeyHint="send" />
                <button type="submit" className="btn btn-primary btn-icon flex-none" aria-label="Gửi" disabled={!input.trim() || busy}><Icon name="send" size={20} /></button>
              </form>
            </div>
          </section>
        ) : blocked ? <p className="meta">{blocked}</p> : null}
      </div>
      <NutritionSheet open={nutrition} onClose={() => setNutrition(false)} />
    </div>
  );
}
