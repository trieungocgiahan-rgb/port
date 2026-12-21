import { useState } from 'react';
import { ACCESSORY_FROM_WEEK, CARDIO_KINDS, EXERCISES, TARGETS } from '../plan';
import type { DayLog } from '../db';
import { useStore, type AppData } from '../store';
import { addDays, dayMonth, fmtNum, mondayOf, WEEKDAY_LONG, WEEKDAY_SHORT, weekDates, weekday, type ISODate } from '../lib/date';
import { dayPlan, dayStatus, FREE_MEAL_AT, isCardio, isDeload, isStrength, moveOffer, plannedType, typeFor, weekOf, weekProgress } from '../lib/schedule';
import { proteinOf } from '../lib/stats';
import { exerciseOrder, newSession } from '../lib/workout';
import { Icon, Ring, Stepper, Switch, useToast } from '../components/ui';
import {
  FoodSheet, InBodySheet, MeasureSheet, NumberSheet, PhotoSheet, ProteinChipButton, SummarySheet, TasksSheet,
  topChips, useAddProtein, weekTasks, type NumberSpec, type TaskKind,
} from '../components/sheets';

interface Props { data: AppData; todayISO: ISODate; openWorkout: (id: number) => void; openCalendar: () => void; openSettings: () => void }

export default function Today({ data, todayISO, openWorkout, openCalendar, openSettings }: Props) {
  const { settings } = data;
  const week = weekOf(settings.startDate, todayISO);
  const notStarted = todayISO < settings.startDate;
  const [sheet, setSheet] = useState<null | 'tasks' | TaskKind>(null);
  const tasks = weekTasks(data, todayISO);

  return (
    <div className="grid gap-6">
      <header className="flex items-center justify-between gap-3">
        <div className="grid">
          <p className="meta num">{WEEKDAY_LONG[weekday(todayISO)]}, {dayMonth(todayISO)}</p>
          <h1 className="num">{notStarted ? 'Sắp bắt đầu' : `Tuần ${Math.min(week, 26)}/26`}{isDeload(week) && !notStarted ? <span className="meta font-normal"> · tuần nhẹ</span> : null}</h1>
        </div>
        <button type="button" className="btn btn-plain btn-icon" aria-label="Cài đặt" onClick={openSettings}><Icon name="gear" size={22} /></button>
      </header>

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        <div className="grid gap-6">
          <SessionCard data={data} todayISO={todayISO} week={week} openWorkout={openWorkout} />
          {tasks.length > 0 && (
            <button type="button" className="list row !px-4 text-left" onClick={() => setSheet('tasks')}>
              <span className="whitespace-nowrap">{tasks.length} việc tuần này</span>
              <span className="meta truncate flex-1 text-right hidden min-[480px]:block">{tasks.map((t) => t.title).join(', ')}</span>
              <span className="flex-1 min-[480px]:hidden" />
              <span className="muted"><Icon name="chevron" size={20} /></span>
            </button>
          )}
          {!notStarted && <WeekDots data={data} todayISO={todayISO} onOpen={openCalendar} />}
        </div>
        {!notStarted && <QuickLog data={data} todayISO={todayISO} />}
      </div>

      <TasksSheet open={sheet === 'tasks'} onClose={() => setSheet(null)} data={data} todayISO={todayISO} pick={(k) => setSheet(k)} />
      <MeasureSheet open={sheet === 'measure'} onClose={() => setSheet(null)} date={todayISO} last={data.measurements.at(-1)} />
      <InBodySheet open={sheet === 'inbody'} onClose={() => setSheet(null)} date={todayISO} last={data.inbody.at(-1)} />
      <PhotoSheet open={sheet === 'photo'} onClose={() => setSheet(null)} date={todayISO} />
      <SummarySheet open={sheet === 'summary'} onClose={() => setSheet(null)} data={data} todayISO={todayISO} />
    </div>
  );
}

// ---------- Today's session ----------

