import { useEffect, useRef, useState } from 'react';
import { BASELINE, PROTEIN_CHIPS, SAMPLE_MENU, TARGETS, type ProteinChip } from '../plan';
import { db, exportBackup, type Backup, type DayLog, type InBodyEntry, type Measurement, type Photo } from '../db';
import { useStore, type AppData } from '../store';
import { dayMonth, fmtNum, mondayOf, weekday, type ISODate } from '../lib/date';
import { dueInBody, dueMeasurement, duePhoto, FREE_MEAL_AT, weekOf } from '../lib/schedule';
import { proteinOf, weekSummary, type WeekSummary } from '../lib/stats';
import { fmt } from '../lib/progression';
import { Icon, Sheet, Stepper, Switch, useLongPress, useToast } from './ui';

type Close = { open: boolean; onClose: () => void };

// ---------- Nutrition ----------

export function NutritionInfo() {
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="big text-[28px] num">{TARGETS.kcalText}</p>
        <p className="meta">mỗi ngày. Không cần đếm calo: đủ đạm, đủ bữa là được.</p>
      </div>
      <div className="list">
        <div className="row justify-between"><span>Đạm</span><span className="label num">{TARGETS.proteinMin}–{TARGETS.proteinMax} g</span></div>
        <div className="row justify-between"><span>Nước</span><span className="label num">2–2,5 lít</span></div>
        <div className="row justify-between"><span>Không ăn dưới</span><span className="label num">1.600 kcal</span></div>
      </div>
      <div className="section">
        <h3 className="section-h">Thực đơn mẫu</h3>
        <div className="list">
          {SAMPLE_MENU.map((m) => (
            <div key={m.meal} className="row"><span className="meta w-20 flex-none">{m.meal}</span><span>{m.food}</span></div>
          ))}
        </div>
      </div>
      <p className="meta">Không bỏ bữa. Ngày tập nặng thấy đói thì ăn thêm.</p>
    </div>
  );
}

export function NutritionSheet({ open, onClose }: Close) {
  return <Sheet open={open} onClose={onClose} title="Ăn bao nhiêu là đủ?"><NutritionInfo /></Sheet>;
}

// ---------- One number (sleep, steps, weight) ----------

export interface NumberSpec {
  title: string; label: string; unit: string; step: number; min: number; max: number; digits: number;
  value: number | undefined; seed: number; hint?: string; onSave: (v: number | undefined) => void;
}

export function NumberSheet({ spec, onClose }: { spec: NumberSpec | null; onClose: () => void }) {
  const [v, setV] = useState<number>(0);
  useEffect(() => { if (spec) setV(spec.value ?? spec.seed); }, [spec]);
  return (
    <Sheet open={!!spec} onClose={onClose} title={spec?.title ?? ''}>
      {spec && (
        <>
          {spec.hint && <p className="meta">{spec.hint}</p>}
          <Stepper size="lg" label={spec.label} value={v} step={spec.step} min={spec.min} max={spec.max} unit={spec.unit} digits={spec.digits} typable onChange={setV} />
          <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => { spec.onSave(v); onClose(); }}>Lưu</button>
          {spec.value != null && <button type="button" className="btn btn-text justify-self-center" onClick={() => { spec.onSave(undefined); onClose(); }}>Xoá số đã ghi</button>}
        </>
      )}
    </Sheet>
  );
}

// ---------- Food: protein list ----------

export function allChips(data: AppData): ProteinChip[] {
  const s = data.settings;
  return [...PROTEIN_CHIPS.map((c) => ({ ...c, g: s.chipGrams[c.id] ?? c.g })), ...s.customChips];
}

/** The foods logged most often in the last 60 days (ties keep the list order). */
export function topChips(data: AppData, n = 3): ProteinChip[] {
  const chips = allChips(data);
  const count = new Map<string, number>();
  for (const d of data.days.values()) for (const p of d.protein) count.set(p.label, (count.get(p.label) ?? 0) + 1);
  return [...chips].sort((a, b) => (count.get(b.label) ?? 0) - (count.get(a.label) ?? 0)).slice(0, n);
}

