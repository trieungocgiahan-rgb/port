import { useEffect, useMemo, useRef, useState } from 'react';
import { DAY_PLANS, EXERCISES, type Exercise } from '../plan';
import { db, updateDay, type Session, type SetLog } from '../db';
import type { AppData } from '../data';
import { fmt, suggest } from '../lib/progression';
import { isDeload } from '../lib/schedule';
import { historyFor } from '../lib/stats';
import { finishSession, swapExercise } from '../lib/workout';
import { Icon, Stepper, useToast } from '../components/ui';

interface Props { data: AppData; id: number; go: (r: string) => void }

const repText = (ex: Exercise) =>
  ex.repMax == null ? 'tối đa, đúng form' : ex.unit === 'sec' ? `${ex.repMin}–${ex.repMax} giây` : `${ex.repMin}–${ex.repMax} lần`;

export default function Workout({ data, id, go }: Props) {
  const session = data.sessions.find((s) => s.id === id);
  if (!session) {
    return (
      <div className="card grid gap-4 mt-10">
        <p className="label">Không tìm thấy buổi tập này.</p>
        <button type="button" className="btn" onClick={() => go('hom-nay')}>Về hôm nay</button>
      </div>
    );
  }
  if (session.finishedAt) return <Finish session={session} data={data} go={go} />;
  return <Live session={session} data={data} go={go} />;
}

