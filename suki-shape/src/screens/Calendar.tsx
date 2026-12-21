import { useState } from 'react';
import { DAY_PLANS, EXERCISES, INBODY_WEEKS, PLAN_WEEKS } from '../plan';
import type { Session } from '../db';
import type { AppData } from '../store';
import { addDays, dayMonth, fromISO, mondayOf, WEEKDAY_SHORT, weekDates, type ISODate } from '../lib/date';
import { clampWeek, dayStatus, isDeload, typeFor, weekOf } from '../lib/schedule';
import { weekSummary } from '../lib/stats';
import { fmt } from '../lib/progression';
import { Icon, Sheet } from '../components/ui';
import { WeekSummaryView } from '../components/sheets';

const STATUS: Record<string, string> = { done: 'xong', partial: 'dở dang', missed: 'chưa tập', todo: '', rest: '', moved: 'đã dời' };

export default function Calendar({ data, todayISO }: { data: AppData; todayISO: ISODate }) {
  const { settings, days, sessions } = data;
  const startMon = mondayOf(settings.startDate);
  const current = clampWeek(weekOf(settings.startDate, todayISO));
  const [week, setWeek] = useState(current);
  const [open, setOpen] = useState<Session | null>(null);
  const mon = addDays(startMon, (week - 1) * 7);
  const dates = weekDates(mon);

  return (
    <div className="grid gap-6">
      <header className="flex items-center justify-between gap-2">
        <button type="button" className="btn btn-plain btn-icon" aria-label="Tuần trước" disabled={week <= 1} onClick={() => setWeek(week - 1)}><Icon name="left" size={22} /></button>
        <div className="grid text-center">
          <h1 className="num">Tuần {week}/{PLAN_WEEKS}</h1>
          <p className="meta num">{dayMonth(dates[0])} – {dayMonth(dates[6])}{isDeload(week) ? ' · tuần nhẹ' : ''}{INBODY_WEEKS.includes(week) ? ' · đo InBody' : ''}</p>
        </div>
        <button type="button" className="btn btn-plain btn-icon" aria-label="Tuần sau" disabled={week >= PLAN_WEEKS} onClick={() => setWeek(week + 1)}><Icon name="right" size={22} /></button>
      </header>

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        <section className="list" aria-label="Các ngày trong tuần">
          {dates.map((d) => {
            const log = days.get(d);
            const p = DAY_PLANS[typeFor(d, log)];
            const st = dayStatus(d, todayISO, log, sessions);
            const s = sessions.find((x) => x.date === d && x.finishedAt);
            const isToday = d === todayISO;
            const label = isToday && (st === 'todo' || st === 'partial') ? 'hôm nay' : STATUS[st];
            const wd = WEEKDAY_SHORT[(fromISO(d).getDay() + 6) % 7];
            return (
              <button
                key={d} type="button" disabled={!s} onClick={() => s && setOpen(s)}
                className={`row a-${p.area} ${s ? '' : '!cursor-default'}`}
                aria-label={`${wd} ${dayMonth(d)}: ${p.name}${label ? `, ${label}` : ''}`}
              >
                <span className="w-9 grid text-center leading-tight flex-none">
                  <span className={`meta ${isToday ? '!text-[var(--ink)] font-semibold' : ''}`}>{wd}</span>
                  <span className={`num ${isToday ? 'font-semibold' : ''}`}>{fromISO(d).getDate()}</span>
                </span>
                <span className="bar-mark !self-center h-8" style={{ opacity: st === 'rest' ? 0.5 : 1 }} />
                <span className="grid flex-1 min-w-0">
                  <span className="truncate">{p.name}{log?.override ? <span className="meta"> · tập bù</span> : ''}</span>
                  {log?.cardio && <span className="meta num">{log.cardio.kind} · {log.cardio.minutes} phút</span>}
                </span>
                {st === 'done' ? <span className="text-[var(--area)]" aria-hidden="true"><Icon name="check" size={20} /></span>
                  : label ? <span className={`meta ${isToday ? '!text-[var(--primary-text)] font-semibold' : ''}`}>{label}</span> : null}
              </button>
            );
          })}
        </section>

        <div className="grid gap-6">
          <section className="section">
            <h2 className="section-h">{week === current ? 'Tuần này' : `Tổng kết tuần ${week}`}</h2>
            <WeekSummaryView summary={weekSummary(mon, days, sessions)} />
          </section>
          <section className="section" aria-label="Cả kế hoạch">
            <h2 className="section-h">26 tuần</h2>
            <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5">
              {Array.from({ length: PLAN_WEEKS }, (_, i) => i + 1).map((w) => {
                const p = weekSummary(addDays(startMon, (w - 1) * 7), days, sessions).progress;
                const level = p.done / p.planned;
                return (
                  <button
                    key={w} type="button" onClick={() => setWeek(w)}
                    aria-label={`Tuần ${w}: ${p.done}/${p.planned} buổi`} aria-current={w === week ? 'true' : undefined}
                    className="aspect-square rounded-md border-0 cursor-pointer grid place-items-center text-[11px] font-semibold num"
                    style={{
                      background: level > 0 ? `color-mix(in srgb, var(--primary) ${Math.round(20 + level * 80)}%, var(--soft))` : 'var(--soft)',
                      color: level > 0.6 ? 'var(--on-primary)' : 'var(--muted)',
                      outline: w === week ? '2px solid var(--ink)' : 'none', outlineOffset: 1,
                    }}
                  >{w}</button>
                );
              })}
            </div>
            <p className="meta">Đậm hơn là tập nhiều buổi hơn. Tuần 8 và 16 là tuần nhẹ.</p>
          </section>
        </div>
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `${DAY_PLANS[open.type].name} · ${dayMonth(open.date)}` : ''}>
        {open && (
          <>
            <div className="list">
              {open.order.filter((e) => open.sets[e]?.length).map((e) => (
                <div key={e} className="row justify-between flex-wrap !min-h-12">
                  <span>{EXERCISES[e].name}</span>
                  <span className="meta num">{open.sets[e].map((s) => (s.w ? `${fmt(s.w)}×${s.r}` : `${s.r}`)).join(' · ')}</span>
                </div>
              ))}
            </div>
            {open.pbs?.length ? <p className="meta">Kỷ lục: {open.pbs.join(', ')}</p> : null}
          </>
        )}
      </Sheet>
    </div>
  );
}