export function useAddProtein(todayISO: ISODate) {
  const { actions } = useStore();
  const toast = useToast();
  return (c: ProteinChip) => {
    const at = Date.now();
    actions.patchDay(todayISO, (d) => { d.protein.push({ label: c.label, g: c.g, at }); });
    toast({ text: `+${c.g} g đạm · ${c.label}`, undo: () => actions.patchDay(todayISO, (d) => { d.protein = d.protein.filter((p) => p.at !== at); }) });
  };
}

export function ProteinChipButton({ chip, onTap, onLong }: { chip: ProteinChip; onTap: () => void; onLong?: () => void }) {
  const handlers = useLongPress(onLong ?? (() => {}), onTap);
  return (
    <button type="button" className="chip" {...handlers} aria-label={`${chip.label}, ${chip.g} gam đạm${onLong ? '. Giữ lâu để sửa' : ''}`}>
      {chip.label} <small className="num">{chip.g} g</small>
    </button>
  );
}

export function FoodSheet({ open, onClose, data, todayISO }: Close & { data: AppData; todayISO: ISODate }) {
  const { actions } = useStore();
  const add = useAddProtein(todayISO);
  const [edit, setEdit] = useState<{ id?: string; label: string; g: number } | null>(null);
  const [info, setInfo] = useState(false);
  const day = data.days.get(todayISO);
  const total = proteinOf(day);
  return (
    <Sheet open={open} onClose={onClose} title="Đạm hôm nay">
      <p className="num"><span className="big text-[28px]">{total}</span> <span className="meta">/ {TARGETS.proteinMin}–{TARGETS.proteinMax} g</span></p>
      <div className="flex flex-wrap gap-2 a-protein" role="group" aria-label="Thêm đạm">
        {allChips(data).map((c) => <ProteinChipButton key={c.id} chip={c} onTap={() => add(c)} onLong={() => setEdit(c)} />)}
        <button type="button" className="chip" onClick={() => setEdit({ label: '', g: 10 })}><Icon name="plus" size={18} /> Món khác</button>
      </div>
      <p className="meta">Giữ lâu một món để sửa số gam.</p>
      {day?.protein.length ? (
        <div className="section">
          <h3 className="section-h">Đã ghi</h3>
          <div className="list">
            {day.protein.map((p) => (
              <div key={p.at} className="row !min-h-12 !py-1">
                <span className="flex-1">{p.label}</span>
                <span className="num meta">{p.g} g</span>
                <button type="button" className="btn btn-icon btn-plain !min-h-9 !w-9" aria-label={`Xoá ${p.label}`}
                  onClick={() => actions.patchDay(todayISO, (d) => { d.protein = d.protein.filter((x) => x.at !== p.at); })}>
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <button type="button" className="btn btn-text justify-self-start" aria-expanded={info} onClick={() => setInfo(!info)}>Ăn bao nhiêu là đủ?</button>
      {info && <NutritionInfo />}
      <ChipSheet
        open={!!edit} onClose={() => setEdit(null)} chip={edit}
        onSave={(label, g) => {
          const id = edit?.id;
          actions.patchSettings((s) => {
            if (!id) s.customChips = [...s.customChips, { id: `c${Date.now()}`, label, g }];
            else if (id.startsWith('c')) s.customChips = s.customChips.map((c) => (c.id === id ? { ...c, label, g } : c));
            else s.chipGrams = { ...s.chipGrams, [id]: g };
          });
          if (!id) add({ id: 'new', label, g });
        }}
        onDelete={edit?.id?.startsWith('c') ? () => actions.patchSettings((s) => { s.customChips = s.customChips.filter((c) => c.id !== edit?.id); }) : undefined}
      />
    </Sheet>
  );
}

export function ChipSheet({ open, onClose, chip, onSave, onDelete }: Close & {
  chip: { id?: string; label: string; g: number } | null; onSave: (label: string, g: number) => void; onDelete?: () => void;
}) {
  const [label, setLabel] = useState('');
  const [g, setG] = useState(10);
  useEffect(() => { if (open && chip) { setLabel(chip.label); setG(chip.g); } }, [open, chip]);
  const isNew = !chip?.id;
  return (
    <Sheet open={open} onClose={onClose} title={isNew ? 'Thêm món' : 'Sửa số gam đạm'}>
      {isNew ? (
        <label className="field">
          <span>Tên món</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="vd. Tôm 100 g" maxLength={28} />
        </label>
      ) : <p className="label">{chip?.label}</p>}
      <div className="flex items-center justify-between gap-3">
        <span>Đạm</span>
        <Stepper label="gam đạm" value={g} step={1} min={1} max={80} unit="g" digits={0} typable onChange={setG} />
      </div>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!label.trim()} onClick={() => { onSave(label.trim(), g); onClose(); }}>Lưu</button>
      {onDelete && <button type="button" className="btn btn-text justify-self-center" onClick={() => { onDelete(); onClose(); }}>Xoá món này</button>}
    </Sheet>
  );
}

// ---------- Measurements ----------

export function MeasureSheet({ open, onClose, date, last }: Close & { date: ISODate; last?: Measurement }) {
  const { actions } = useStore();
  const toast = useToast();
  const [m, setM] = useState<Measurement>({ date });
  useEffect(() => { if (open) setM({ date, waist: last?.waist, hip: last?.hip, thigh: last?.thigh }); }, [open, date, last]);
  const row = (k: 'waist' | 'hip' | 'thigh', label: string, hint: string, seed: number) => (
    <div className="row justify-between flex-wrap">
      <div className="grid"><span className="label">{label}</span><span className="meta">{hint}</span></div>
      <Stepper label={label} value={m[k] ?? null} seed={seed} step={0.5} min={30} max={150} unit="cm" typable onChange={(v) => setM({ ...m, [k]: v })} />
    </div>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Đo vòng">
      <p className="meta">Buổi sáng, trước khi ăn. Thước dây sát da, không siết.</p>
      <div className="list">
        {row('waist', 'Eo', 'ngang rốn', 72)}
        {row('hip', 'Mông', 'chỗ to nhất', 94)}
        {row('thigh', 'Đùi', 'chỗ to nhất, chân phải', 56)}
      </div>
      <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!m.waist && !m.hip && !m.thigh}
        onClick={() => { actions.putMeasurement({ ...m, date }); toast({ text: 'Đã lưu số đo' }); onClose(); }}>Lưu</button>
    </Sheet>
  );
}

// ---------- InBody ----------

export function InBodySheet({ open, onClose, date, last }: Close & { date: ISODate; last?: InBodyEntry }) {
  const { actions } = useStore();
  const toast = useToast();
  const [e, setE] = useState<InBodyEntry>({ ...(last ?? BASELINE), date });
  useEffect(() => {
    if (!open) return;
    const s = last ?? BASELINE;
    setE({ date, weight: s.weight, smm: s.smm, bfm: s.bfm, pbf: s.pbf, visceral: s.visceral });
  }, [open, date, last]);
  const fields: [keyof Omit<InBodyEntry, 'date'>, string, string, number, number][] = [
    ['pbf', 'Tỉ lệ mỡ (PBF)', '%', 0.1, 1],
    ['smm', 'Cơ xương (SMM)', 'kg', 0.1, 1],
    ['bfm', 'Khối mỡ (BFM)', 'kg', 0.1, 1],
    ['weight', 'Cân nặng', 'kg', 0.1, 1],
    ['visceral', 'Mỡ nội tạng', 'mức', 1, 0],
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Nhập InBody">
      <p className="meta">Đã điền sẵn lần đo trước. Chạm vào số để gõ.</p>
      <div className="list">
        {fields.map(([k, label, unit, step, digits]) => (
          <div key={k} className="row justify-between flex-wrap">
            <span>{label}</span>
            <Stepper label={label} value={e[k]} step={step} min={0} max={200} unit={unit} digits={digits} typable onChange={(v) => setE({ ...e, [k]: v })} />
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => { actions.putInBody({ ...e, date }); toast({ text: 'Đã lưu InBody' }); onClose(); }}>Lưu</button>
    </Sheet>
  );
}

// ---------- Progress photos (this device only) ----------

const POSES: { id: Photo['pose']; label: string }[] = [
  { id: 'front', label: 'Trước' }, { id: 'side', label: 'Nghiêng' }, { id: 'back', label: 'Sau' },
];

async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.82));
  } catch {
    return file;
  }
}

export function PhotoSheet({ open, onClose, date }: Close & { date: ISODate }) {
  const { actions, status } = useStore();
  const toast = useToast();
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setErr('');
    db.photos.where('date').equals(date).toArray()
      .then((ps) => setDone(Object.fromEntries(ps.map((p) => [p.pose, true]))))
      .catch(() => setDone({}));
  }, [open, date]);
  const add = async (pose: Photo['pose'], f?: File) => {
    if (!f) return;
    try {
      const blob = await shrink(f);
      await db.transaction('rw', db.photos, async () => {
        await db.photos.where('date').equals(date).and((p) => p.pose === pose).delete();
        await db.photos.add({ date, pose, blob });
      });
      setDone((d) => ({ ...d, [pose]: true }));
      actions.photoAdded(date);
      toast({ text: 'Đã lưu ảnh trên máy này' });
    } catch {
      setErr('Chưa lưu được ảnh: trình duyệt này không cho lưu dữ liệu.');
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Ảnh tiến độ">
      <ul className="meta grid gap-1 m-0 pl-5 list-disc">
        <li>Cùng một chỗ, cùng ánh sáng</li>
        <li>Buổi sáng, trước khi ăn</li>
        <li>Đặt máy ngang hông, chụp toàn thân</li>
      </ul>
      {!status.local ? <p className="meta">Trình duyệt này không cho lưu ảnh.</p> : (
        <div className="grid grid-cols-3 gap-2">
          {POSES.map((p) => (
            <label key={p.id} className="chip !min-h-20 !rounded-2xl justify-center flex-col !gap-0 cursor-pointer" aria-pressed={!!done[p.id]}>
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => add(p.id, e.target.files?.[0])} />
              <span className="label">{p.label}</span>
              <span className="meta">{done[p.id] ? 'đã có' : 'chụp'}</span>
            </label>
          ))}
        </div>
      )}
      {err && <p className="notice" role="alert">{err}</p>}
      <p className="meta">Ảnh chỉ nằm trên máy này, không đồng bộ.</p>
    </Sheet>
  );
}

