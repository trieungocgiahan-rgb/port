import { useEffect, useRef, useState } from 'react';
import { BASELINE, SAMPLE_MENU, TARGETS } from '../plan';
import { db, exportBackup, importBackup, updateSettings, type InBodyEntry, type Measurement, type Photo, type Settings } from '../db';
import type { ISODate } from '../lib/date';
import { Sheet, Stepper, Switch, useToast } from './ui';

// ---------- Nutrition info ----------

export function NutritionSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Ăn bao nhiêu là đủ?" area="protein">
      <div className="card-soft grid gap-1">
        <p className="t-title num">{TARGETS.kcalText}</p>
        <p className="muted">mỗi ngày. Không cần đếm calo, chỉ cần đủ đạm và ăn đủ bữa.</p>
      </div>
      <ul className="grid gap-2 p-0 m-0 list-none">
        <li className="flex justify-between gap-3"><span>Đạm</span><b className="num">{TARGETS.proteinMin}–{TARGETS.proteinMax} g</b></li>
        <li className="flex justify-between gap-3"><span>Nước</span><b className="num">2–2,5 lít</b></li>
        <li className="flex justify-between gap-3"><span>Không ăn dưới</span><b className="num">1.600 kcal</b></li>
      </ul>
      <h3 className="t-title">Thực đơn mẫu</h3>
      <ul className="grid gap-2 p-0 m-0 list-none">
        {SAMPLE_MENU.map((m) => (
          <li key={m.meal} className="card-soft !py-3 grid">
            <span className="meta">{m.meal}</span>
            <span className="label">{m.food}</span>
          </li>
        ))}
      </ul>
      <p className="meta">Không bỏ bữa. Ngày tập nặng thấy đói thì ăn thêm, cơ cần năng lượng để lớn.</p>
    </Sheet>
  );
}

// ---------- Measurements (waist, hip, thigh) ----------

export function MeasureSheet({ open, onClose, date, last }: { open: boolean; onClose: () => void; date: ISODate; last?: Measurement }) {
  const toast = useToast();
  const [m, setM] = useState<Measurement>({ date });
  useEffect(() => { if (open) setM({ date, waist: last?.waist, hip: last?.hip, thigh: last?.thigh }); }, [open, date, last]);
  const save = async () => {
    await db.measurements.put({ ...m, date });
    toast({ text: 'Đã lưu số đo', area: 'legs' });
    onClose();
  };
  const row = (k: 'waist' | 'hip' | 'thigh', label: string, hint: string, seed: number) => (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div className="grid"><span className="label">{label}</span><span className="meta">{hint}</span></div>
      <Stepper label={label} value={m[k] ?? null} seed={seed} step={0.5} min={30} max={150} unit="cm" typable onChange={(v) => setM({ ...m, [k]: v })} />
    </div>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Đo vòng" area="legs">
      <p className="meta">Buổi sáng, trước khi ăn, thước dây sát da nhưng không siết.</p>
      {row('waist', 'Eo', 'ngang rốn', 72)}
      {row('hip', 'Mông', 'chỗ to nhất', 94)}
      {row('thigh', 'Đùi', 'chỗ to nhất, chân phải', 56)}
      <button type="button" className="btn btn-lg btn-block" onClick={save} disabled={!m.waist && !m.hip && !m.thigh}>Lưu</button>
    </Sheet>
  );
}

// ---------- InBody ----------

export function InBodySheet({ open, onClose, date, last }: { open: boolean; onClose: () => void; date: ISODate; last?: InBodyEntry }) {
  const toast = useToast();
  const seed = last ?? BASELINE;
  const [e, setE] = useState<InBodyEntry>({ ...seed, date });
  useEffect(() => { if (open) setE({ date, weight: seed.weight, smm: seed.smm, bfm: seed.bfm, pbf: seed.pbf, visceral: seed.visceral }); }, [open, date, seed]);
  const fields: [keyof Omit<InBodyEntry, 'date'>, string, string, number][] = [
    ['pbf', 'Tỉ lệ mỡ (PBF)', '%', 0.1],
    ['smm', 'Cơ xương (SMM)', 'kg', 0.1],
    ['bfm', 'Khối mỡ (BFM)', 'kg', 0.1],
    ['weight', 'Cân nặng', 'kg', 0.1],
    ['visceral', 'Mỡ nội tạng', 'mức', 1],
  ];
  const save = async () => {
    await db.inbody.put({ ...e, date });
    toast({ text: 'Đã lưu InBody', area: 'upper' });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Nhập InBody" area="upper">
      <p className="meta">Đã điền sẵn lần đo trước. Chạm vào số để gõ, hoặc dùng − +.</p>
      {fields.map(([k, label, unit, step]) => (
        <div key={k} className="flex items-center justify-between gap-3 flex-wrap">
          <span className="label">{label}</span>
          <Stepper label={label} value={e[k]} step={step} min={0} max={200} unit={unit} typable onChange={(v) => setE({ ...e, [k]: v })} />
        </div>
      ))}
      <button type="button" className="btn btn-lg btn-block" onClick={save}>Lưu</button>
    </Sheet>
  );
}

