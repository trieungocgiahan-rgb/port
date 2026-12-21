import { useEffect, useMemo, useRef, useState } from 'react';
import { DAY_PLANS, EXERCISES, type Exercise } from '../plan';
import type { Session, SetLog } from '../db';
import { useStore, type AppData } from '../store';
import { fmt, suggest } from '../lib/progression';
import { isDeload } from '../lib/schedule';
import { historyFor } from '../lib/stats';
import { applySwap, sessionPBs, swapTarget } from '../lib/workout';
import { Icon, Stepper, useToast } from '../components/ui';

interface Props { data: AppData; id: number; exit: () => void }

const repText = (ex: Exercise) =>
  ex.repMax == null ? 'tối đa, đúng form' : ex.unit === 'sec' ? `${ex.repMin}–${ex.repMax} giây` : `${ex.repMin}–${ex.repMax} lần`;

export default function Workout({ data, id, exit }: Props) {
  const session = data.sessions.find((s) => s.id === id);
  if (!session) {
    return (
      <div className="grid gap-4 pt-10">
        <p>Không tìm thấy buổi tập này.</p>
        <button type="button" className="btn btn-primary" onClick={exit}>Về hôm nay</button>
      </div>
    );
  }
  if (session.finishedAt) return <Finish session={session} data={data} exit={exit} />;
  return <Live session={session} data={data} exit={exit} />;
}