// ---------- Add data (Tiến độ) ----------

export type DataKind = 'weight' | 'measure' | 'inbody' | 'photo';

export function AddDataSheet({ open, onClose, pick }: Close & { pick: (k: DataKind) => void }) {
  const rows: [DataKind, string, string, string][] = [
    ['weight', 'Cân nặng hôm nay', 'Tuỳ chọn, xem trung bình 7 ngày', 'progress'],
    ['measure', 'Đo vòng', 'Eo, mông, đùi · 2 tuần một lần', 'ruler'],
    ['inbody', 'InBody', 'Tuần 8, 16 và 24', 'info'],
    ['photo', 'Ảnh tiến độ', '4 tuần một lần · chỉ lưu trên máy', 'camera'],
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Thêm số liệu">
      <div className="list">
        {rows.map(([k, title, hint, icon]) => (
          <button key={k} type="button" className="row" onClick={() => pick(k)}>
            <span className="muted"><Icon name={icon} size={22} /></span>
            <span className="grid flex-1"><span className="label">{title}</span><span className="meta">{hint}</span></span>
            <span className="muted"><Icon name="chevron" size={20} /></span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

// ---------- This week's tasks (Home) ----------

export type TaskKind = 'inbody' | 'measure' | 'photo' | 'summary';
export interface Task { kind: TaskKind; title: string; hint: string }

export function weekTasks(data: AppData, todayISO: ISODate): Task[] {
  const { settings } = data;
  if (todayISO < settings.startDate) return [];
  const later = (k: string) => settings.dismissed[k] === todayISO;
  const out: Task[] = [];
  if (dueInBody(settings.startDate, todayISO, data.inbody) && !later('inbody'))
    out.push({ kind: 'inbody', title: `Đo InBody tuần ${weekOf(settings.startDate, todayISO)}`, hint: 'So cơ và mỡ với lúc bắt đầu' });
  if (dueMeasurement(todayISO, data.measurements.at(-1)?.date) && !later('measure'))
    out.push({ kind: 'measure', title: data.measurements.length ? 'Đo vòng' : 'Đo vòng lần đầu', hint: 'Eo, mông, đùi' });
  if (duePhoto(todayISO, data.lastPhoto) && !later('photo'))
    out.push({ kind: 'photo', title: data.lastPhoto ? 'Chụp ảnh tiến độ' : 'Chụp ảnh lần đầu', hint: 'Trước, nghiêng, sau' });
  if (weekday(todayISO) === 6) out.push({ kind: 'summary', title: 'Tổng kết tuần', hint: 'Buổi tập, đạm, ngủ, bước chân' });
  return out;
}

export function TasksSheet({ open, onClose, data, todayISO, pick }: Close & { data: AppData; todayISO: ISODate; pick: (k: TaskKind) => void }) {
  const { actions } = useStore();
  const tasks = weekTasks(data, todayISO);
  return (
    <Sheet open={open} onClose={onClose} title="Việc tuần này">
      {tasks.length ? (
        <div className="list">
          {tasks.map((t) => (
            <div key={t.kind} className="row">
              <button type="button" className="row !p-0 flex-1 !min-h-12" onClick={() => pick(t.kind)}>
                <span className="grid flex-1"><span className="label">{t.title}</span><span className="meta">{t.hint}</span></span>
              </button>
              {t.kind !== 'summary' && (
                <button type="button" className="btn btn-text !px-2" onClick={() => actions.patchSettings((s) => { s.dismissed = { ...s.dismissed, [t.kind]: todayISO }; })}>Để mai</button>
              )}
              <button type="button" className="btn btn-icon btn-plain" aria-label={`Mở ${t.title}`} onClick={() => pick(t.kind)}><Icon name="chevron" size={20} /></button>
            </div>
          ))}
        </div>
      ) : <p className="muted">Không còn việc nào tuần này.</p>}
    </Sheet>
  );
}

// ---------- Week summary ----------

export function WeekSummaryView({ summary }: { summary: WeekSummary }) {
  const p = summary.progress;
  const rows: [string, string, boolean][] = [
    ['Buổi tập', `${p.done}/${p.planned} (${p.strength}/4 tạ, ${p.cardio}/2 cardio)`, p.done >= FREE_MEAL_AT],
    ['Đạm trung bình', summary.avgProtein != null ? `${Math.round(summary.avgProtein)} g` : 'chưa ghi', (summary.avgProtein ?? 0) >= TARGETS.proteinMin],
    ['Ngủ trung bình', summary.avgSleep != null ? `${fmtNum(summary.avgSleep)} tiếng` : 'chưa ghi', (summary.avgSleep ?? 0) >= TARGETS.sleepMinH],
    ['Bước chân trung bình', summary.avgSteps != null ? Math.round(summary.avgSteps).toLocaleString('vi-VN') : 'chưa ghi', (summary.avgSteps ?? 0) >= TARGETS.steps],
    ['Ngày không trà sữa', `${summary.noSugarDays} ngày`, summary.noSugarDays >= 5],
  ];
  if (summary.bestLift) rows.push(['Tiến bộ nhất', `${summary.bestLift.name}: ${fmt(summary.bestLift.from)} → ${fmt(summary.bestLift.to)} kg`, true]);
  return (
    <div className="list">
      {rows.map(([k, v, ok]) => (
        <div key={k} className="row justify-between !min-h-12">
          <span className="muted">{k}</span>
          <span className="num text-right">{v}{ok && <span className="sr-only"> (đạt)</span>}{ok && <span aria-hidden="true" className="ml-1 text-[var(--primary-text)]">✓</span>}</span>
        </div>
      ))}
    </div>
  );
}

export function SummarySheet({ open, onClose, data, todayISO }: Close & { data: AppData; todayISO: ISODate }) {
  const mon = mondayOf(todayISO);
  return (
    <Sheet open={open} onClose={onClose} title={`Tổng kết tuần ${dayMonth(mon)}`}>
      <WeekSummaryView summary={weekSummary(mon, data.days, data.sessions)} />
    </Sheet>
  );
}

// ---------- Settings ----------

function backupOf(data: AppData): Backup {
  return {
    app: 'suki-shape', version: 1, exportedAt: new Date().toISOString(), settings: data.settings,
    days: [...data.days.values()] as DayLog[], sessions: data.sessions, measurements: data.measurements, inbody: data.inbody, photos: [],
  };
}

export function SettingsSheet({ open, onClose, data }: Close & { data: AppData }) {
  const { actions, status } = useStore();
  const toast = useToast();
  const s = data.settings;
  const framed = window.self !== window.top;
  const [photos, setPhotos] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    let b = backupOf(data);
    if (photos) {
      try {
        b = { ...b, photos: (await exportBackup(true)).photos };
      } catch { /* photos unavailable: export the rest */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }));
    a.download = `suki-shape-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(backupOf(data)));
      toast({ text: 'Đã sao chép bản sao lưu' });
    } catch {
      setErr('Trình duyệt chặn sao chép.');
    }
  };
  const doImport = async (f: File) => {
    setPending(null);
    setErr('');
    try {
      await actions.importAll(JSON.parse(await f.text()) as Backup);
      toast({ text: 'Đã nhập bản sao lưu' });
      onClose();
    } catch (e) {
      setErr(e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'Không đọc được file này.');
    }
  };
  const syncLine =
    status.sync === 'on' ? 'Đồng bộ giữa các máy qua tài khoản Claude. Ảnh chỉ nằm trên máy này.'
      : status.sync === 'connecting' ? 'Đang kết nối đồng bộ…'
        : status.sync === 'error' ? 'Chưa đồng bộ được. Dữ liệu vẫn lưu trên máy này.'
          : status.local ? 'Đang lưu trên máy này' : 'Trình duyệt này không cho lưu: dữ liệu mất khi đóng trang.';

  return (
    <Sheet open={open} onClose={onClose} title="Cài đặt">
      <p className="meta" role="status">{syncLine}</p>
      <div className="list">
        <label className="row justify-between">
          <span>Ngày bắt đầu</span>
          <input type="date" className="input !w-auto" value={s.startDate} onChange={(e) => { const v = e.target.value; if (v) actions.patchSettings((x) => { x.startDate = v; }); }} />
        </label>
        <div className="row justify-between flex-wrap">
          <span>Giao diện</span>
          <div className="flex gap-2">
            {(['auto', 'light', 'dark'] as const).map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={s.theme === t} onClick={() => actions.patchSettings((x) => { x.theme = t; })}>
                {t === 'auto' ? 'Theo máy' : t === 'light' ? 'Sáng' : 'Tối'}
              </button>
            ))}
          </div>
        </div>
        <div className="row justify-between flex-wrap">
          <div className="grid"><span>Nghỉ giữa hiệp</span><span className="meta">90–120 giây</span></div>
          <Stepper label="giây nghỉ" value={s.restSeconds} step={15} min={45} max={240} unit="s" digits={0} onChange={(v) => actions.patchSettings((x) => { x.restSeconds = v; })} />
        </div>
        <Switch checked={s.accessories} onChange={(v) => actions.patchSettings((x) => { x.accessories = v; })}
          label="Bài phụ" hint="Từ tuần 13: dạng hông ngày chân, dang tay ngang ngày thân trên" />
      </div>

      <div className="section">
        <h3 className="section-h">Sao lưu</h3>
        <div className="list">
          {!framed && <Switch checked={photos} onChange={setPhotos} label="Kèm ảnh khi xuất file" hint="File nặng hơn" />}
          {!framed && <button type="button" className="row" onClick={doExport}><span className="flex-1">Xuất file JSON</span><Icon name="chevron" size={20} /></button>}
          <button type="button" className="row" onClick={doCopy}><span className="flex-1">Sao chép bản sao lưu</span><Icon name="chevron" size={20} /></button>
          <button type="button" className="row" onClick={() => fileRef.current?.click()}><span className="flex-1">Nhập từ file</span><Icon name="chevron" size={20} /></button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { setPending(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        {pending && (
          <div className="grid gap-2 pt-2" role="alert">
            <p>Nhập "{pending.name}" sẽ thay toàn bộ dữ liệu hiện tại.</p>
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={() => doImport(pending)}>Thay dữ liệu</button>
              <button type="button" className="btn btn-text" onClick={() => setPending(null)}>Huỷ</button>
            </div>
          </div>
        )}
        {err && <p className="notice" role="alert">{err}</p>}
      </div>
    </Sheet>
  );
}