// ---------- Progress photos ----------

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

export function PhotoSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: ISODate }) {
  const toast = useToast();
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!open) return;
    db.photos.where('date').equals(date).toArray().then((ps) => setDone(Object.fromEntries(ps.map((p) => [p.pose, true]))));
  }, [open, date]);
  const add = async (pose: Photo['pose'], f?: File) => {
    if (!f) return;
    const blob = await shrink(f);
    await db.transaction('rw', db.photos, async () => {
      await db.photos.where('date').equals(date).and((p) => p.pose === pose).delete();
      await db.photos.add({ date, pose, blob });
    });
    setDone((d) => ({ ...d, [pose]: true }));
    toast({ text: 'Đã lưu ảnh trên máy', area: 'upper' });
  };
  return (
    <Sheet open={open} onClose={onClose} title="Chụp ảnh tiến độ" area="upper">
      <ul className="card-soft grid gap-1 m-0 pl-9 list-disc">
        <li>Cùng một chỗ, cùng ánh sáng</li>
        <li>Buổi sáng, trước khi ăn</li>
        <li>Đặt máy ngang hông, chụp toàn thân</li>
      </ul>
      <div className="grid grid-cols-3 gap-3">
        {POSES.map((p) => (
          <label key={p.id} className={`chip !h-20 !rounded-3xl justify-center flex-col !gap-0 cursor-pointer ${done[p.id] ? 'a-cardio' : ''}`} aria-pressed={!!done[p.id]}>
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => add(p.id, e.target.files?.[0])} />
            <span>{p.label}</span>
            <span className="meta">{done[p.id] ? 'đã có ✓' : 'chạm để chụp'}</span>
          </label>
        ))}
      </div>
      <p className="meta">Ảnh chỉ nằm trên máy này, không gửi đi đâu.</p>
      <button type="button" className="btn btn-lg btn-block" onClick={onClose}>Xong</button>
    </Sheet>
  );
}

// ---------- Protein chip: edit grams / custom food ----------

