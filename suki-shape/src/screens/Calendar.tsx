import { useState } from 'react';
import { DAY_PLANS, EXERCISES, INBODY_WEEKS, PLAN_WEEKS, TARGETS } from '../plan';
import type { AppData } from '../data';
import { addDays, dayMonth, fmtNum, fromISO, mondayOf, WEEKDAY_SHORT, weekDates, type ISODate } from '../lib/date';
import { clampWeek, dayStatus, FREE_MEAL_AT, isDeload, typeFor, weekOf } from '../lib/schedule';
import { weekSummary, type WeekSummary } from '../lib/stats';
import { fmt } from '../lib/progression';
import { Bar, Icon, Sheet } from '../components/ui';
import type { Session } from '../db';

export default function Calendar({ data, todayISO }: { data: AppData; todayISO: ISODate }) {
  const { settings, days, sessions } = data;
  const startMon = mondayOf(settings.startDate);
  const current = clampWeek(weekOf(settings.startDate, todayISO));
  const [week, setWeek] = useState(current);
  const [open, setOpen] = useState<Session | null>(null);
  const mon = addDays(startMon, (week - 1) * 7);
  const dates = weekDates(mon);
  const summary = weekSummary(mon, days, sessions);

  return (
    <div className="grid gap-5">
      <header className="flex items-center justify-between gap-2">
        <button type="button" className="btn btn-soft !px-0 !w-12 !h-12" aria-label="Tuần trước" disabled={week <= 1} onClick={() => setWeek(week - 1)}><Icon name="left" /></button>
        <div className="grid text-center">
          <h1 className="t-heading num">Tuần {week}<span className="muted text-xl">/{PLAN_WEEKS}</span></h1>
          <p className="meta num">{dayMonth(dates[0])} – {dayMonth(dates[6])}{isDeload(week) ? ' · tuần nhẹ' : ''}{INBODY_WEEKS.includes(week) ? ' · đo InBody' : ''}</p>
        </div>
        <button type="button" className="btn btn-soft !px-0 !w-12 !h-12" aria-label="Tuần sau" disabled={week >= PLAN_WEEKS} onClick={() => setWeek(week + 1)}><Icon name="right" /></button>
      </header>

      <div className="grid gap-5 md:grid-cols-2 md:items-start">
        <section className="card grid gap-1" aria-label="Các ngày trong tuần">
          {dates.map((d) => {
            const log = days.get(d);
            const t = typeFor(d, log);
            const p = DAY_PLANS[t];
            const st = dayStatus(d, todayISO, log, sessions);
            const s = sessions.find((x) => x.date === d && x.finishedAt);
            const isToday = d === todayISO;
            const label = st === 'done' ? 'xong' : st === 'partial' ? 'dở dang' : st === 'rest' ? '' : st === 'missed' ? 'chưa tập' : isToday ? 'hôm nay' : '';
            return (
              <button
                key={d} type="button" disabled={!s}
                className={`a-${p.area} flex items-center gap-3 min-h-14 px-2 rounded-2xl border-0 text-left ${isToday ? 'bg-[var(--card-soft)]' : 'bg-transparent'} ${s ? 'cursor-pointer' : 'cursor-default'}`}
                onClick={() => s && setOpen(s)}
                aria-label={`${WEEKDAY_SHORT[(fromISO(d).getDay() + 6) % 7]} ${dayMonth(d)}: ${p.name}${label ? `, ${label}` : ''}`}
              >
                <span className="w-9 grid text-center leading-tight">
                  <span className="meta">{WEEKDAY_SHORT[(fromISO(d).getDay() + 6) % 7]}</span>
                  <span className="label num">{fromISO(d).getDate()}</span>
                </span>
                <span className="w-3 h-10 rounded-full flex-none" style={{ background: st === 'done' ? 'var(--area-pop)' : 'var(--area)' }} />
                <span className="grid flex-1 min-w-0">
                  <span className="label truncate">{p.name}{log?.override ? ' (tập bù)' : ''}</span>
                  {log?.cardio && <span className="meta">{log.cardio.kind} {log.cardio.minutes}′</span>}
                </span>
                {st === 'done' && <span className="grid place-items-center w-9 h-9 rounded-full" style={{ background: 'var(--area)', color: 'var(--on-candy)' }}><Icon name="check" size={20} /></span>}
                {st !== 'done' && label && <span className="meta">{label}</span>}
              </button>
            );
          })}
        </section>

        <div className="grid gap-5">
          <WeekSummaryCard summary={summary} title={week === current ? 'Tuần này' : `Tổng kết tuần ${week}`} />
          <section className="card grid gap-3" aria-label="Cả kế hoạch">
            <h2 className="t-title">6 tháng</h2>
            <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
              {Array.from({ length: PLAN_WEEKS }, (_, i) => i + 1).map((w) => {
                const m = addDays(startMon, (w - 1) * 7);
                const p = weekSummary(m, days, sessions).progress;
                const level = p.done / p.planned;
                return (
                  <button
                    key={w} type="button" onClick={() => setWeek(w)}
                    aria-label={`Tuần ${w}: ${p.done}/${p.planned} buổi`} aria-current={w === week ? 'true' : undefined}
                    className="aspect-square rounded-lg border-0 cursor-pointer grid place-items-center text-[11px] font-semibold num"
                    style={{
                      background: level > 0 ? `color-mix(in srgb, var(--pink-pop) ${Math.round(25 + level * 75)}%, var(--card-soft))` : 'var(--card-soft)',
                      color: level > 0.6 ? 'var(--on-pop)' : 'var(--ink-muted)',
                      outline: w === week ? '2px solid var(--ink)' : w === current ? '2px dashed var(--ink-muted)' : 'none',
                      outlineOffset: 1,
                    }}
                  >{w}</button>
                );
              })}
            </div>
            <p className="meta">Mỗi ô là một tuần. Đậm hơn là tập nhiều buổi hơn. Tuần 8 và 16 là tuần nhẹ.</p>
          </section>
        </div>
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `${DAY_PLANS[open.type].name} · ${dayMonth(open.date)}` : ''} area={open ? DAY_PLANS[open.type].area : undefined}>
        {open && (
          <div className="grid gap-3">
            {open.order.filter((e) => open.sets[e]?.length).map((e) => (
              <div key={e} className="card-soft grid">
                <span className="label">{EXERCISES[e].name}</span>
                <span className="meta num">{open.sets[e].map((s) => (s.w ? `${fmt(s.w)}×${s.r}` : `${s.r}`)).join('  ·  ')}</span>
              </div>
            ))}
            {open.pbs?.length ? <p className="label">Kỷ lục: {open.pbs.join(', ')}</p> : null}
          </div>
        )}
      </Sheet>
    </div>
  );
}