function SessionCard({ data, todayISO, week, openWorkout }: { data: AppData; todayISO: ISODate; week: number; openWorkout: (id: number) => void }) {
  const { actions } = useStore();
  const toast = useToast();
  const { settings, days, sessions } = data;
  const day = days.get(todayISO);
  const type = typeFor(todayISO, day);
  const plan = dayPlan(type);
  const deload = isDeload(week);
  const todays = sessions.filter((s) => s.date === todayISO && s.type === type);
  const finished = todays.find((s) => s.finishedAt);
  const active = todays.find((s) => !s.finishedAt);
  const lowSleep = day?.sleepH != null && day.sleepH < TARGETS.sleepMinH;
  const [light, setLight] = useState(false);

  const logCardio = (kind: string, minutes: number) => {
    const prev = day?.cardio;
    actions.patchDay(todayISO, (d) => { d.cardio = { kind, minutes, at: Date.now() }; });
    toast({ text: `Đã ghi ${kind.toLowerCase()} ${minutes} phút`, undo: () => actions.patchDay(todayISO, (d) => { d.cardio = prev; }) });
  };

  const head = (kicker: string, title: string, sub?: string) => (
    <div className="flex gap-3">
      <span className="bar-mark" aria-hidden="true" />
      <div className="grid gap-0.5 min-w-0">
        <span className="meta">{kicker}</span>
        <h2>{title}</h2>
        {sub && <span className="meta num">{sub}</span>}
      </div>
    </div>
  );

  if (todayISO < settings.startDate) {
    return (
      <section className="card grid gap-3 a-rest" aria-label="Hôm nay">
        {head('Kế hoạch bắt đầu', `${WEEKDAY_LONG[weekday(settings.startDate)]}, ${dayMonth(settings.startDate)}`)}
        <p className="meta">Trước đó: ăn đủ đạm, ngủ trước {TARGETS.bedtime}.</p>
      </section>
    );
  }

  if (isStrength(type)) {
    const order = exerciseOrder(type, week, settings);
    const acc = plan.accessory ? EXERCISES[settings.swaps[plan.accessory] ?? plan.accessory] : null;
    const start = () => {
      if (active) return openWorkout(active.id as number);
      const s = newSession(todayISO, type, week, settings, light);
      actions.addSession(s);
      openWorkout(s.id as number);
    };
    if (finished) {
      const sets = Object.values(finished.sets).reduce((n, s) => n + s.length, 0);
      return (
        <section className={`card grid gap-3 a-${plan.area}`} aria-label="Bài tập hôm nay">
          {head('Đã xong hôm nay', plan.name, `${sets} hiệp${finished.pbs?.length ? ` · ${finished.pbs.length} kỷ lục mới` : ''}`)}
          {plan.cardio && <CardioAddon done={!!day?.cardio} label={plan.cardio.label} onDone={() => logCardio('Đi bộ dốc', plan.cardio?.minutes ?? 15)} />}
        </section>
      );
    }
    return (
      <section className={`card grid gap-4 a-${plan.area}`} aria-label="Bài tập hôm nay">
        {head(day?.override ? 'Tập bù hôm nay' : 'Hôm nay', plan.name,
          `${order.length} bài · ~${order.length * 11 + (plan.cardio?.minutes ?? 0)} phút${deload ? ' · 2 hiệp mỗi bài' : ''}`)}
        <p className="meta">{order.map((id) => EXERCISES[id].name).join(' · ')}</p>
        {((lowSleep || light) && !active) || (week >= ACCESSORY_FROM_WEEK && acc && !active) ? (
          <div className="grid -my-1">
            {(lowSleep || light) && !active && (
              <Switch checked={light} onChange={setLight} label="Tập nhẹ hôm nay" hint="Bớt 1 hiệp mỗi bài, giữ mức tạ" />
            )}
            {week >= ACCESSORY_FROM_WEEK && acc && !active && (
              <Switch checked={settings.accessories} onChange={(v) => actions.patchSettings((s) => { s.accessories = v; })} label={`Thêm bài phụ: ${acc.name}`} />
            )}
          </div>
        ) : null}
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={start}>
          <Icon name="play" size={20} /> {active ? 'Tập tiếp' : 'Bắt đầu tập'}
        </button>
        {plan.cardio && <CardioAddon done={!!day?.cardio} label={plan.cardio.label} onDone={() => logCardio('Đi bộ dốc', plan.cardio?.minutes ?? 15)} />}
        {day?.override && !active && (
          <button type="button" className="btn btn-text justify-self-start" onClick={() => actions.patchDay(todayISO, (d) => { delete d.override; })}>
            Quay lại {dayPlan(plannedType(todayISO)).name.toLowerCase()}
          </button>
        )}
      </section>
    );
  }

  if (isCardio(type)) {
    const offer = moveOffer(todayISO, days, sessions);
    return (
      <section className="card grid gap-4 a-cardio" aria-label="Cardio hôm nay">
        {day?.cardio ? (
          <>
            {head('Đã xong hôm nay', plan.name, `${day.cardio.kind} · ${day.cardio.minutes} phút`)}
            <button type="button" className="btn btn-text justify-self-start" onClick={() => actions.patchDay(todayISO, (d) => { delete d.cardio; })}>Sửa</button>
          </>
        ) : (
          <>
            {head('Hôm nay', plan.name, plan.cardio?.label)}
            <CardioLogger kinds={plan.cardio?.kinds ?? CARDIO_KINDS} minutes={plan.cardio?.minutes ?? 30} onDone={logCardio} />
          </>
        )}
        {offer && (
          <div className="grid gap-1 border-t border-[var(--line)] pt-3">
            <p className="meta">{dayPlan(offer).name} tuần này chưa tập. Có thể tập bù hôm nay thay cho cardio.</p>
            <button type="button" className="btn btn-text justify-self-start !px-0" onClick={() => actions.patchDay(todayISO, (d) => { d.override = offer; })}>
              Đổi sang {dayPlan(offer).name}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="card grid gap-3 a-rest" aria-label="Hôm nay nghỉ">
      {head('Hôm nay', 'Nghỉ hẳn')}
      <p className="meta">Đi dạo nhẹ thì được. Ngủ trước {TARGETS.bedtime}.</p>
    </section>
  );
}

function CardioAddon({ done, label, onDone }: { done: boolean; label: string; onDone: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
      <span>{done ? <>{label} <span className="meta">· đã xong</span></> : <><span className="meta">Sau đó:</span> {label}</>}</span>
      {!done && <button type="button" className="btn !min-h-10 !px-4" onClick={onDone}>Xong</button>}
    </div>
  );
}

function CardioLogger({ kinds, minutes, onDone }: { kinds: string[]; minutes: number; onDone: (k: string, m: number) => void }) {
  const [kind, setKind] = useState(kinds[0]);
  const [min, setMin] = useState(minutes);
  return (
    <div className="grid gap-3">
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Môn">
          {kinds.map((k) => <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
        </div>
      )}
      <div className="flex items-center gap-3 flex-wrap">
        <Stepper label="phút" value={min} step={5} min={5} max={120} unit="phút" digits={0} onChange={setMin} />
        <button type="button" className="btn btn-primary btn-lg flex-1" onClick={() => onDone(kind, min)}><Icon name="check" size={20} /> Ghi xong</button>
      </div>
    </div>
  );
}

// ---------- Week: 7 dots, planned vs done ----------

function WeekDots({ data, todayISO, onOpen }: { data: AppData; todayISO: ISODate; onOpen: () => void }) {
  const mon = mondayOf(todayISO);
  const p = weekProgress(mon, data.days, data.sessions);
  const left = Math.max(0, FREE_MEAL_AT - p.done);
  return (
    <section className="section" aria-label="Tuần này">
      <div className="section-h">
        <span>Tuần này</span>
        <span className="num">{p.done}/{p.planned} buổi</span>
      </div>
      <button type="button" className="card grid gap-3 text-left cursor-pointer w-full" onClick={onOpen} aria-label={`Tuần này ${p.done} trên ${p.planned} buổi. Mở lịch`}>
        <ol className="grid grid-cols-7 m-0 p-0 list-none" aria-hidden="true">
          {weekDates(mon).map((d, i) => {
            const day: DayLog | undefined = data.days.get(d);
            const plan = dayPlan(typeFor(d, day));
            const st = dayStatus(d, todayISO, day, data.sessions);
            const isToday = d === todayISO;
            return (
              <li key={d} className={`grid justify-items-center gap-1.5 a-${plan.area}`}>
                <span className={`meta ${isToday ? '!text-[var(--ink)] font-semibold' : ''}`}>{WEEKDAY_SHORT[i]}</span>
                <span
                  className="grid place-items-center w-7 h-7 rounded-full"
                  style={
                    st === 'rest' ? { background: 'transparent' }
                      : st === 'done' ? { background: 'var(--area)', color: '#fff' }
                        : st === 'missed' ? { border: '2px solid var(--line)' }
                          : { border: '2px solid var(--area)', opacity: st === 'partial' || isToday ? 1 : 0.55 }
                  }
                >
                  {st === 'done' ? <Icon name="check" size={16} /> : st === 'rest' ? <span className="w-2 h-0.5 rounded bg-[var(--line)]" /> : null}
                </span>
              </li>
            );
          })}
        </ol>
        <span className="meta">
          {left === 0 ? 'Đã đủ 5 buổi: tuần này có một bữa tự do.' : `Thêm ${left} buổi nữa là có một bữa tự do cuối tuần.`}
        </span>
      </button>
    </section>
  );
}

// ---------- Quick log ----------

function QuickLog({ data, todayISO }: { data: AppData; todayISO: ISODate }) {
  const { actions } = useStore();
  const day = data.days.get(todayISO);
  const add = useAddProtein(todayISO);
  const [food, setFood] = useState(false);
  const [num, setNum] = useState<NumberSpec | null>(null);
  const protein = proteinOf(day);
  const water = day?.waterMl ?? 0;
  const lastOf = (k: 'sleepH' | 'steps'): number | undefined => {
    for (let i = 1; i <= 30; i++) {
      const v = data.days.get(addDays(todayISO, -i))?.[k];
      if (v != null) return v;
    }
    return undefined;
  };
  const setDay = (fn: (d: DayLog) => void) => actions.patchDay(todayISO, fn);

  return (
    <section className="section" aria-label="Ghi nhanh hôm nay">
      <h2 className="section-h">Ghi nhanh</h2>
      <div className="list">
        <div className="grid gap-2 py-3 a-protein">
          <div className="flex items-center gap-3">
            <Ring value={protein} goal={TARGETS.proteinMin} size={44} stroke={5} label={`Đạm ${protein} trên ${TARGETS.proteinMin} gam`} />
            <div className="grid flex-1 min-w-0">
              <span className="label">Đạm</span>
              <span className="meta num">{protein} / {TARGETS.proteinMin}–{TARGETS.proteinMax} g</span>
            </div>
            <button type="button" className="btn !min-h-10 !px-4" onClick={() => setFood(true)}>Thêm</button>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Món hay ăn">
            {topChips(data).map((c) => <ProteinChipButton key={c.id} chip={c} onTap={() => add(c)} />)}
          </div>
        </div>

        <div className="row">
          <div className="grid flex-1">
            <span className="label">Nước</span>
            <span className="meta num">{fmtNum(water / 1000, 2)} / {fmtNum(TARGETS.waterMl / 1000, 2)} lít</span>
          </div>
          <button type="button" className="btn btn-plain btn-icon" aria-label="Bớt 250 ml" disabled={!water} onClick={() => setDay((d) => { d.waterMl = Math.max(0, d.waterMl - TARGETS.waterStep); })}>−</button>
          <button type="button" className="btn btn-plain btn-icon" aria-label="Thêm 250 ml" onClick={() => setDay((d) => { d.waterMl += TARGETS.waterStep; })}>+</button>
        </div>

        <button type="button" className="row" onClick={() => setNum({
          title: 'Ngủ đêm qua', label: 'giờ ngủ', unit: 'tiếng', step: 0.5, min: 0, max: 14, digits: 1,
          value: day?.sleepH, seed: lastOf('sleepH') ?? TARGETS.sleepH, hint: `Mục tiêu ${TARGETS.sleepH} tiếng, lên giường ${TARGETS.bedtime}.`,
          onSave: (v) => setDay((d) => { d.sleepH = v; }),
        })}>
          <span className="label flex-1">Ngủ đêm qua</span>
          <span className={`num ${day?.sleepH == null ? 'meta' : ''}`}>{day?.sleepH == null ? 'Chưa ghi' : `${fmtNum(day.sleepH)} tiếng`}</span>
          <span className="muted"><Icon name="chevron" size={18} /></span>
        </button>

        <button type="button" className="row" onClick={() => setNum({
          title: 'Bước chân hôm nay', label: 'bước chân', unit: '', step: 500, min: 0, max: 60000, digits: 0,
          value: day?.steps, seed: lastOf('steps') ?? 6000, hint: `Mục tiêu ${TARGETS.steps.toLocaleString('vi-VN')} bước.`,
          onSave: (v) => setDay((d) => { d.steps = v; }),
        })}>
          <span className="label flex-1">Bước chân</span>
          <span className={`num ${day?.steps == null ? 'meta' : ''}`}>{day?.steps == null ? 'Chưa ghi' : day.steps.toLocaleString('vi-VN')}</span>
          <span className="muted"><Icon name="chevron" size={18} /></span>
        </button>

        <Switch checked={!!day?.noSugar} onChange={(v) => setDay((d) => { d.noSugar = v; })} label="Không trà sữa, nước ngọt" />
      </div>

      <FoodSheet open={food} onClose={() => setFood(false)} data={data} todayISO={todayISO} />
      <NumberSheet spec={num} onClose={() => setNum(null)} />
    </section>
  );
}