export function ChipSheet({ open, onClose, chip, onSave, onDelete }: {
  open: boolean; onClose: () => void; chip: { id?: string; label: string; g: number } | null;
  onSave: (label: string, g: number) => void; onDelete?: () => void;
}) {
  const [label, setLabel] = useState('');
  const [g, setG] = useState(10);
  useEffect(() => { if (open && chip) { setLabel(chip.label); setG(chip.g); } }, [open, chip]);
  const isNew = !chip?.id;
  return (
    <Sheet open={open} onClose={onClose} title={isNew ? 'Thêm món' : 'Sửa số gam đạm'} area="protein">
      {isNew ? (
        <label className="field">
          <span>Tên món</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="vd. Tôm 100 g" maxLength={28} />
        </label>
      ) : <p className="label">{chip?.label}</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="label">Đạm</span>
        <Stepper label="gam đạm" value={g} step={1} min={1} max={80} unit="g" typable onChange={setG} />
      </div>
      <button type="button" className="btn btn-lg btn-block" disabled={!label.trim()} onClick={() => { onSave(label.trim(), g); onClose(); }}>Lưu</button>
      {onDelete && <button type="button" className="btn btn-ghost" onClick={() => { onDelete(); onClose(); }}>Xoá món này</button>}
    </Sheet>
  );
}

// ---------- Settings ----------

export function SettingsSheet({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: Settings }) {
  const toast = useToast();
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [photos, setPhotos] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) db.secrets.get('anthropic').then((s) => { setHasKey(!!s?.value); setKey(''); }); }, [open]);

  const doExport = async () => {
    const data = await exportBackup(photos);
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `suki-shape-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const [pending, setPending] = useState<File | null>(null);
  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(await exportBackup(false)));
      toast({ text: 'Đã sao chép. Dán vào Ghi chú để giữ.', area: 'cardio' });
    } catch {
      toast({ text: 'Trình duyệt chặn sao chép', area: 'rest' });
    }
  };
  const doImport = async (f?: File | null) => {
    setPending(null);
    if (!f) return;
    try {
      await importBackup(JSON.parse(await f.text()));
      toast({ text: 'Đã nhập bản sao lưu', area: 'cardio' });
      onClose();
    } catch (e) {
      toast({ text: e instanceof Error ? e.message : 'Không đọc được file này', area: 'rest' });
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Cài đặt" area="upper">
      <label className="field">
        <span>Ngày bắt đầu kế hoạch</span>
        <input type="date" className="input" value={settings.startDate} onChange={(e) => e.target.value && updateSettings((s) => { s.startDate = e.target.value; })} />
      </label>

      <div className="grid gap-2">
        <span className="meta font-semibold">Giao diện</span>
        <div className="flex gap-2 flex-wrap a-upper">
          {(['auto', 'light', 'dark'] as const).map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={settings.theme === t} onClick={() => updateSettings((s) => { s.theme = t; })}>
              {t === 'auto' ? 'Theo máy' : t === 'light' ? 'Sáng' : 'Tối'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="grid"><span className="label">Nghỉ giữa hiệp</span><span className="meta">90–120 giây là chuẩn</span></div>
        <Stepper label="giây nghỉ" value={settings.restSeconds} step={15} min={45} max={240} unit="s" onChange={(v) => updateSettings((s) => { s.restSeconds = v; })} />
      </div>

      <div className="a-cardio">
        <Switch checked={settings.accessories} onChange={(v) => updateSettings((s) => { s.accessories = v; })}
          label="Bài phụ" hint="Từ tuần 13: máy dạng hông ngày chân, dang tay ngang ngày thân trên" />
      </div>

      <div className="card-soft grid gap-3">
        <div className="grid">
          <span className="label">Coach AI (tuỳ chọn)</span>
          <span className="meta">Dán API key Anthropic để chat với coach. Key chỉ lưu trên máy này và chỉ gửi thẳng tới Anthropic.</span>
        </div>
        {hasKey ? (
          <div className="flex items-center justify-between gap-3">
            <span className="label">Đã có key ✓</span>
            <button type="button" className="btn btn-quiet" onClick={async () => { await db.secrets.delete('anthropic'); setHasKey(false); }}>Xoá key</button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input className="input" type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} aria-label="API key" />
            <button type="button" className="btn a-upper" disabled={key.trim().length < 20} onClick={async () => { await db.secrets.put({ key: 'anthropic', value: key.trim() }); setHasKey(true); toast({ text: 'Đã lưu key trên máy', area: 'upper' }); }}>Lưu</button>
          </div>
        )}
      </div>

      <div className="card-soft grid gap-3">
        <div className="grid">
          <span className="label">Sao lưu</span>
          <span className="meta">Dữ liệu chỉ nằm trên máy này. Thỉnh thoảng xuất ra file cho chắc. File không chứa API key.</span>
        </div>
        <div className="a-cardio"><Switch checked={photos} onChange={setPhotos} label="Kèm ảnh tiến độ" hint="File sẽ nặng hơn" /></div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" className="btn a-cardio" onClick={doExport}>Xuất file JSON</button>
          <button type="button" className="btn btn-quiet" onClick={doCopy}>Sao chép</button>
          <button type="button" className="btn btn-quiet" onClick={() => fileRef.current?.click()}>Nhập từ file</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { setPending(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        </div>
        {pending && (
          <div className="grid gap-2" role="alert">
            <p className="label">Nhập "{pending.name}" sẽ thay dữ liệu hiện tại. Chắc chưa?</p>
            <div className="flex gap-2">
              <button type="button" className="btn a-legs" onClick={() => doImport(pending)}>Thay dữ liệu</button>
              <button type="button" className="btn btn-quiet" onClick={() => setPending(null)}>Thôi</button>
            </div>
          </div>
        )}
      </div>
      <p className="meta">Suki Shape · chạy offline, không cần tài khoản.</p>
    </Sheet>
  );
}
