import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BASELINE, EXERCISES, MAIN_LIFTS } from '../plan';
import { db, updateSettings, type Photo } from '../db';
import type { AppData } from '../data';
import { dayMonth, fmtNum, type ISODate } from '../lib/date';
import { movingAverage, strengthSeries } from '../lib/stats';
import { fmt } from '../lib/progression';
import { Icon } from '../components/ui';
import { InBodySheet, MeasureSheet, PhotoSheet } from '../components/sheets';

function useChartColors() {
  const [c, setC] = useState({ c1: '#e0457f', c2: '#7a4aea', c3: '#1f9e6e', grid: '#d9cdea', muted: '#6b6275', ink: '#3a3242', card: '#ffffff' });
  useEffect(() => {
    const read = () => {
      const s = getComputedStyle(document.documentElement);
      const v = (n: string) => s.getPropertyValue(n).trim();
      setC({ c1: v('--chart-1'), c2: v('--chart-2'), c3: v('--chart-3'), grid: v('--line'), muted: v('--ink-muted'), ink: v('--ink'), card: v('--card') });
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return c;
}

type Colors = ReturnType<typeof useChartColors>;

function tooltipStyle(c: Colors) {
  return {
    contentStyle: { background: c.card, border: `1px solid ${c.grid}`, borderRadius: 14, color: c.ink, fontSize: 14, padding: '6px 10px' },
    labelStyle: { color: c.muted, fontWeight: 600 },
    cursor: { stroke: c.muted, strokeDasharray: '3 3' },
  };
}

function axes(c: Colors, unit: string) {
  return (
    <>
      <CartesianGrid stroke={c.grid} strokeDasharray="2 4" vertical={false} />
      <XAxis dataKey="label" tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={{ stroke: c.grid }} minTickGap={24} />
      <YAxis tick={{ fill: c.muted, fontSize: 12 }} tickLine={false} axisLine={false} width={40} domain={['auto', 'auto']} unit={unit} />
    </>
  );
}

function Delta({ now, base, unit, goodWhen }: { now: number; base: number; unit: string; goodWhen: 'up' | 'down' }) {
  const d = Math.round((now - base) * 10) / 10;
  if (d === 0) return <span className="meta">bằng lúc đầu</span>;
  const up = d > 0;
  const good = up === (goodWhen === 'up');
  return (
    <span className="tag num" style={{ background: good ? 'var(--mint)' : 'var(--card-soft)', color: good ? 'var(--on-candy)' : 'var(--ink)' }}>
      {up ? '↑ tăng' : '↓ giảm'} {fmtNum(Math.abs(d))} {unit}
    </span>
  );
}

export default function Progress({ data, todayISO }: { data: AppData; todayISO: ISODate }) {
  const { settings, days, sessions, measurements, inbody } = data;
  const c = useChartColors();
  const tt = tooltipStyle(c);
  const [sheet, setSheet] = useState<null | 'measure' | 'inbody' | 'photo'>(null);
  const latest = inbody.at(-1);
  const now = latest ?? BASELINE;

  const weight = useMemo(() => movingAverage([...days.values()]).map((p) => ({ ...p, label: dayMonth(p.date) })), [days]);
  const meas = measurements.map((m) => ({ ...m, label: dayMonth(m.date) }));
  const lifts = MAIN_LIFTS.filter((id) => sessions.some((s) => s.sets[id]?.length));
  const [lift, setLift] = useState<string | null>(null);
  const activeLift = lift && lifts.includes(lift) ? lift : lifts[0];
  const strength = activeLift ? strengthSeries(activeLift, sessions).map((p) => ({ ...p, label: dayMonth(p.date) })) : [];

  return (
    <div className="grid gap-5">
      <header className="grid">
        <p className="meta">So với InBody ngày {dayMonth(BASELINE.date)}</p>
        <h1 className="t-heading">Tiến độ</h1>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <section className="card a-legs grid gap-1 !p-4" aria-label="Tỉ lệ mỡ">
          <span className="meta">Tỉ lệ mỡ (PBF)</span>
          <span className="t-heading num">{fmtNum(now.pbf)}<span className="meta">%</span></span>
          <Delta now={now.pbf} base={BASELINE.pbf} unit="%" goodWhen="down" />
          <span className="meta">Mục tiêu {settings.goals.pbfTarget}</span>
        </section>
        <section className="card a-upper grid gap-1 !p-4" aria-label="Cơ xương">
          <span className="meta">Cơ xương (SMM)</span>
          <span className="t-heading num">{fmtNum(now.smm)}<span className="meta"> kg</span></span>
          <Delta now={now.smm} base={BASELINE.smm} unit="kg" goodWhen="up" />
          <span className="meta">Mục tiêu {settings.goals.smmGain}</span>
        </section>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button type="button" className="btn a-upper" onClick={() => setSheet('inbody')}><Icon name="plus" size={20} /> InBody</button>
        <button type="button" className="btn a-legs" onClick={() => setSheet('measure')}><Icon name="ruler" size={20} /> Đo vòng</button>
        <button type="button" className="btn a-upper" onClick={() => setSheet('photo')}><Icon name="camera" size={20} /> Ảnh</button>
      </div>

      <div className="grid gap-5 md:grid-cols-2 md:items-start">
        <section className="card grid gap-3" aria-label="Sức mạnh">
          <h2 className="t-title">Sức mạnh</h2>
          {lifts.length ? (
            <>
              <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 a-legs" role="group" aria-label="Chọn bài">
                {lifts.map((id) => <button key={id} type="button" className="chip flex-none" aria-pressed={id === activeLift} onClick={() => setLift(id)}>{EXERCISES[id].name}</button>)}
              </div>
              {strength.length < 2 && strength[0] && (
                <p className="label num">Tốt nhất: {strength[0].w ? `${fmt(strength[0].w)} kg × ` : ''}{strength[0].r} <span className="meta">· thêm 1 buổi nữa là có biểu đồ</span></p>
              )}
              {strength.length >= 2 && <p className="meta">Hiệp tốt nhất mỗi buổi (kg). Chạm vào điểm để xem số lần.</p>}
              {strength.length >= 2 && <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={strength} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                    {axes(c, '')}
                    <Tooltip {...tt} formatter={(v, _n, item) => [`${fmt(Number(v))} kg × ${(item.payload as { r: number }).r}`, 'Tốt nhất']} />
                    <Line type="monotone" dataKey="w" stroke={c.c1} strokeWidth={2} dot={{ r: 4, fill: c.c1, stroke: c.card, strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>}
            </>
          ) : <p className="muted">Tập buổi đầu là biểu đồ sức mạnh hiện ra ở đây.</p>}
        </section>

        <section className="card grid gap-3" aria-label="Cân nặng">
          <h2 className="t-title">Cân nặng</h2>
          <p className="meta">Đường đậm là trung bình 7 ngày. Chấm nhạt là từng ngày, lên xuống là do nước, đừng lo.</p>
          {weight.length >= 2 ? (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weight} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  {axes(c, '')}
                  <Tooltip {...tt} formatter={(v, n) => [`${fmtNum(Number(v))} kg`, n === 'avg' ? 'Trung bình 7 ngày' : 'Hôm đó']} />
                  <Line type="monotone" dataKey="weight" stroke="none" dot={{ r: 3, fill: c.muted, opacity: 0.5 }} isAnimationActive={false} />
                  <Line type="monotone" dataKey="avg" stroke={c.c2} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="muted">Cân ở trang Hôm nay (tuỳ chọn). Có vài ngày là thấy đường trung bình.</p>}
          {weight.length > 0 && <p className="label num">Trung bình 7 ngày: {fmtNum(weight.at(-1)!.avg)} kg <span className="meta">(lúc đầu {fmtNum(BASELINE.weight)} kg)</span></p>}
        </section>

        <section className="card grid gap-3" aria-label="Số đo vòng">
          <h2 className="t-title">Số đo vòng</h2>
          {meas.length >= 2 && (
            <>
              <ul className="flex gap-4 m-0 p-0 list-none meta" aria-hidden="true">
                {[['Eo', c.c1], ['Mông', c.c2], ['Đùi', c.c3]].map(([l, col]) => (
                  <li key={l} className="flex items-center gap-1.5"><span className="w-4 h-[3px] rounded" style={{ background: col }} />{l}</li>
                ))}
              </ul>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={meas} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                    {axes(c, '')}
                    <Tooltip {...tt} formatter={(v, n) => [`${fmtNum(Number(v))} cm`, n === 'waist' ? 'Eo' : n === 'hip' ? 'Mông' : 'Đùi']} />
                    <Line type="monotone" dataKey="waist" stroke={c.c1} strokeWidth={2} dot={{ r: 4, fill: c.c1, stroke: c.card, strokeWidth: 2 }} isAnimationActive={false} connectNulls />
                    <Line type="monotone" dataKey="hip" stroke={c.c2} strokeWidth={2} dot={{ r: 4, fill: c.c2, stroke: c.card, strokeWidth: 2 }} isAnimationActive={false} connectNulls />
                    <Line type="monotone" dataKey="thigh" stroke={c.c3} strokeWidth={2} dot={{ r: 4, fill: c.c3, stroke: c.card, strokeWidth: 2 }} isAnimationActive={false} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
          {meas.length ? (
            <table className="w-full num text-left border-collapse">
              <thead><tr className="meta"><th className="font-medium py-1">Ngày</th><th className="font-medium">Eo</th><th className="font-medium">Mông</th><th className="font-medium">Đùi</th></tr></thead>
              <tbody>
                {meas.slice(-6).reverse().map((m) => (
                  <tr key={m.date} className="border-t border-[var(--line)]">
                    <td className="py-2">{m.label}</td><td>{m.waist ?? '–'}</td><td>{m.hip ?? '–'}</td><td>{m.thigh ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted">Đo 2 tuần một lần. App sẽ nhắc đúng ngày.</p>}
        </section>

        <section className="card grid gap-3" aria-label="InBody">
          <h2 className="t-title">InBody</h2>
          <p className="meta">Đo ở tuần 8, 16 và 24. So với lần đầu.</p>
          <table className="w-full num text-left border-collapse">
            <thead><tr className="meta"><th className="font-medium py-1">Ngày</th><th className="font-medium">Mỡ %</th><th className="font-medium">Cơ</th><th className="font-medium">Mỡ kg</th><th className="font-medium">Cân</th></tr></thead>
            <tbody>
              {[{ ...BASELINE, first: true }, ...inbody.map((e) => ({ ...e, first: false }))].map((e) => (
                <tr key={e.date} className="border-t border-[var(--line)]">
                  <td className="py-2">{dayMonth(e.date)}{e.first ? <span className="meta"> đầu</span> : ''}</td>
                  <td>{fmtNum(e.pbf)}</td><td>{fmtNum(e.smm)}</td><td>{fmtNum(e.bfm)}</td><td>{fmtNum(e.weight)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <Photos todayISO={todayISO} />
        <Goals data={data} />
      </div>

      <MeasureSheet open={sheet === 'measure'} onClose={() => setSheet(null)} date={todayISO} last={measurements.at(-1)} />
      <InBodySheet open={sheet === 'inbody'} onClose={() => setSheet(null)} date={todayISO} last={latest} />
      <PhotoSheet open={sheet === 'photo'} onClose={() => setSheet(null)} date={todayISO} />
    </div>
  );
}

// ---------- Photos: side-by-side compare with a slider ----------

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

function Photos({ todayISO }: { todayISO: ISODate }) {
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), [todayISO]) ?? [];
  const [pose, setPose] = useState<Photo['pose']>('front');
  const [pos, setPos] = useState(50);
  const list = photos.filter((p) => p.pose === pose);
  const first = list[0];
  const last = list.length > 1 ? list[list.length - 1] : undefined;
  const a = useObjectURL(first?.blob);
  const b = useObjectURL(last?.blob);

  return (
    <section className="card grid gap-3 a-upper" aria-label="Ảnh tiến độ">
      <h2 className="t-title">Ảnh</h2>
      <div className="flex gap-2" role="group" aria-label="Góc chụp">
        {(['front', 'side', 'back'] as const).map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={pose === p} onClick={() => setPose(p)}>{p === 'front' ? 'Trước' : p === 'side' ? 'Nghiêng' : 'Sau'}</button>
        ))}
      </div>
      {!first && <p className="muted">Chụp 4 tuần một lần. Ảnh chỉ nằm trên máy này.</p>}
      {first && !last && a && (
        <>
          <img src={a} alt={`Ảnh ngày ${dayMonth(first.date)}`} className="w-full rounded-2xl object-cover aspect-[3/4]" />
          <p className="meta">Lần chụp sau sẽ có thanh kéo để so sánh.</p>
        </>
      )}
      {first && last && a && b && (
        <>
          <div className="relative w-full aspect-[3/4] rounded-2xl overflow-hidden select-none">
            <img src={b} alt={`Mới nhất, ${dayMonth(last.date)}`} className="absolute inset-0 w-full h-full object-cover" />
            <img src={a} alt={`Lần đầu, ${dayMonth(first.date)}`} className="absolute inset-0 w-full h-full object-cover" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
            <span className="absolute top-0 bottom-0 w-[3px] bg-white shadow" style={{ left: `calc(${pos}% - 1.5px)` }} aria-hidden="true" />
            <span className="tag absolute left-2 top-2 num">{dayMonth(first.date)}</span>
            <span className="tag absolute right-2 top-2 num">{dayMonth(last.date)}</span>
          </div>
          <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Kéo để so sánh hai ảnh" className="w-full accent-[var(--lilac-deep)] h-11" />
        </>
      )}
    </section>
  );
}

// ---------- Goals (editable) ----------

function Goals({ data }: { data: AppData }) {
  const g = data.settings.goals;
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState('');
  return (
    <section className="card grid gap-3 a-legs" aria-label="Mục tiêu">
      <div className="flex items-center justify-between gap-3">
        <h2 className="t-title">Mục tiêu</h2>
        <button type="button" className="btn btn-quiet !min-h-10" onClick={() => {
          if (edit) updateSettings((s) => { s.goals.items = text.split('\n').map((x) => x.trim()).filter(Boolean); });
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
        <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
          {g.items.map((x) => <li key={x} className="tag !min-h-9 !text-[15px]">{x}</li>)}
        </ul>
      )}
      <p className="meta num">Mỡ {g.pbfTarget} · Cơ {g.smmGain} so với {fmtNum(BASELINE.smm)} kg</p>
    </section>
  );
}
