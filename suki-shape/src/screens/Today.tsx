import { useMemo, useState } from 'react';
import { ACCESSORY_FROM_WEEK, BASELINE, CARDIO_KINDS, EXERCISES, PROTEIN_CHIPS, TARGETS, type ProteinChip } from '../plan';
import { updateDay, updateSettings, type DayLog } from '../db';
import type { AppData } from '../data';
import { addDays, dayMonth, fmtNum, mondayOf, WEEKDAY_LONG, weekday, type ISODate } from '../lib/date';
import { dayPlan, dueInBody, dueMeasurement, duePhoto, FREE_MEAL_AT, isCardio, isDeload, isStrength, moveOffer, plannedType, typeFor, weekOf, weekProgress } from '../lib/schedule';
import { proteinOf, weekSummary } from '../lib/stats';
import { startSession, exerciseOrder } from '../lib/workout';
import { Bar, Icon, Ring, Stepper, Switch, useLongPress, useToast } from '../components/ui';
import { ChipSheet, InBodySheet, MeasureSheet, NutritionSheet, PhotoSheet } from '../components/sheets';
import { WeekSummaryCard } from './Calendar';

interface Props { data: AppData; todayISO: ISODate; go: (r: string) => void; openSettings: () => void }

export default function Today({ data, todayISO, go, openSettings }: Props) {
  const { settings, days, sessions } = data;
  const week = weekOf(settings.startDate, todayISO);
  const day = days.get(todayISO);
  const [sheet, setSheet] = useState<null | 'nutrition' | 'measure' | 'inbody' | 'photo'>(null);
  const dismissed = (k: string) => settings.dismissed[k] === todayISO;
  const dismiss = (k: string) => updateSettings((s) => { s.dismissed = { ...s.dismissed, [k]: todayISO }; });
  const notStarted = todayISO < settings.startDate;

  const prompts: { key: string; area: string; icon: string; title: string; body: string; open: () => void }[] = [];
  if (!notStarted) {
    if (dueInBody(settings.startDate, todayISO, data.inbody) && !dismissed('inbody'))
      prompts.push({ key: 'inbody', area: 'upper', icon: 'progress', title: `Tuần ${week}: đo InBody`, body: 'Xem cơ và mỡ thay đổi thế nào so với lúc bắt đầu.', open: () => setSheet('inbody') });
    if (dueMeasurement(todayISO, data.measurements.at(-1)?.date) && !dismissed('measure'))
      prompts.push({ key: 'measure', area: 'legs', icon: 'ruler', title: data.measurements.length ? 'Đến hẹn đo vòng' : 'Đo vòng lần đầu', body: 'Eo, mông, đùi. Một phút thôi.', open: () => setSheet('measure') });
    if (duePhoto(todayISO, data.lastPhoto) && !dismissed('photo'))
      prompts.push({ key: 'photo', area: 'upper', icon: 'camera', title: data.lastPhoto ? 'Đến hẹn chụp ảnh' : 'Chụp ảnh lần đầu', body: 'Trước, nghiêng, sau. Ảnh nói thật hơn cân.', open: () => setSheet('photo') });
  }

  return (
    <div className="grid gap-5">
      <header className="flex items-center justify-between gap-3">
        <div className="grid">
          <p className="meta num">{WEEKDAY_LONG[weekday(todayISO)]}, {dayMonth(todayISO)}</p>
          <h1 className="t-heading">{notStarted ? 'Sắp bắt đầu' : `Tuần ${Math.min(week, 26)}`}<span className="muted text-xl font-semibold">{notStarted ? '' : '/26'}</span></h1>
        </div>
        <button type="button" className="btn btn-soft !px-0 !w-12 !h-12" aria-label="Cài đặt" onClick={openSettings}><Icon name="gear" /></button>
      </header>

      <div className="grid gap-5 md:grid-cols-2 md:items-start">
        <div className="grid gap-5">
          <TodayJar data={data} todayISO={todayISO} week={week} day={day} go={go} />
          <WeekStrip data={data} todayISO={todayISO} go={go} />
          {prompts.map((p) => (
            <div key={p.key} className={`card flex items-center gap-4 a-${p.area}`}>
              <span className="grid place-items-center w-12 h-12 rounded-full flex-none" style={{ background: 'var(--area)', color: 'var(--on-candy)' }}><Icon name={p.icon} /></span>
              <div className="grid min-w-0 flex-1">
                <span className="label">{p.title}</span>
                <span className="meta">{p.body}</span>
              </div>
              <div className="flex flex-col gap-1 items-end">
                <button type="button" className="btn !min-h-10 !px-4" onClick={p.open}>Mở</button>
                <button type="button" className="btn btn-ghost !min-h-8 !py-0 meta" onClick={() => dismiss(p.key)}>Để mai</button>
              </div>
            </div>
          ))}
          {weekday(todayISO) === 6 && !notStarted && (
            <WeekSummaryCard summary={weekSummary(mondayOf(todayISO), days, sessions)} title="Tổng kết tuần" />
          )}
        </div>
        <CheckIn data={data} todayISO={todayISO} day={day} openNutrition={() => setSheet('nutrition')} />
      </div>

      <NutritionSheet open={sheet === 'nutrition'} onClose={() => setSheet(null)} />
      <MeasureSheet open={sheet === 'measure'} onClose={() => setSheet(null)} date={todayISO} last={data.measurements.at(-1)} />
      <InBodySheet open={sheet === 'inbody'} onClose={() => setSheet(null)} date={todayISO} last={data.inbody.at(-1)} />
      <PhotoSheet open={sheet === 'photo'} onClose={() => setSheet(null)} date={todayISO} />
    </div>
  );
}

