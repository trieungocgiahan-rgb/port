import Dexie, { type EntityTable } from 'dexie';
import type { DayType } from './plan';
import { DEFAULT_GOALS } from './plan';
import type { ISODate } from './lib/date';

export interface ProteinEntry { label: string; g: number; at: number }
export interface CardioLog { kind: string; minutes: number; at: number }

export interface DayLog {
  date: ISODate;
  protein: ProteinEntry[];
  waterMl: number;
  steps?: number;
  sleepH?: number;
  noSugar?: boolean;
  weight?: number;
  cardio?: CardioLog;
  /** Workout chosen for this date instead of the schedule (moved session). */
  override?: DayType;
}

export interface SetLog { w: number; r: number; at: number }

export interface Session {
  id?: number;
  date: ISODate;
  type: DayType;
  week: number;
  startedAt: number;
  finishedAt?: number;
  /** Exercise id → sets done, in order. Keys use the exercise actually done (a swap keeps its own id). */
  sets: Record<string, SetLog[]>;
  order: string[];
  /** Planned sets per exercise for this session (2 in deload weeks, one fewer on a light day). */
  target: Record<string, number>;
  light?: boolean;
  pbs?: string[];
}

export interface Measurement { date: ISODate; waist?: number; hip?: number; thigh?: number }
export interface InBodyEntry { date: ISODate; weight: number; smm: number; bfm: number; pbf: number; visceral: number }
export interface Photo { id?: number; date: ISODate; pose: 'front' | 'side' | 'back'; blob: Blob }
export interface CustomChip { id: string; label: string; g: number }

export interface Settings {
  key: 'app';
  startDate: ISODate;
  restSeconds: number;
  accessories: boolean;
  /** Exercise id → swap id the user prefers ("Ngại máy?"). */
  swaps: Record<string, string>;
  chipGrams: Record<string, number>;
  customChips: CustomChip[];
  goals: { items: string[]; pbfTarget: string; smmGain: string };
  theme: 'auto' | 'light' | 'dark';
  dismissed: Record<string, ISODate>;
}

/** The API key lives in its own table so Export never includes it. */
export interface Secret { key: 'anthropic'; value: string }

export interface ChatMsg { id?: number; role: 'user' | 'assistant'; text: string; at: number }

export class SukiDB extends Dexie {
  settings!: EntityTable<Settings, 'key'>;
  days!: EntityTable<DayLog, 'date'>;
  sessions!: EntityTable<Session, 'id'>;
  measurements!: EntityTable<Measurement, 'date'>;
  inbody!: EntityTable<InBodyEntry, 'date'>;
  photos!: EntityTable<Photo, 'id'>;
  secrets!: EntityTable<Secret, 'key'>;
  chat!: EntityTable<ChatMsg, 'id'>;

  constructor(name = 'suki-shape') {
    super(name);
    this.version(1).stores({
      settings: 'key',
      days: 'date',
      sessions: '++id, date, type',
      measurements: 'date',
      inbody: 'date',
      photos: '++id, date',
      secrets: 'key',
      chat: '++id',
    });
  }
}

export const db = new SukiDB();

export function defaultSettings(startDate: ISODate): Settings {
  return {
    key: 'app', startDate, restSeconds: 90, accessories: false, swaps: {}, chipGrams: {}, customChips: [],
    goals: { ...DEFAULT_GOALS, items: [...DEFAULT_GOALS.items] }, theme: 'auto', dismissed: {},
  };
}

export function blankDay(date: ISODate): DayLog {
  return { date, protein: [], waterMl: 0 };
}

/** Read-modify-write one day in a transaction so fast taps never lose an update. */
export async function updateDay(date: ISODate, fn: (d: DayLog) => void): Promise<void> {
  await db.transaction('rw', db.days, async () => {
    const d = (await db.days.get(date)) ?? blankDay(date);
    fn(d);
    await db.days.put(d);
  });
}

export async function updateSettings(fn: (s: Settings) => void): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const s = await db.settings.get('app');
    if (!s) return;
    fn(s);
    await db.settings.put(s);
  });
}

// ---------- backup ----------

export interface Backup {
  app: 'suki-shape';
  version: 1;
  exportedAt: string;
  settings: Settings | undefined;
  days: DayLog[];
  sessions: Session[];
  measurements: Measurement[];
  inbody: InBodyEntry[];
  photos: { date: ISODate; pose: Photo['pose']; type: string; data: string }[];
}

function blobToDataURL(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

async function dataURLToBlob(u: string): Promise<Blob> {
  return (await fetch(u)).blob();
}

export async function exportBackup(includePhotos: boolean): Promise<Backup> {
  const [settings, days, sessions, measurements, inbody, photos] = await Promise.all([
    db.settings.get('app'), db.days.toArray(), db.sessions.toArray(), db.measurements.toArray(),
    db.inbody.toArray(), includePhotos ? db.photos.toArray() : Promise.resolve([] as Photo[]),
  ]);
  return {
    app: 'suki-shape', version: 1, exportedAt: new Date().toISOString(), settings, days, sessions, measurements, inbody,
    photos: await Promise.all(photos.map(async (p) => ({ date: p.date, pose: p.pose, type: p.blob.type, data: await blobToDataURL(p.blob) }))),
  };
}

export async function importBackup(raw: unknown): Promise<void> {
  const b = raw as Backup;
  if (!b || b.app !== 'suki-shape' || !Array.isArray(b.days) || !Array.isArray(b.sessions)) {
    throw new Error('File này không phải bản sao lưu của Suki Shape.');
  }
  const photos = await Promise.all((b.photos ?? []).map(async (p) => ({ date: p.date, pose: p.pose, blob: await dataURLToBlob(p.data) })));
  await db.transaction('rw', [db.settings, db.days, db.sessions, db.measurements, db.inbody, db.photos], async () => {
    await Promise.all([db.days.clear(), db.sessions.clear(), db.measurements.clear(), db.inbody.clear()]);
    if (b.settings) await db.settings.put({ ...defaultSettings(b.settings.startDate), ...b.settings, key: 'app' });
    await db.days.bulkPut(b.days);
    await db.sessions.bulkPut(b.sessions);
    await db.measurements.bulkPut(b.measurements ?? []);
    await db.inbody.bulkPut(b.inbody ?? []);
    if (photos.length) {
      await db.photos.clear();
      await db.photos.bulkAdd(photos);
    }
  });
}