function Live({ session, data, go }: { session: Session; data: AppData; go: (r: string) => void }) {
  const toast = useToast();
  const plan = DAY_PLANS[session.type];
  const firstOpen = session.order.findIndex((e) => (session.sets[e]?.length ?? 0) < session.target[e]);
  const [idx, setIdx] = useState(firstOpen < 0 ? session.order.length - 1 : firstOpen);
  const exId = session.order[idx];
  const ex = EXERCISES[exId];
  const done = session.sets[exId] ?? [];
  const target = session.target[exId];
  const deload = isDeload(session.week);
  const past = useMemo(() => data.sessions.filter((s) => s.finishedAt && s.id !== session.id), [data.sessions, session.id]);
  const history = useMemo(() => historyFor(exId, past), [exId, past]);
  const sug = useMemo(() => suggest(ex, history, target, deload), [ex, history, target, deload]);

  const [w, setW] = useState(0);
  const [r, setR] = useState(0);
  useEffect(() => {
    const prev = done.at(-1);
    setW(prev?.w ?? sug.weight);
    setR(sug.reps[done.length] ?? prev?.r ?? ex.repMin);
    // Reset the inputs when moving to another exercise or after a set is logged.
  }, [exId, done.length]);

  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!restEnd) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [restEnd]);
  const left = restEnd ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;
  useEffect(() => {
    if (restEnd && left === 0) {
      navigator.vibrate?.([180, 80, 180]);
      setRestEnd(null);
      toast({ text: 'Hết giờ nghỉ, vào hiệp tiếp nha', area: plan.area });
    }
  }, [left, restEnd, toast, plan.area]);

  const allDone = session.order.every((e) => (session.sets[e]?.length ?? 0) >= session.target[e]);
  const exDone = done.length >= target;
  const isLast = idx === session.order.length - 1;

  const logSet = async () => {
    const set: SetLog = { w: ex.unit === 'kg' ? w : 0, r, at: Date.now() };
    await db.sessions.update(session.id as number, (x) => { x.sets[exId] = [...(x.sets[exId] ?? []), set]; });
    navigator.vibrate?.(15);
    const finishedExercise = done.length + 1 >= target;
    if (!(finishedExercise && isLast)) {
      setNow(Date.now());
      setRestEnd(Date.now() + data.settings.restSeconds * 1000);
    }
  };
  const removeSet = async (i: number) => {
    await db.sessions.update(session.id as number, (x) => { x.sets[exId] = (x.sets[exId] ?? []).filter((_, j) => j !== i); });
  };
  const exit = async () => {
    const any = Object.values(session.sets).some((s) => s.length);
    if (!any) await db.sessions.delete(session.id as number);
    go('hom-nay');
  };
  const finish = async () => {
    setRestEnd(null);
    await finishSession(session.id as number);
    window.scrollTo(0, 0);
  };
  const move = (d: number) => {
    const n = idx + d;
    if (n >= 0 && n < session.order.length) { setIdx(n); setRestEnd(null); window.scrollTo(0, 0); }
  };

  // Swipe between exercises (ignored when the gesture starts on a stepper).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('.stepper, input')) return;
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x;
    const dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
  };

  const original = Object.keys(EXERCISES).find((k) => EXERCISES[k].swap === exId);
  const canSwap = (ex.swap || original) && done.length === 0;
  const lastSets = history[0];
  const note = ex.note?.(session.week);

  return (
    <div className={`a-${plan.area} grid gap-4 pb-40`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="flex items-center gap-3">
        <button type="button" className="btn btn-soft !px-0 !w-12 !h-12" aria-label="Thoát, lưu tạm" onClick={exit}><Icon name="close" /></button>
        <div className="grid flex-1 min-w-0">
          <span className="meta">{plan.name}{session.light ? ' · tập nhẹ' : ''}{deload ? ' · tuần nhẹ' : ''}</span>
          <span className="label num">Bài {idx + 1}/{session.order.length}</span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {session.order.map((e, i) => {
            const full = (session.sets[e]?.length ?? 0) >= session.target[e];
            return <span key={e} className="w-2.5 h-2.5 rounded-full" style={{ background: full ? 'var(--area-pop)' : i === idx ? 'var(--ink)' : 'var(--line)' }} />;
          })}
        </div>
      </header>

      <section className="jar" aria-label={ex.name}>
        <div className="jar-lid" />
        <span className="jar-blob" style={{ width: 120, height: 120, right: -30, top: 20 }} />
        <div className="p-5 pt-4 grid gap-3">
          <h1 className="t-heading">{ex.name}</h1>
          <div className="flex flex-wrap gap-2">
            <span className="tag tag-glass num">{target} hiệp × {repText(ex)}</span>
            {ex.perHand && <span className="tag tag-glass">kg mỗi tay</span>}
            {ex.perLeg && <span className="tag tag-glass">mỗi chân</span>}
            <span className="tag tag-glass">còn 2–3 lần trong tay</span>
          </div>
          <p>{ex.cue}</p>
          {sug.chip && (
            <p className="tag !bg-white !min-h-9 justify-self-start" role="note">
              {sug.chip === 'up' ? '⬆ ' : ''}{sug.text}{sug.chip === 'up' && ex.unit === 'kg' ? `: ${fmt(sug.weight)} kg` : ''}
            </p>
          )}
          {note && <p className="label">{note}</p>}
          {lastSets && (
            <p className="meta !text-[var(--on-candy)] num">
              Lần trước: {ex.unit === 'kg' && lastSets[0].w > 0 ? `${fmt(lastSets[0].w)} kg × ` : ''}{lastSets.map((s) => s.r).join(', ')}{ex.unit === 'sec' ? ' giây' : ''}
            </p>
          )}
          {canSwap && (
            <button type="button" className="btn btn-soft justify-self-start !min-h-10" onClick={() => swapExercise(session, exId, data.settings)}>
              <Icon name="swap" size={20} /> {original ? `Quay lại ${EXERCISES[original].name}` : 'Ngại máy? Đổi bài'}
            </button>
          )}
        </div>
      </section>

      <section className="card grid gap-4" aria-label="Các hiệp">
        {done.length > 0 && (
          <ol className="m-0 p-0 list-none grid gap-2">
            {done.map((s, i) => (
              <li key={s.at} className="flex items-center gap-3 card-soft !py-2 !pr-2">
                <span className="grid place-items-center w-8 h-8 rounded-full flex-none" style={{ background: 'var(--area)' }}><Icon name="check" size={18} /></span>
                <span className="label num flex-1">Hiệp {i + 1}: {ex.unit === 'kg' && s.w > 0 ? `${fmt(s.w)} kg × ` : ''}{s.r} {ex.unit === 'sec' ? 'giây' : 'lần'}</span>
                <button type="button" className="btn btn-ghost !w-11 !px-0" aria-label={`Xoá hiệp ${i + 1}`} onClick={() => removeSet(i)}><Icon name="close" size={18} /></button>
              </li>
            ))}
          </ol>
        )}

        {!exDone ? (
          <div className="grid gap-4">
            <p className="t-title num">Hiệp {done.length + 1}<span className="meta"> / {target}</span></p>
            {ex.unit === 'kg' && (
              <div className="grid gap-1">
                <span className="meta">{ex.optionalLoad ? 'Tạ ôm (không bắt buộc)' : ex.perHand ? 'Tạ mỗi tay' : 'Mức tạ'}</span>
                <Stepper size="lg" label="mức tạ" value={w} step={ex.step} min={0} max={300} unit="kg" digits={2} typable onChange={setW} />
              </div>
            )}
            <div className="grid gap-1">
              <span className="meta">{ex.unit === 'sec' ? 'Giữ được (giây)' : 'Số lần'}</span>
              <Stepper size="lg" label={ex.unit === 'sec' ? 'số giây' : 'số lần'} value={r} step={ex.unit === 'sec' ? 5 : 1} min={0} max={300} digits={0} typable onChange={setR} />
            </div>
            <button type="button" className="btn btn-lg btn-block" onClick={logSet} disabled={r <= 0}><Icon name="check" /> Xong hiệp</button>
          </div>
        ) : (
          <div className="grid gap-3">
            {!isLast && <button type="button" className="btn btn-lg btn-block" onClick={() => move(1)}>Bài tiếp: {EXERCISES[session.order[idx + 1]].name} <Icon name="right" /></button>}
            <button type="button" className="btn btn-quiet justify-self-start" onClick={() => db.sessions.update(session.id as number, (x) => { x.target[exId] = target + 1; })}>
              <Icon name="plus" size={18} /> Thêm 1 hiệp
            </button>
          </div>
        )}
        {(allDone || isLast) && (
          <button type="button" className={`btn btn-lg btn-block ${allDone ? '' : 'btn-quiet'}`} onClick={finish}>
            {allDone ? 'Hoàn thành buổi tập' : 'Kết thúc sớm (vẫn lưu)'}
          </button>
        )}
      </section>

      <nav className="flex justify-between gap-3" aria-label="Chuyển bài">
        <button type="button" className="btn btn-quiet" disabled={idx === 0} onClick={() => move(-1)}><Icon name="left" /> Bài trước</button>
        <button type="button" className="btn btn-quiet" disabled={isLast} onClick={() => move(1)}>Bài sau <Icon name="right" /></button>
      </nav>

      {restEnd && (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3 pb-[calc(12px+env(safe-area-inset-bottom))]" role="timer" aria-live="off">
          <div className="jar max-w-xl mx-auto">
            <div className="p-4 flex items-center gap-3">
              <div className="grid flex-1">
                <span className="label">Nghỉ chút</span>
                <span className="t-big leading-none" aria-label={`Còn ${left} giây`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
              </div>
              <button type="button" className="btn btn-soft !w-14 !px-0" aria-label="Bớt 15 giây" onClick={() => setRestEnd((e) => (e ?? 0) - 15000)}>−15</button>
              <button type="button" className="btn btn-soft !w-14 !px-0" aria-label="Thêm 15 giây" onClick={() => setRestEnd((e) => (e ?? 0) + 15000)}>+15</button>
              <button type="button" className="btn" onClick={() => setRestEnd(null)}>Bỏ qua</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CHEERS = [
  'Thêm một buổi vào hũ. Cơ thể đang ghi nhận hết đó.',
  'Tối nay ăn đủ đạm, ngủ sớm là cơ lớn.',
  'Đều đặn thắng mọi thứ. Buổi này tính rồi nha.',
  'Bạn mạnh hơn tuần trước rồi đó.',
];

function Finish({ session, data, go }: { session: Session; data: AppData; go: (r: string) => void }) {
  const toast = useToast();
  const plan = DAY_PLANS[session.type];
  const total = Object.values(session.sets).reduce((n, s) => n + s.length, 0);
  const day = data.days.get(session.date);
  const pbs = session.pbs ?? [];
  const cheer = CHEERS[(session.id ?? 0) % CHEERS.length];
  return (
    <div className={`a-${plan.area} grid gap-5 pt-6`}>
      <section className="jar wobble" aria-label="Hoàn thành">
        <div className="jar-lid" />
        <span className="jar-blob" style={{ width: 180, height: 180, right: -50, top: 10 }} />
        <span className="jar-blob" style={{ width: 80, height: 80, left: -20, bottom: -10 }} />
        <div className="p-6 grid gap-2">
          <p className="label">{plan.name}</p>
          <h1 className="t-display">Xong rồi!</h1>
          <p className="t-title num">{total} hiệp</p>
          <p>{cheer}</p>
        </div>
      </section>
      {pbs.length > 0 && (
        <section className="card grid gap-2 a-rest" aria-label="Kỷ lục mới">
          <h2 className="t-title">Kỷ lục mới</h2>
          <ul className="m-0 p-0 list-none grid gap-2">
            {pbs.map((p) => <li key={p} className="tag !text-base !min-h-10 justify-self-start">{p}</li>)}
          </ul>
        </section>
      )}
      {plan.cardio && !day?.cardio && (
        <section className="card a-cardio flex items-center justify-between gap-3">
          <span className="label">Còn {plan.cardio.label.toLowerCase()}</span>
          <button type="button" className="btn" onClick={async () => {
            await updateDay(session.date, (d) => { d.cardio = { kind: 'Đi bộ dốc', minutes: plan.cardio?.minutes ?? 15, at: Date.now() }; });
            toast({ text: 'Đi bộ dốc xong!', area: 'cardio' });
          }}>Xong</button>
        </section>
      )}
      <button type="button" className="btn btn-lg btn-block" onClick={() => go('hom-nay')}>Về hôm nay</button>
    </div>
  );
}