function Live({ session, data, exit }: { session: Session; data: AppData; exit: () => void }) {
  const { actions } = useStore();
  const toast = useToast();
  const sid = session.id as number;
  const plan = DAY_PLANS[session.type];
  const firstOpen = session.order.findIndex((e) => (session.sets[e]?.length ?? 0) < session.target[e]);
  const [idx, setIdx] = useState(firstOpen < 0 ? session.order.length - 1 : firstOpen);
  const exId = session.order[Math.min(idx, session.order.length - 1)];
  const ex = EXERCISES[exId];
  const done = session.sets[exId] ?? [];
  const target = session.target[exId];
  const deload = isDeload(session.week);
  const past = useMemo(() => data.sessions.filter((s) => s.finishedAt && s.id !== sid), [data.sessions, sid]);
  const history = useMemo(() => historyFor(exId, past), [exId, past]);
  const sug = useMemo(() => suggest(ex, history, target, deload), [ex, history, target, deload]);

  const [w, setW] = useState(0);
  const [r, setR] = useState(0);
  useEffect(() => {
    const prev = done.at(-1);
    setW(prev?.w ?? sug.weight);
    setR(sug.reps[done.length] ?? prev?.r ?? ex.repMin);
    // Reset the inputs when moving to another exercise or after a set is logged.
  }, [exId, done.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rest timer: an end time, ticked by an interval while it runs.
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (restEnd == null) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [restEnd]);
  const left = restEnd != null ? Math.max(0, Math.ceil((restEnd - now) / 1000)) : 0;
  useEffect(() => {
    if (restEnd != null && left === 0) {
      navigator.vibrate?.([180, 80, 180]);
      setRestEnd(null);
      toast({ text: 'Hết giờ nghỉ' });
    }
  }, [left, restEnd, toast]);

  const allDone = session.order.every((e) => (session.sets[e]?.length ?? 0) >= session.target[e]);
  const exDone = done.length >= target;
  const isLast = idx === session.order.length - 1;

  const logSet = () => {
    const set: SetLog = { w: ex.unit === 'kg' ? w : 0, r, at: Date.now() };
    actions.patchSession(sid, (x) => { x.sets[exId] = [...(x.sets[exId] ?? []), set]; });
    navigator.vibrate?.(15);
    if (!(done.length + 1 >= target && isLast)) {
      const t = Date.now();
      setNow(t);
      setRestEnd(t + data.settings.restSeconds * 1000);
    }
  };
  const removeSet = (i: number) => actions.patchSession(sid, (x) => { x.sets[exId] = (x.sets[exId] ?? []).filter((_, j) => j !== i); });
  const leave = () => {
    if (!Object.values(session.sets).some((s) => s.length)) actions.removeSession(sid);
    exit();
  };
  const finish = () => {
    setRestEnd(null);
    actions.patchSession(sid, (x) => { x.finishedAt = Date.now(); x.pbs = sessionPBs(x, data.sessions); });
    window.scrollTo(0, 0);
  };
  const move = (d: number) => {
    const n = idx + d;
    if (n >= 0 && n < session.order.length) { setIdx(n); setRestEnd(null); window.scrollTo(0, 0); }
  };

  // Swipe between exercises (not when the gesture starts on a stepper).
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

  const swap = swapTarget(exId);
  const canSwap = swap && done.length === 0;
  const doSwap = () => {
    if (!swap) return;
    actions.patchSession(sid, (x) => applySwap(x, exId, swap.to));
    actions.patchSettings((s) => {
      const next = { ...s.swaps };
      if (swap.back) delete next[swap.base]; else next[swap.base] = swap.to;
      s.swaps = next;
    });
  };
  const lastSets = history[0];
  const note = ex.note?.(session.week);
  const unitWord = ex.unit === 'sec' ? 'giây' : 'lần';

  return (
    <div className={`a-${plan.area} grid gap-6 ${restEnd != null ? 'pb-36' : 'pb-8'}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <header className="flex items-center gap-3">
        <button type="button" className="btn btn-plain btn-icon" aria-label="Thoát, lưu tạm" onClick={leave}><Icon name="close" size={22} /></button>
        <div className="grid flex-1 min-w-0">
          <span className="meta truncate">{plan.name}{session.light ? ' · tập nhẹ' : ''}{deload ? ' · tuần nhẹ' : ''}</span>
          <span className="label num">Bài {idx + 1}/{session.order.length}</span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {session.order.map((e, i) => {
            const full = (session.sets[e]?.length ?? 0) >= session.target[e];
            return <span key={e} className="w-2 h-2 rounded-full" style={{ background: full ? 'var(--area)' : i === idx ? 'var(--ink)' : 'var(--line)' }} />;
          })}
        </div>
      </header>

      <section className="grid gap-3" aria-label={ex.name}>
        <h1>{ex.name}</h1>
        <p className="meta num">
          {target} hiệp × {repText(ex)}{ex.perHand ? ' · kg mỗi tay' : ''}{ex.perLeg ? ' · mỗi chân' : ''} · còn 2–3 {unitWord} trong tay
        </p>
        <p>{ex.cue}</p>
        {sug.chip && (
          <p className="rounded-xl bg-[var(--soft)] px-3 py-2 justify-self-start" role="note">
            {sug.text}{sug.chip === 'up' && ex.unit === 'kg' ? `: ${fmt(sug.weight)} kg` : ''}
          </p>
        )}
        {note && <p className="meta">{note}</p>}
        {lastSets && (
          <p className="meta num">
            Lần trước: {ex.unit === 'kg' && lastSets[0].w > 0 ? `${fmt(lastSets[0].w)} kg × ` : ''}{lastSets.map((s) => s.r).join(', ')}{ex.unit === 'sec' ? ' giây' : ''}
          </p>
        )}
        {canSwap && (
          <button type="button" className="btn btn-text justify-self-start !px-0" onClick={doSwap}>
            <Icon name="swap" size={18} /> {swap.back ? `Quay lại ${EXERCISES[swap.to].name}` : `Ngại máy? Đổi sang ${EXERCISES[swap.to].name}`}
          </button>
        )}
      </section>

      <section className="grid gap-4" aria-label="Các hiệp">
        {done.length > 0 && (
          <ol className="list m-0 list-none">
            {done.map((s, i) => (
              <li key={s.at} className="row !min-h-12 !py-1">
                <span className="text-[var(--area)]"><Icon name="check" size={20} /></span>
                <span className="num flex-1">Hiệp {i + 1}: {ex.unit === 'kg' && s.w > 0 ? `${fmt(s.w)} kg × ` : ''}{s.r} {unitWord}</span>
                <button type="button" className="btn btn-icon btn-plain !min-h-9 !w-9" aria-label={`Xoá hiệp ${i + 1}`} onClick={() => removeSet(i)}><Icon name="close" size={16} /></button>
              </li>
            ))}
          </ol>
        )}

        {!exDone ? (
          <div className="grid gap-4">
            <h2 className="num">Hiệp {done.length + 1} <span className="meta font-normal">/ {target}</span></h2>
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
            <button type="button" className="btn btn-primary btn-lg btn-block" onClick={logSet} disabled={r <= 0}><Icon name="check" size={20} /> Xong hiệp</button>
          </div>
        ) : allDone ? (
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={finish}>Hoàn thành buổi tập</button>
        ) : (
          <div className="grid gap-2">
            {!isLast && (
              <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => move(1)}>
                Bài tiếp: {EXERCISES[session.order[idx + 1]].name} <Icon name="right" size={20} />
              </button>
            )}
            <button type="button" className="btn btn-text justify-self-start !px-0" onClick={() => actions.patchSession(sid, (x) => { x.target[exId] = target + 1; })}>
              <Icon name="plus" size={18} /> Thêm 1 hiệp
            </button>
          </div>
        )}
        {isLast && !allDone && (
          <button type="button" className="btn btn-block" onClick={finish}>Kết thúc sớm (vẫn lưu)</button>
        )}
      </section>

      <nav className="flex justify-between gap-3" aria-label="Chuyển bài">
        <button type="button" className="btn btn-text" disabled={idx === 0} onClick={() => move(-1)}><Icon name="left" size={20} /> Bài trước</button>
        <button type="button" className="btn btn-text" disabled={isLast} onClick={() => move(1)}>Bài sau <Icon name="right" size={20} /></button>
      </nav>

      {restEnd != null && (
        <div className="fixed inset-x-0 bottom-0 z-30 bg-[var(--card)] border-t border-[var(--line)] px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]" role="timer" aria-label="Nghỉ giữa hiệp">
          <div className="max-w-xl mx-auto flex items-center gap-2">
            <div className="grid flex-1">
              <span className="meta">Nghỉ</span>
              <span className="big text-[40px]" aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
            </div>
            <button type="button" className="btn btn-plain !px-3" aria-label="Bớt 15 giây" onClick={() => setRestEnd((e) => (e ?? 0) - 15000)}>−15</button>
            <button type="button" className="btn btn-plain !px-3" aria-label="Thêm 15 giây" onClick={() => setRestEnd((e) => (e ?? 0) + 15000)}>+15</button>
            <button type="button" className="btn" onClick={() => setRestEnd(null)}>Bỏ qua</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Finish({ session, data, exit }: { session: Session; data: AppData; exit: () => void }) {
  const { actions } = useStore();
  const plan = DAY_PLANS[session.type];
  const total = Object.values(session.sets).reduce((n, s) => n + s.length, 0);
  const minutes = session.finishedAt ? Math.max(1, Math.round((session.finishedAt - session.startedAt) / 60000)) : null;
  const day = data.days.get(session.date);
  const pbs = session.pbs ?? [];
  return (
    <div className={`a-${plan.area} grid gap-6 pt-6`}>
      <section className="grid gap-1">
        <p className="meta">{plan.name}</p>
        <h1>Đã xong buổi tập</h1>
        <p className="num"><span className="big text-[32px]">{total}</span> <span className="meta">hiệp{minutes && minutes < 240 ? ` · ${minutes} phút` : ''}</span></p>
      </section>
      {pbs.length > 0 && (
        <section className="section" aria-label="Kỷ lục mới">
          <h2 className="section-h">Kỷ lục mới</h2>
          <ul className="list m-0 list-none">
            {pbs.map((p) => <li key={p} className="row !min-h-12">{p}</li>)}
          </ul>
        </section>
      )}
      {plan.cardio && (
        <div className="list row !px-4">
          <span className="flex-1">{plan.cardio.label}{day?.cardio ? <span className="meta"> · đã xong</span> : ''}</span>
          {!day?.cardio && (
            <button type="button" className="btn !min-h-10 !px-4" onClick={() => actions.patchDay(session.date, (d) => { d.cardio = { kind: 'Đi bộ dốc', minutes: plan.cardio?.minutes ?? 15, at: Date.now() }; })}>Xong</button>
          )}
        </div>
      )}
      <p className="meta">Tối nay ăn đủ đạm và ngủ trước 21:30 để cơ hồi phục.</p>
      <button type="button" className="btn btn-primary btn-lg btn-block" onClick={exit}>Về hôm nay</button>
    </div>
  );
}