export function WeekSummaryCard({ summary, title }: { summary: WeekSummary; title: string }) {
  const { progress: p } = summary;
  const rows: [string, string, boolean][] = [
    ['Đạm trung bình', summary.avgProtein != null ? `${Math.round(summary.avgProtein)} g` : 'chưa ghi', (summary.avgProtein ?? 0) >= TARGETS.proteinMin],
    ['Ngủ trung bình', summary.avgSleep != null ? `${fmtNum(summary.avgSleep)} tiếng` : 'chưa ghi', (summary.avgSleep ?? 0) >= TARGETS.sleepMinH],
    ['Bước chân trung bình', summary.avgSteps != null ? Math.round(summary.avgSteps).toLocaleString('vi-VN') : 'chưa ghi', (summary.avgSteps ?? 0) >= TARGETS.steps],
    ['Ngày không trà sữa', `${summary.noSugarDays} ngày`, summary.noSugarDays >= 5],
  ];
  return (
    <section className="card grid gap-4 a-legs" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="t-title">{title}</h2>
        <span className="t-title num">{p.done}<span className="meta">/{p.planned} buổi</span></span>
      </div>
      <Bar value={p.done} max={p.planned} label="Số buổi đã tập" />
      <p className="meta">{p.done >= FREE_MEAL_AT ? 'Đã mở bữa tự do 🍰' : `${FREE_MEAL_AT}/${p.planned} buổi là mở bữa tự do.`} {p.strength}/4 buổi tạ, {p.cardio}/2 buổi cardio.</p>
      <dl className="grid gap-2 m-0">
        {rows.map(([k, v, ok]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="muted">{k}</dt>
            <dd className="m-0 label num">{v}{ok ? ' ✓' : ''}</dd>
          </div>
        ))}
        {summary.bestLift && (
          <div className="flex justify-between gap-3">
            <dt className="muted">Tiến bộ nhất</dt>
            <dd className="m-0 label num text-right">{summary.bestLift.name}: {fmt(summary.bestLift.from)} → {fmt(summary.bestLift.to)} kg</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
