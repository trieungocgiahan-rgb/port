import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BASELINE, BODY_TARGETS, EXERCISES, MAIN_LIFTS } from '../plan';
import { db, type Photo } from '../db';
import { useStore, type AppData } from '../store';
import { dayMonth, fmtNum, type ISODate } from '../lib/date';
import { movingAverage, strengthSeries } from '../lib/stats';
import { fmt } from '../lib/progression';
import { Icon } from '../components/ui';
import { AddDataSheet, InBodySheet, MeasureSheet, NumberSheet, PhotoSheet, type DataKind, type NumberSpec } from '../components/sheets';

const signed = (n: number, digits = 1) => {
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return r === 0 ? '±0' : `${r > 0 ? '+' : '−'}${fmtNum(Math.abs(r), digits)}`;
};

function useChartColors() {
  const read = () => {
    const s = getComputedStyle(document.documentElement);
    const v = (n: string) => s.getPropertyValue(n).trim();
    return { accent: v('--primary'), raw: v('--chart-raw'), grid: v('--line'), muted: v('--muted'), ink: v('--ink'), card: v('--card') };
  };
  const [c, setC] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setC(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return c;
}
type Colors = ReturnType<typeof useChartColors>;

/** A small line chart: raw points light grey, the main series in the accent colour, an optional dashed target. */
function Chart({ c, data, unit, raw, main, target, mainDots, format }: {
  c: Colors; data: Record<string, unknown>[]; unit: string; raw?: string; main: string; target?: number; mainDots?: boolean;
  format: (v: number, key: string) => string;
}) {
  const tick = { fill: c.muted, fontSize: 12 };
  return (
    <div className="h-48 -ml-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={c.grid} vertical={false} />
          <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: c.grid }} minTickGap={24} padding={{ left: 12, right: 12 }} />
          <YAxis tick={tick} tickLine={false} axisLine={false} width={68} domain={['auto', 'auto']} tickCount={4} padding={{ top: 12, bottom: 20 }}
            tickFormatter={(v: number) => `${fmtNum(v, Number.isInteger(v) ? 0 : 1)} ${unit}`} />
          {target != null && (
            <ReferenceLine y={target} stroke={c.muted} strokeDasharray="4 4" ifOverflow="extendDomain"
              label={{ value: `mục tiêu ${fmtNum(target)} ${unit}`, position: 'insideTopRight', fill: c.muted, fontSize: 12 }} />
          )}
          <Tooltip
            contentStyle={{ background: c.card, border: `1px solid ${c.grid}`, borderRadius: 12, color: c.ink, fontSize: 14, padding: '6px 10px' }}
            labelStyle={{ color: c.muted }} cursor={{ stroke: c.grid }}
            formatter={(v, k) => [format(Number(v), String(k)), '']} separator=""
          />
          {raw && <Line dataKey={raw} stroke="none" dot={{ r: 3, fill: c.raw, stroke: 'none' }} activeDot={{ r: 4 }} isAnimationActive={false} />}
          <Line type="monotone" dataKey={main} stroke={c.accent} strokeWidth={2} connectNulls isAnimationActive={false}
            dot={mainDots ? { r: 3, fill: c.accent, stroke: c.card, strokeWidth: 1 } : false} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartSection({ title, children, label }: { title: string; children: ReactNode; label: string }) {
  return (
    <section className="card grid gap-3" aria-label={label}>
      <h2 className="text-base leading-6 num">{title}</h2>
      {children}
    </section>
  );
}

function Tile({ label, value, unit, delta, target, progress }: { label: string; value: string; unit: string; delta: string; target: string; progress: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <section className="card grid gap-2 !p-4" aria-label={label}>
      <span className="meta">{label}</span>
      <span className="big text-[32px] num">{value}<span className="text-lg"> {unit}</span></span>
      <span className="meta num">{delta}</span>
      <div className="bar" role="progressbar" aria-label={`${label}: ${pct}% chặng đường tới mục tiêu`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <span className="meta num">Mục tiêu {target}</span>
    </section>
  );
}

export default function Progress({ data, todayISO }: { data: AppData; todayISO: ISODate }) {
  const { actions } = useStore();
  const { days, sessions, measurements, inbody } = data;
  const c = useChartColors();
  const [sheet, setSheet] = useState<null | 'add' | DataKind>(null);
  const [num, setNum] = useState<NumberSpec | null>(null);
  const now = inbody.at(-1) ?? BASELINE;
  const since = `từ ${dayMonth(BASELINE.date)}`;
  const smmTarget = BASELINE.smm + BODY_TARGETS.smmGain;

  const weight = useMemo(() => movingAverage([...days.values()]).map((p) => ({ ...p, label: dayMonth(p.date) })), [days]);
  const today = days.get(todayISO);
  const lastWeight = [...days.values()].filter((d) => d.weight != null).sort((a, b) => b.date.localeCompare(a.date))[0]?.weight ?? BASELINE.weight;
  const openWeight = () => setNum({
    title: 'Cân nặng hôm nay', label: 'cân nặng', unit: 'kg', step: 0.1, min: 30, max: 150, digits: 1,
    value: today?.weight, seed: lastWeight, hint: 'Buổi sáng, sau khi đi vệ sinh. Lên xuống mỗi ngày là do nước.',
    onSave: (v) => actions.patchDay(todayISO, (d) => { d.weight = v; }),
  });

  const [part, setPart] = useState<'waist' | 'hip' | 'thigh'>('waist');
  const partName = { waist: 'Vòng eo', hip: 'Vòng mông', thigh: 'Vòng đùi' }[part];
  const meas = measurements.filter((m) => m[part] != null).map((m) => ({ label: dayMonth(m.date), date: m.date, v: m[part] as number }));

  const lifts = MAIN_LIFTS.filter((id) => sessions.some((s) => s.sets[id]?.length));
  const [lift, setLift] = useState<string | null>(null);
  const activeLift = lift && lifts.includes(lift) ? lift : lifts[0];
  const strength = activeLift ? strengthSeries(activeLift, sessions).map((p) => ({ date: p.date, w: p.w, reps: p.r, label: dayMonth(p.date) })) : [];
  const pbfSeries = [BASELINE, ...inbody].map((e) => ({ label: dayMonth(e.date), pbf: e.pbf }));

  const pick = (k: DataKind) => { setSheet(null); if (k === 'weight') openWeight(); else setSheet(k); };

  return (
    <div className="grid gap-6">
      <header className="flex items-center justify-between gap-3">
        <div className="grid">
          <p className="meta">So với InBody {dayMonth(BASELINE.date)}</p>
          <h1>Tiến độ</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setSheet('add')}><Icon name="plus" size={20} /> Thêm số liệu</button>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Tile label="Mỡ cơ thể" value={fmtNum(now.pbf)} unit="%" delta={`${signed(now.pbf - BASELINE.pbf)} điểm ${since}`}
          target={`${BODY_TARGETS.pbfRange[0]}–${BODY_TARGETS.pbfRange[1]}%`} progress={(BASELINE.pbf - now.pbf) / (BASELINE.pbf - BODY_TARGETS.pbf)} />
        <Tile label="Cơ xương" value={fmtNum(now.smm)} unit="kg" delta={`${signed(now.smm - BASELINE.smm)} kg ${since}`}
          target={`${fmtNum(smmTarget)} kg (+${BODY_TARGETS.smmRange[0]}–${BODY_TARGETS.smmRange[1]})`} progress={(now.smm - BASELINE.smm) / BODY_TARGETS.smmGain} />
      </div>

      <div className="grid gap-6 md:grid-cols-2 md:items-start">
        <ChartSection label="Sức mạnh" title={
          strength.length >= 2 && activeLift
            ? `${EXERCISES[activeLift].name} ${fmt(strength[0].w)} → ${fmt(strength.at(-1)!.w)} kg từ ${strength[0].label}`
            : strength[0] && activeLift ? `${EXERCISES[activeLift].name}: tốt nhất ${strength[0].w ? `${fmt(strength[0].w)} kg × ` : ''}${strength[0].reps}` : 'Sức mạnh'
        }>
          {lifts.length > 1 && (
            <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="group" aria-label="Chọn bài">
              {lifts.map((id) => <button key={id} type="button" className="chip flex-none" aria-pressed={id === activeLift} onClick={() => setLift(id)}>{EXERCISES[id].name}</button>)}
            </div>
          )}
          {strength.length >= 2
            ? <Chart c={c} data={strength} unit="kg" main="w" mainDots format={(v) => `${fmt(v)} kg`} />
            : <p className="muted">{lifts.length ? 'Thêm một buổi nữa là có biểu đồ.' : 'Chưa có buổi tập nào.'}</p>}
        </ChartSection>

        <ChartSection label="Cân nặng" title={
          weight.length >= 2 ? `Trung bình 7 ngày ${fmtNum(weight.at(-1)!.avg)} kg, ${signed(weight.at(-1)!.avg - BASELINE.weight)} kg ${since}` : 'Cân nặng'
        }>
          {weight.length >= 2
            ? <Chart c={c} data={weight} unit="kg" raw="weight" main="avg" format={(v, k) => `${fmtNum(v)} kg${k === 'avg' ? ' (TB 7 ngày)' : ''}`} />
            : <p className="muted">Cân vài buổi sáng là có đường trung bình.</p>}
          <button type="button" className="row !min-h-12 border-t border-[var(--line)]" onClick={openWeight}>
            <span className="flex-1">Cân hôm nay</span>
            <span className={`num ${today?.weight == null ? 'meta' : ''}`}>{today?.weight == null ? 'Chưa cân' : `${fmtNum(today.weight)} kg`}</span>
            <span className="muted"><Icon name="chevron" size={18} /></span>
          </button>
        </ChartSection>

        <ChartSection label="Số đo vòng" title={
          meas.length >= 2 ? `${partName} ${signed(meas.at(-1)!.v - meas[0].v)} cm từ ${meas[0].label}`
            : meas[0] ? `${partName} ${fmtNum(meas[0].v)} cm (${meas[0].label})` : 'Số đo vòng'
        }>
          {measurements.length > 0 && (
            <div className="flex gap-2" role="group" aria-label="Chọn vòng">
              {(['waist', 'hip', 'thigh'] as const).map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={part === k} onClick={() => setPart(k)}>{k === 'waist' ? 'Eo' : k === 'hip' ? 'Mông' : 'Đùi'}</button>
              ))}
            </div>
          )}
          {meas.length >= 2
            ? <Chart c={c} data={meas} unit="cm" main="v" mainDots format={(v) => `${fmtNum(v)} cm`} />
            : <p className="muted">{measurements.length ? 'Lần đo sau sẽ có biểu đồ.' : 'Chưa có số đo. Đo 2 tuần một lần.'}</p>}
        </ChartSection>

        <ChartSection label="InBody" title={
          inbody.length ? `Mỡ ${fmtNum(BASELINE.pbf)}% → ${fmtNum(now.pbf)}%, mục tiêu ${BODY_TARGETS.pbf}%` : 'InBody'
        }>
          {inbody.length
            ? <Chart c={c} data={pbfSeries} unit="%" main="pbf" mainDots target={BODY_TARGETS.pbf} format={(v) => `${fmtNum(v)}%`} />
            : <p className="muted">Lần đo tiếp theo: tuần 8.</p>}
          <table className="w-full num text-left border-collapse text-[15px]">
            <thead><tr className="meta"><th className="font-medium py-1">Ngày</th><th className="font-medium">Mỡ %</th><th className="font-medium">Cơ kg</th><th className="font-medium">Cân</th></tr></thead>
            <tbody>
              {[{ ...BASELINE, first: true }, ...inbody.map((e) => ({ ...e, first: false }))].map((e) => (
                <tr key={e.date} className="border-t border-[var(--line)]">
                  <td className="py-2">{dayMonth(e.date)}{e.first ? <span className="meta"> · đầu</span> : ''}</td>
                  <td>{fmtNum(e.pbf)}</td><td>{fmtNum(e.smm)}</td><td>{fmtNum(e.weight)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ChartSection>

        <Photos lastPhoto={data.lastPhoto} />
        <Goals data={data} />
      </div>

      <AddDataSheet open={sheet === 'add'} onClose={() => setSheet(null)} pick={pick} />
      <MeasureSheet open={sheet === 'measure'} onClose={() => setSheet(null)} date={todayISO} last={measurements.at(-1)} />
      <InBodySheet open={sheet === 'inbody'} onClose={() => setSheet(null)} date={todayISO} last={inbody.at(-1)} />
      <PhotoSheet open={sheet === 'photo'} onClose={() => setSheet(null)} date={todayISO} />
      <NumberSheet spec={num} onClose={() => setNum(null)} />
    </div>
  );
}

// ---------- Photos: compare first and latest with a slider (this device only) ----------

function useObjectURL(b?: Blob) {
  const [u, setU] = useState<string>();
  useEffect(() => {
    if (!b) { setU(undefined); return; }
    const x = URL.createObjectURL(b);
    setU(x);
    return () => URL.revokeObjectURL(x);
  }, [b]);
  return u;
}

function Photos({ lastPhoto }: { lastPhoto?: ISODate }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  useEffect(() => { db.photos.orderBy('date').toArray().then(setPhotos).catch(() => setPhotos([])); }, [lastPhoto]);
  const [pose, setPose] = useState<Photo['pose']>('front');
  const [pos, setPos] = useState(50);
  const list = photos.filter((p) => p.pose === pose);
  const first = list[0];
  const last = list.length > 1 ? list[list.length - 1] : undefined;
  const a = useObjectURL(first?.blob);
  const b = useObjectURL(last?.blob);

  return (
    <section className="card grid gap-3" aria-label="Ảnh tiến độ">
      <h2 className="text-base leading-6">{first && last ? `Ảnh ${dayMonth(first.date)} và ${dayMonth(last.date)}` : 'Ảnh'}</h2>
      {photos.length > 0 && (
        <div className="flex gap-2" role="group" aria-label="Góc chụp">
          {(['front', 'side', 'back'] as const).map((p) => (
            <button key={p} type="button" className="chip" aria-pressed={pose === p} onClick={() => setPose(p)}>{p === 'front' ? 'Trước' : p === 'side' ? 'Nghiêng' : 'Sau'}</button>
          ))}
        </div>
      )}
      {!first && <p className="muted">Chưa có ảnh. Ảnh chỉ lưu trên máy này.</p>}
      {first && !last && a && <img src={a} alt={`Ảnh ngày ${dayMonth(first.date)}`} className="w-full rounded-xl object-cover aspect-[3/4]" />}
      {first && last && a && b && (
        <>
          <div className="relative w-full aspect-[3/4] rounded-xl overflow-hidden select-none">
            <img src={b} alt={`Mới nhất, ${dayMonth(last.date)}`} className="absolute inset-0 w-full h-full object-cover" />
            <img src={a} alt={`Lần đầu, ${dayMonth(first.date)}`} className="absolute inset-0 w-full h-full object-cover" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
            <span className="absolute top-0 bottom-0 w-0.5 bg-white" style={{ left: `calc(${pos}% - 1px)` }} aria-hidden="true" />
          </div>
          <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Kéo để so sánh hai ảnh" className="w-full accent-[var(--primary)] h-11" />
        </>
      )}
    </section>
  );
}

// ---------- Goals ----------

function Goals({ data }: { data: AppData }) {
  const { actions } = useStore();
  const g = data.settings.goals;
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState('');
  return (
    <section className="section" aria-label="Mục tiêu">
      <div className="section-h">
        <h2 className="text-[15px]">Mục tiêu</h2>
        <button type="button" className="btn btn-text !min-h-9" onClick={() => {
          if (edit) actions.patchSettings((s) => { s.goals = { ...s.goals, items: text.split('\n').map((x) => x.trim()).filter(Boolean) }; });
          else setText(g.items.join('\n'));
          setEdit(!edit);
        }}>{edit ? 'Lưu' : 'Sửa'}</button>
      </div>
      {edit ? (
        <label className="field">
          <span>Mỗi dòng một mục tiêu</span>
          <textarea className="input min-h-40" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      ) : (
        <ul className="list m-0 list-none">
          {g.items.map((x) => <li key={x} className="row !min-h-12">{x}</li>)}
          <li className="row !min-h-12 meta num">Mỡ {g.pbfTarget} · Cơ {g.smmGain} so với {fmtNum(BASELINE.smm)} kg</li>
        </ul>
      )}
    </section>
  );
}