// ---------- Today's task: the candy jar ----------

function TodayJar({ data, todayISO, week, day, go }: { data: AppData; todayISO: ISODate; week: number; day?: DayLog; go: (r: string) => void }) {
  const { settings, days, sessions } = data;
  const toast = useToast();
  const type = typeFor(todayISO, day);
  const plan = dayPlan(type);
  const deload = isDeload(week);
  const todays = sessions.filter((s) => s.date === todayISO && s.type === type);
  const finished = todays.find((s) => s.finishedAt);
  const active = todays.find((s) => !s.finishedAt);
  const offer = moveOffer(todayISO, days, sessions);
  const lowSleep = day?.sleepH != null && day.sleepH < TARGETS.sleepMinH;
  const [light, setLight] = useState(false);
  const blobs = (
    <>
      <span className="jar-blob" style={{ width: 160, height: 160, right: -40, top: 30 }} />
      <span className="jar-blob" style={{ width: 70, height: 70, right: 90, top: 120 }} />
    </>
  );

  const start = async () => {
    if (active) return go(`tap/${active.id}`);
    const id = await startSession(todayISO, type, week, settings, light);
    go(`tap/${id}`);
  };

  const logCardio = async (kind: string, minutes: number) => {
    const prev = day?.cardio;
    await updateDay(todayISO, (d) => { d.cardio = { kind, minutes, at: Date.now() }; });
    toast({ text: `${kind} ${minutes} phút, xong!`, area: 'cardio', undo: () => updateDay(todayISO, (d) => { d.cardio = prev; }) });
  };

  if (todayISO < settings.startDate) {
    return (
      <section className="jar a-rest" aria-label="Hôm nay">
        <div className="jar-lid" />{blobs}
        <div className="p-6 grid gap-2">
          <p className="label">Kế hoạch bắt đầu</p>
          <h2 className="t-display">{WEEKDAY_LONG[weekday(settings.startDate)]}, {dayMonth(settings.startDate)}</h2>
          <p>Nghỉ ngơi, ăn đủ đạm, ngủ sớm. Đến ngày là app tự bày bài cho bạn.</p>
        </div>
      </section>
    );
  }

  if (isStrength(type)) {
    const order = exerciseOrder(type, week, settings);
    const totalSets = finished ? Object.values(finished.sets).reduce((n, s) => n + s.length, 0) : 0;
    const acc = plan.accessory ? EXERCISES[settings.swaps[plan.accessory] ?? plan.accessory] : null;
    return (
      <section className={`jar a-${plan.area}`} aria-label="Bài tập hôm nay">
        <div className="jar-lid" />{blobs}
        <div className="p-6 pt-5 grid gap-4">
          <div className="grid gap-1">
            <p className="label">{finished ? 'Hôm nay xong rồi' : day?.override ? 'Tập bù hôm nay' : 'Hôm nay tập'}</p>
            <h2 className="t-display">{plan.name}</h2>
          </div>
          {finished ? (
            <>
              <p className="label num">{totalSets} hiệp{finished.pbs?.length ? ` · ${finished.pbs.length} kỷ lục mới` : ''}. Giỏi lắm!</p>
              {plan.cardio && <CardioAddon done={!!day?.cardio} label={plan.cardio.label} onDone={() => logCardio('Đi bộ dốc', plan.cardio?.minutes ?? 15)} />}
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="tag tag-glass num">{order.length} bài</span>
                <span className="tag tag-glass num">~{order.length * 11 + (plan.cardio?.minutes ?? 0)} phút</span>
                {deload && <span className="tag tag-glass">Tuần nhẹ: 2 hiệp/bài</span>}
              </div>
              <ol className="m-0 p-0 list-none grid gap-1">
                {order.map((id, i) => (
                  <li key={id} className="flex gap-2"><span className="num opacity-70 w-5">{i + 1}.</span>{EXERCISES[id].name}</li>
                ))}
              </ol>
              {(lowSleep || light) && !active && (
                <div className="rounded-2xl bg-white/55 px-4 py-2">
                  <Switch checked={light} onChange={setLight} label="Tập nhẹ hôm nay" hint="Ngủ ít thì bớt 1 hiệp mỗi bài, giữ tạ cũ" />
                </div>
              )}
              {week >= ACCESSORY_FROM_WEEK && acc && !active && (
                <div className="rounded-2xl bg-white/55 px-4 py-2">
                  <Switch checked={settings.accessories} onChange={(v) => updateSettings((s) => { s.accessories = v; })} label={`Thêm bài phụ: ${acc.name}`} />
                </div>
              )}
              <button type="button" className="btn btn-lg btn-block" onClick={start}>
                <Icon name="play" /> {active ? 'Tập tiếp' : 'Bắt đầu tập'}
              </button>
              {plan.cardio && <CardioAddon done={!!day?.cardio} label={plan.cardio.label} onDone={() => logCardio('Đi bộ dốc', plan.cardio?.minutes ?? 15)} />}
              {day?.override && !active && (
                <button type="button" className="btn btn-ghost !text-[var(--on-candy)] justify-self-start" onClick={() => updateDay(todayISO, (d) => { delete d.override; })}>
                  Thôi, quay lại {dayPlan(plannedType(todayISO)).name.toLowerCase()}
                </button>
              )}
            </>
          )}
        </div>
      </section>
    );
  }

  if (isCardio(type)) {
    return (
      <section className="jar a-cardio" aria-label="Cardio hôm nay">
        <div className="jar-lid" />{blobs}
        <div className="p-6 pt-5 grid gap-4">
          <div className="grid gap-1">
            <p className="label">{day?.cardio ? 'Hôm nay xong rồi' : 'Hôm nay vận động'}</p>
            <h2 className="t-display">{plan.name}</h2>
            {!day?.cardio && <p>{plan.cardio?.label}</p>}
          </div>
          {day?.cardio ? (
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <p className="label num">{day.cardio.kind} · {day.cardio.minutes} phút ✓</p>
              <button type="button" className="btn btn-soft" onClick={() => updateDay(todayISO, (d) => { delete d.cardio; })}>Sửa</button>
            </div>
          ) : (
            <CardioLogger kinds={plan.cardio?.kinds ?? CARDIO_KINDS} minutes={plan.cardio?.minutes ?? 30} onDone={logCardio} />
          )}
          {offer && (
            <div className="rounded-2xl bg-white/55 p-4 grid gap-3">
              <p><b>{dayPlan(offer).name}</b> tuần này chưa tập. Muốn tập bù hôm nay không? Không thì thôi, không sao hết.</p>
              <button type="button" className="btn a-legs justify-self-start" onClick={() => updateDay(todayISO, (d) => { d.override = offer; })}>Đổi sang {dayPlan(offer).name}</button>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="jar a-rest" aria-label="Hôm nay nghỉ">
      <div className="jar-lid" />{blobs}
      <div className="p-6 pt-5 grid gap-2">
        <p className="label">Hôm nay</p>
        <h2 className="t-display">Nghỉ hẳn</h2>
        <p>Cơ lớn lên lúc nghỉ. Đi dạo nhẹ thì được, còn lại cứ thảnh thơi nha.</p>
      </div>
    </section>
  );
}

function CardioAddon({ done, label, onDone }: { done: boolean; label: string; onDone: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/55 pl-4 pr-2 py-2">
      <span className="label">{done ? `${label} ✓` : `Sau đó: ${label}`}</span>
      {!done && <button type="button" className="btn btn-soft !min-h-11" onClick={onDone}>Xong</button>}
    </div>
  );
}

function CardioLogger({ kinds, minutes, onDone }: { kinds: string[]; minutes: number; onDone: (k: string, m: number) => void }) {
  const [kind, setKind] = useState(kinds[0]);
  const [min, setMin] = useState(minutes);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Môn">
        {kinds.map((k) => <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <Stepper label="phút" value={min} step={5} min={5} max={120} unit="phút" digits={0} onChange={setMin} />
        <button type="button" className="btn btn-lg flex-1" onClick={() => onDone(kind, min)}><Icon name="check" /> Xong</button>
      </div>
    </div>
  );
}

// ---------- Week strip: progress toward the free meal ----------

function WeekStrip({ data, todayISO, go }: { data: AppData; todayISO: ISODate; go: (r: string) => void }) {
  const p = weekProgress(mondayOf(todayISO), data.days, data.sessions);
  const left = Math.max(0, FREE_MEAL_AT - p.done);
  return (
    <button type="button" className="card a-legs text-left grid gap-3 cursor-pointer border-0 w-full" onClick={() => go('lich')} aria-label={`Tuần này ${p.done} trên ${p.planned} buổi. Xem lịch`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="label">Tuần này</span>
        <span className="t-title num">{p.done}<span className="meta">/{p.planned} buổi</span></span>
      </div>
      <Bar value={p.done} max={p.planned} label="Buổi tập tuần này" />
      <span className="meta">{left === 0 ? 'Bữa tự do tuần này đã mở. Ăn món mình thích, không cần áy náy 🍰' : `Còn ${left} buổi là mở bữa tự do cuối tuần.`}</span>
    </button>
  );
}

// ---------- Daily check-in ----------

function CheckIn({ data, todayISO, day, openNutrition }: { data: AppData; todayISO: ISODate; day?: DayLog; openNutrition: () => void }) {
  const { settings, days } = data;
  const toast = useToast();
  const [chipEdit, setChipEdit] = useState<{ id?: string; label: string; g: number } | null>(null);
  const protein = proteinOf(day);
  const water = day?.waterMl ?? 0;
  const lastOf = <K extends keyof DayLog>(k: K): DayLog[K] | undefined => {
    for (let i = 1; i <= 30; i++) {
      const v = days.get(addDays(todayISO, -i))?.[k];
      if (v != null) return v;
    }
    return undefined;
  };
  const lastWeight = useMemo(() => {
    const ws = [...days.values()].filter((d) => d.weight != null && d.date < todayISO).sort((a, b) => b.date.localeCompare(a.date));
    return ws[0]?.weight ?? BASELINE.weight;
  }, [days, todayISO]);

  const chips: ProteinChip[] = [
    ...PROTEIN_CHIPS.map((c) => ({ ...c, g: settings.chipGrams[c.id] ?? c.g })),
    ...settings.customChips,
  ];
  const addProtein = async (c: ProteinChip) => {
    const at = Date.now();
    await updateDay(todayISO, (d) => { d.protein.push({ label: c.label, g: c.g, at }); });
    toast({ text: `+${c.g} g đạm · ${c.label}`, area: 'protein', undo: () => updateDay(todayISO, (d) => { d.protein = d.protein.filter((p) => p.at !== at); }) });
  };
  const addWater = async (ml: number) => {
    await updateDay(todayISO, (d) => { d.waterMl = Math.max(0, d.waterMl + ml); });
  };
  const sleepSeed = (lastOf('sleepH') as number | undefined) ?? TARGETS.sleepH;
  const stepsSeed = (lastOf('steps') as number | undefined) ?? 6000;
  const noSugar = !!day?.noSugar;

  return (
    <section className="card grid gap-5" aria-label="Ghi nhanh hôm nay">
      <div className="flex items-center justify-between gap-3">
        <h2 className="t-title">Ghi nhanh</h2>
        <button type="button" className="btn btn-ghost meta !underline" onClick={openNutrition}>Ăn bao nhiêu là đủ?</button>
      </div>

      {/* Protein */}
      <div className="a-protein grid gap-3">
        <div className="flex items-center gap-4">
          <Ring value={protein} goal={TARGETS.proteinMin} size={112} stroke={12} label={`Đạm ${protein} trên ${TARGETS.proteinMin} gam`}>
            <span className="t-title num leading-none">{protein}</span>
            <span className="meta">/{TARGETS.proteinMin}–{TARGETS.proteinMax} g</span>
          </Ring>
          <div className="grid gap-1 min-w-0">
            <span className="label">Đạm</span>
            <span className="meta">
              {protein >= TARGETS.proteinMin ? 'Đủ đạm rồi, tuyệt!' : `Còn ${TARGETS.proteinMin - protein} g. Chạm món vừa ăn.`}
            </span>
            {day?.protein.length ? <span className="meta truncate">{day.protein.map((p) => p.label).join(', ')}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Thêm đạm">
          {chips.map((c) => (
            <ProteinChipButton key={c.id} chip={c} onTap={() => addProtein(c)} onLong={() => setChipEdit(c)} />
          ))}
          <button type="button" className="chip" onClick={() => setChipEdit({ label: '', g: 10 })}><Icon name="plus" size={18} /> Món khác</button>
        </div>
        <p className="meta">Giữ lâu một món để sửa số gam.</p>
      </div>

      {/* Water */}
      <div className="a-cardio grid gap-2">
        <div className="flex items-center justify-between gap-3">
          <span className="label">Nước</span>
          <span className="meta num"><b className="text-[var(--ink)] text-base">{fmtNum(water / 1000, 2)}</b> / {fmtNum(TARGETS.waterMl / 1000, 2)} lít</span>
        </div>
        <Bar value={water} max={TARGETS.waterMl} label="Nước hôm nay" />
        <div className="flex gap-2">
          <button type="button" className="btn btn-quiet !w-12 !px-0" aria-label="Bớt 250 ml" disabled={!water} onClick={() => addWater(-TARGETS.waterStep)}>−</button>
          <button type="button" className="btn flex-1" onClick={() => addWater(TARGETS.waterStep)}>+ 1 ly 250 ml</button>
        </div>
      </div>

      {/* Sleep */}
      <div className="a-rest flex items-center justify-between gap-3 flex-wrap">
        <div className="grid">
          <span className="label">Ngủ đêm qua</span>
          <span className="meta">Mục tiêu {TARGETS.sleepH} tiếng · lên giường {TARGETS.bedtime}</span>
        </div>
        {day?.sleepH == null ? (
          <div className="flex gap-2 items-center">
            <button type="button" className="btn btn-quiet" onClick={() => updateDay(todayISO, (d) => { d.sleepH = sleepSeed; })}>{fmtNum(sleepSeed)} tiếng</button>
            <button type="button" className="btn btn-ghost meta" onClick={() => updateDay(todayISO, (d) => { d.sleepH = sleepSeed - 0.5; })}>khác</button>
          </div>
        ) : (
          <Stepper label="giờ ngủ" value={day.sleepH} step={0.5} min={0} max={14} unit="tiếng" onChange={(v) => updateDay(todayISO, (d) => { d.sleepH = v; })} />
        )}
      </div>

      {/* Steps */}
      <div className="a-cardio flex items-center justify-between gap-3 flex-wrap">
        <div className="grid">
          <span className="label">Bước chân</span>
          <span className="meta num">Mục tiêu {TARGETS.steps.toLocaleString('vi-VN')}{day?.steps != null && day.steps >= TARGETS.steps ? ' ✓' : ''}</span>
        </div>
        <Stepper label="bước chân" value={day?.steps ?? null} seed={stepsSeed} step={500} min={0} max={60000} digits={0} typable placeholder="chưa ghi"
          onChange={(v) => updateDay(todayISO, (d) => { d.steps = v; })} />
      </div>

      {/* No sugary drinks */}
      <div className="a-cardio">
        <Switch checked={noSugar} onChange={(v) => updateDay(todayISO, (d) => { d.noSugar = v; })} label="Không trà sữa, nước ngọt" hint="hôm nay" />
      </div>

      {/* Weight (optional) */}
      <div className="a-upper flex items-center justify-between gap-3 flex-wrap">
        <div className="grid">
          <span className="label">Cân nặng <span className="meta">(tuỳ chọn)</span></span>
          <span className="meta">Lên xuống mỗi ngày là do nước. Xem trung bình 7 ngày ở Tiến độ.</span>
        </div>
        <Stepper label="cân nặng" value={day?.weight ?? null} seed={lastWeight} step={0.1} min={30} max={150} unit="kg" typable placeholder="chưa cân"
          onChange={(v) => updateDay(todayISO, (d) => { d.weight = v; })} />
      </div>

      <ChipSheet
        open={!!chipEdit} onClose={() => setChipEdit(null)} chip={chipEdit}
        onSave={(label, g) => {
          const id = chipEdit?.id;
          updateSettings((s) => {
            if (!id) s.customChips = [...s.customChips, { id: `c${Date.now()}`, label, g }];
            else if (id.startsWith('c')) s.customChips = s.customChips.map((c) => (c.id === id ? { ...c, label, g } : c));
            else s.chipGrams = { ...s.chipGrams, [id]: g };
          });
          if (!id) addProtein({ id: 'new', label, g });
        }}
        onDelete={chipEdit?.id?.startsWith('c') ? () => updateSettings((s) => { s.customChips = s.customChips.filter((c) => c.id !== chipEdit?.id); }) : undefined}
      />
    </section>
  );
}

function ProteinChipButton({ chip, onTap, onLong }: { chip: ProteinChip; onTap: () => void; onLong: () => void }) {
  const handlers = useLongPress(onLong, onTap);
  return (
    <button type="button" className="chip" {...handlers} aria-label={`${chip.label}, ${chip.g} gam đạm. Giữ lâu để sửa`}>
      {chip.label} <small className="num">{chip.g} g</small>
    </button>
  );
}
