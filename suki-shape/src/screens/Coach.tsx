import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, updateDay } from '../db';
import type { AppData } from '../data';
import type { ISODate } from '../lib/date';
import { coachTips } from '../lib/coach';
import { Icon, useToast } from '../components/ui';
import { NutritionSheet } from '../components/sheets';

const STARTERS = ['Hôm nay ăn gì cho đủ đạm?', 'Squat bị đau gối thì sao?', 'Tuần này mình làm ổn không?'];

export default function Coach({ data, todayISO, go, openSettings }: { data: AppData; todayISO: ISODate; go: (r: string) => void; openSettings: () => void }) {
  const toast = useToast();
  const tips = coachTips(data.settings.startDate, todayISO, data.days, data.sessions);
  const [nutrition, setNutrition] = useState(false);
  const key = useLiveQuery(() => db.secrets.get('anthropic').then((s) => s?.value ?? ''), []);
  const msgs = useLiveQuery(() => db.chat.toArray(), []) ?? [];
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, streaming]);
  useEffect(() => () => abort.current?.abort(), []);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || !key || streaming != null) return;
    setInput('');
    setError(null);
    await db.chat.add({ role: 'user', text: q, at: Date.now() });
    const turns = [...msgs.map((m) => ({ role: m.role, text: m.text })), { role: 'user' as const, text: q }];
    setStreaming('');
    abort.current = new AbortController();
    try {
      const { buildContext, streamCoach } = await import('../lib/claude');
      const ctx = buildContext(data.settings, todayISO, data.days, data.sessions, data.measurements, data.inbody);
      const reply = await streamCoach(key, ctx, turns, setStreaming, abort.current.signal);
      await db.chat.add({ role: 'assistant', text: reply, at: Date.now() });
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(/401|authentication|api.key/i.test(m) ? 'API key không đúng hoặc đã hết hạn. Kiểm tra lại trong Cài đặt nha.'
        : /fetch|network|Failed/i.test(m) ? 'Không kết nối được. Chat cần mạng; mọi thứ khác vẫn chạy offline.'
          : 'Coach đang bận, thử lại sau chút nha.');
    } finally {
      setStreaming(null);
    }
  };

  return (
    <div className="grid gap-5">
      <header className="grid">
        <p className="meta">Gợi ý theo dữ liệu của bạn</p>
        <h1 className="t-heading">Coach</h1>
      </header>

      <div className="grid gap-5 md:grid-cols-2 md:items-start">
        <div className="grid gap-3">
          {tips.map((t) => (
            <section key={t.id} className={`card a-${t.area} grid gap-2`}>
              <div className="flex items-center gap-3">
                <span className="w-3 h-8 rounded-full flex-none" style={{ background: 'var(--area-pop)' }} aria-hidden="true" />
                <h2 className="label !text-lg">{t.title}</h2>
              </div>
              <p>{t.body}</p>
              {t.action && (
                <button type="button" className="btn justify-self-start" onClick={async () => {
                  await updateDay(todayISO, (d) => { d.override = t.action?.type; });
                  toast({ text: 'Đã đổi bài hôm nay', area: t.area });
                  go('hom-nay');
                }}>{t.action.label}</button>
              )}
            </section>
          ))}
          <button type="button" className="card a-protein flex items-center gap-3 text-left border-0 cursor-pointer w-full" onClick={() => setNutrition(true)}>
            <span className="grid place-items-center w-11 h-11 rounded-full flex-none" style={{ background: 'var(--area)' }}><Icon name="info" /></span>
            <span className="grid"><span className="label">Ăn bao nhiêu là đủ?</span><span className="meta">~1.800–1.900 kcal, thực đơn mẫu</span></span>
          </button>
        </div>

        <section className="card grid gap-3 a-upper" aria-label="Chat với coach">
          <h2 className="t-title">Hỏi coach</h2>
          {!key ? (
            <>
              <p className="muted">Muốn hỏi gì thêm? Dán API key Anthropic trong Cài đặt là chat được. Key chỉ lưu trên máy này.</p>
              <button type="button" className="btn justify-self-start" onClick={openSettings}>Mở cài đặt</button>
            </>
          ) : (
            <>
              <div className="grid gap-2 max-h-[55dvh] overflow-y-auto" aria-live="polite">
                {msgs.length === 0 && streaming == null && <p className="meta">Coach thấy được 14 ngày gần nhất, kế hoạch và mục tiêu của bạn.</p>}
                {msgs.map((m) => <Bubble key={m.id} role={m.role} text={m.text} />)}
                {streaming != null && <Bubble role="assistant" text={streaming || '…'} />}
                <div ref={end} />
              </div>
              {error && <p className="label" role="alert">{error}</p>}
              {msgs.length === 0 && (
                <div className="flex flex-wrap gap-2">
                  {STARTERS.map((s) => <button key={s} type="button" className="chip" onClick={() => send(s)}>{s}</button>)}
                </div>
              )}
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
                <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Hỏi gì cũng được…" aria-label="Câu hỏi cho coach" enterKeyHint="send" />
                <button type="submit" className="btn !px-0 !w-12 flex-none" aria-label="Gửi" disabled={!input.trim() || streaming != null}><Icon name="send" /></button>
              </form>
              {msgs.length > 0 && <button type="button" className="btn btn-ghost meta justify-self-start" onClick={() => db.chat.clear()}>Xoá cuộc trò chuyện</button>}
            </>
          )}
        </section>
      </div>
      <NutritionSheet open={nutrition} onClose={() => setNutrition(false)} />
    </div>
  );
}

function Bubble({ role, text }: { role: 'user' | 'assistant'; text: string }) {
  const me = role === 'user';
  return (
    <div className={`max-w-[88%] px-4 py-2.5 rounded-3xl whitespace-pre-wrap ${me ? 'justify-self-end rounded-br-lg' : 'justify-self-start rounded-bl-lg'}`}
      style={{ background: me ? 'var(--lilac)' : 'var(--card-soft)', color: me ? 'var(--on-candy)' : 'var(--ink)' }}>
      {text}
    </div>
  );
}
