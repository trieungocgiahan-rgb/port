import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { blankDay, db, defaultSettings, importBackup, type Backup, type DayLog, type InBodyEntry, type Measurement, type Session, type Settings } from './db';
import type { ISODate } from './lib/date';

/**
 * One in-memory copy of everything the screens show. Every change updates it first (the UI re-renders at once),
 * then writes to IndexedDB on this device and, when the page runs as a Claude artifact, to the viewer's private
 * Claude database so the phone and the iPad stay in step. Photos stay on the device.
 */

export interface AppData {
  settings: Settings;
  days: Map<ISODate, DayLog>;
  sessions: Session[];
  measurements: Measurement[];
  inbody: InBodyEntry[];
  lastPhoto: ISODate | undefined;
}

interface Inner extends Omit<AppData, 'settings'> { settings: Settings | null }

export type SyncState = 'off' | 'connecting' | 'on' | 'error';

export interface Status {
  loaded: boolean;
  /** IndexedDB on this device works. */
  local: boolean;
  sync: SyncState;
  /** The first answer from the Claude database has arrived (or there is none to wait for). */
  remoteChecked: boolean;
  saveError: string | null;
}

export interface Actions {
  setup: (startDate: ISODate) => void;
  patchDay: (date: ISODate, fn: (d: DayLog) => void) => void;
  patchSettings: (fn: (s: Settings) => void) => void;
  putMeasurement: (m: Measurement) => void;
  putInBody: (e: InBodyEntry) => void;
  addSession: (s: Session) => void;
  patchSession: (id: number, fn: (s: Session) => void) => void;
  removeSession: (id: number) => void;
  photoAdded: (date: ISODate) => void;
  /** Replace everything with a backup (keeps working when this device cannot store data). */
  importAll: (b: Backup) => Promise<void>;
  clearError: () => void;
}

interface Ctx { data: AppData | null; status: Status; actions: Actions }
const StoreCtx = createContext<Ctx | null>(null);

export function useStore(): Ctx {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('StoreProvider missing');
  return c;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const SAVE_ERR = 'Chưa lưu được trên máy này. Dữ liệu vẫn còn tới khi đóng trang.';

// ---------- remote (Claude artifact db) ----------

interface RemoteDoc { id: string; exists: boolean; data(): Record<string, unknown> | undefined }
interface RemoteCol {
  doc(id: string): { set(d: Record<string, unknown>): Promise<void> };
  onSnapshot(next: (s: { docs: RemoteDoc[]; metadata: { fromCache: boolean } }) => void, err?: (e: { code: string }) => void): () => void;
}
type ClaudeUse = (name: string) => Promise<unknown>;

function claudeUse(): ClaudeUse | null {
  const c = (window as unknown as { claude?: { use?: ClaudeUse } }).claude;
  return typeof c?.use === 'function' ? c.use.bind(c) : null;
}

const dayDoc = (d: ISODate) => `d-${d}`;
const sessDoc = (s: Session) => `s-${s.startedAt}`;

export function StoreProvider({ children }: { children: ReactNode }) {
  const ref = useRef<Inner>({ settings: null, days: new Map(), sessions: [], measurements: [], inbody: [], lastPhoto: undefined });
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState<Status>({ loaded: false, local: true, sync: 'off', remoteChecked: false, saveError: null });
  const col = useRef<RemoteCol | null>(null);
  const pending = useRef(new Map<string, Record<string, unknown>>());
  const busy = useRef(new Set<string>());
  const localOk = useRef(true);

  const commit = useCallback((next: Partial<Inner>) => {
    ref.current = { ...ref.current, ...next };
    setTick((t) => t + 1);
  }, []);

  const local = useCallback((job: () => Promise<unknown>) => {
    if (!localOk.current) return;
    try {
      job().catch(() => setStatus((s) => ({ ...s, saveError: SAVE_ERR })));
    } catch {
      setStatus((s) => ({ ...s, saveError: SAVE_ERR }));
    }
  }, []);

  /** One write at a time per remote document; a burst of taps becomes one write. */
  const push = useCallback((id: string, body: Record<string, unknown>) => {
    if (!col.current) return;
    pending.current.set(id, body);
    if (busy.current.has(id)) return;
    busy.current.add(id);
    window.setTimeout(async () => {
      while (pending.current.has(id) && col.current) {
        const b = pending.current.get(id) as Record<string, unknown>;
        pending.current.delete(id);
        try {
          await col.current.doc(id).set(b);
        } catch {
          setStatus((s) => ({ ...s, sync: 'error' }));
        }
      }
      busy.current.delete(id);
    }, 400);
  }, []);

  const profileBody = useCallback(() => {
    const { settings, measurements, inbody } = ref.current;
    return clone({ settings, measurements, inbody, updatedAt: settings?.updatedAt ?? 0 }) as Record<string, unknown>;
  }, []);

  const loadLocal = useCallback(async () => {
    try {
      // A sandboxed frame can leave IndexedDB hanging: give up after 4 s and keep going in memory.
      const [settings, days, sessions, measurements, inbody, last] = await Promise.race([
        Promise.all([
          db.settings.get('app'), db.days.toArray(), db.sessions.toArray(),
          db.measurements.orderBy('date').toArray(), db.inbody.orderBy('date').toArray(), db.photos.orderBy('date').last(),
        ]),
        new Promise<never>((_, rej) => window.setTimeout(() => rej(new Error('timeout')), 4000)),
      ]);
      commit({
        settings: settings ? { ...defaultSettings(settings.startDate), ...settings } : null,
        days: new Map(days.map((d) => [d.date, d])), sessions, measurements, inbody, lastPhoto: last?.date,
      });
      return true;
    } catch {
      localOk.current = false;
      setStatus((s) => ({ ...s, local: false }));
      return false;
    }
  }, [commit]);

  const applyRemote = useCallback((docs: RemoteDoc[], fromCache: boolean, firstFull: boolean) => {
    const cur = ref.current;
    const days = new Map(cur.days);
    let sessions = [...cur.sessions];
    let { settings, measurements, inbody } = cur;
    let changed = false;
    const seen = new Set<string>();
    const writes: (() => Promise<unknown>)[] = [];

    for (const d of docs) {
      const body = d.data();
      if (!d.exists || !body) continue;
      seen.add(d.id);
      const at = Number(body.updatedAt ?? 0);
      if (d.id === 'profile') {
        const rs = body.settings as Settings | null;
        if (rs && at > (settings?.updatedAt ?? 0)) {
          settings = { ...defaultSettings(rs.startDate), ...clone(rs), key: 'app', updatedAt: at };
          const byDate = <T extends { date: string }>(mine: T[], theirs: T[]) => {
            const m = new Map(mine.map((x) => [x.date, x]));
            for (const x of theirs) m.set(x.date, x);
            return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
          };
          measurements = byDate(measurements, clone((body.measurements as Measurement[]) ?? []));
          inbody = byDate(inbody, clone((body.inbody as InBodyEntry[]) ?? []));
          const s = settings, ms = measurements, ib = inbody;
          writes.push(() => db.transaction('rw', db.settings, db.measurements, db.inbody, async () => {
            await db.settings.put(s); await db.measurements.bulkPut(ms); await db.inbody.bulkPut(ib);
          }));
          changed = true;
        }
      } else if (d.id.startsWith('d-')) {
        const date = d.id.slice(2);
        if (at > (days.get(date)?.updatedAt ?? 0)) {
          const day = { ...blankDay(date), ...clone(body), date } as DayLog;
          days.set(date, day);
          writes.push(() => db.days.put(day));
          changed = true;
        }
      } else if (d.id.startsWith('s-')) {
        const startedAt = Number(d.id.slice(2));
        const mine = sessions.find((s) => s.startedAt === startedAt);
        if (at > (mine?.updatedAt ?? 0)) {
          if (body.deleted) {
            if (mine) {
              sessions = sessions.filter((s) => s !== mine);
              writes.push(() => db.sessions.delete(mine.id as number));
              changed = true;
            }
          } else {
            const s = { ...clone(body), id: mine?.id ?? startedAt, startedAt } as Session;
            sessions = mine ? sessions.map((x) => (x === mine ? s : x)) : [...sessions, s];
            writes.push(() => db.sessions.put(s));
            changed = true;
          }
        }
      }
    }
    if (changed) {
      commit({ days, sessions, settings, measurements, inbody });
      for (const w of writes) local(w);
    }

    // After the first full answer, send what this device has that the store lacks or holds older.
    if (firstFull && !fromCache) {
      const remoteAt = new Map(docs.filter((d) => d.exists).map((d) => [d.id, Number(d.data()?.updatedAt ?? 0)]));
      const now = ref.current;
      if (now.settings && (now.settings.updatedAt ?? 0) > (remoteAt.get('profile') ?? -1)) push('profile', profileBody());
      for (const day of now.days.values()) {
        if (!seen.has(dayDoc(day.date)) || (day.updatedAt ?? 0) > (remoteAt.get(dayDoc(day.date)) ?? 0)) push(dayDoc(day.date), clone(day) as unknown as Record<string, unknown>);
      }
      for (const s of now.sessions) {
        if (!seen.has(sessDoc(s)) || (s.updatedAt ?? 0) > (remoteAt.get(sessDoc(s)) ?? 0)) push(sessDoc(s), clone(s) as unknown as Record<string, unknown>);
      }
    }
  }, [commit, local, push, profileBody]);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let alive = true;
    (async () => {
      await loadLocal();
      if (!alive) return;
      const use = claudeUse();
      setStatus((s) => ({ ...s, loaded: true, sync: use ? 'connecting' : 'off', remoteChecked: !use }));
      if (!use) return;
      try {
        const [rdb, user] = (await Promise.all([use('db'), use('user')])) as [
          { collection(p: string): RemoteCol } | null, { id(): Promise<string | null> } | null,
        ];
        const uid = rdb && user ? await user.id() : null;
        if (!alive) return;
        if (!rdb || !uid) { setStatus((s) => ({ ...s, sync: 'off', remoteChecked: true })); return; }
        col.current = rdb.collection(`data/users/${uid}`);
        let first = true;
        unsub = col.current.onSnapshot(
          (snap) => {
            applyRemote(snap.docs, snap.metadata.fromCache, first);
            if (!snap.metadata.fromCache) {
              first = false;
              setStatus((s) => ({ ...s, sync: 'on', remoteChecked: true }));
            }
          },
          () => setStatus((s) => ({ ...s, sync: 'error', remoteChecked: true })),
        );
      } catch {
        setStatus((s) => ({ ...s, sync: 'off', remoteChecked: true }));
      }
    })();
    // Never wait more than 8 s for another device's data before letting setup continue.
    const t = window.setTimeout(() => setStatus((s) => ({ ...s, remoteChecked: true })), 8000);
    return () => { alive = false; unsub?.(); window.clearTimeout(t); };
  }, [loadLocal, applyRemote]);

  const actions = useMemo<Actions>(() => ({
    setup(startDate) {
      const settings = { ...defaultSettings(startDate), updatedAt: Date.now() };
      commit({ settings });
      local(() => db.settings.put(settings));
      push('profile', profileBody());
    },
    patchDay(date, fn) {
      const d = clone(ref.current.days.get(date) ?? blankDay(date));
      fn(d);
      d.updatedAt = Date.now();
      const days = new Map(ref.current.days);
      days.set(date, d);
      commit({ days });
      local(() => db.days.put(d));
      push(dayDoc(date), clone(d) as unknown as Record<string, unknown>);
    },
    patchSettings(fn) {
      const cur = ref.current.settings;
      if (!cur) return;
      const s = clone(cur);
      fn(s);
      s.updatedAt = Date.now();
      commit({ settings: s });
      local(() => db.settings.put(s));
      push('profile', profileBody());
    },
    putMeasurement(m) {
      const measurements = [...ref.current.measurements.filter((x) => x.date !== m.date), m].sort((a, b) => a.date.localeCompare(b.date));
      const settings = ref.current.settings ? { ...ref.current.settings, updatedAt: Date.now() } : null;
      commit({ measurements, settings });
      local(() => db.measurements.put(m));
      if (settings) local(() => db.settings.put(settings));
      push('profile', profileBody());
    },
    putInBody(e) {
      const inbody = [...ref.current.inbody.filter((x) => x.date !== e.date), e].sort((a, b) => a.date.localeCompare(b.date));
      const settings = ref.current.settings ? { ...ref.current.settings, updatedAt: Date.now() } : null;
      commit({ inbody, settings });
      local(() => db.inbody.put(e));
      if (settings) local(() => db.settings.put(settings));
      push('profile', profileBody());
    },
    addSession(s) {
      const x = { ...s, updatedAt: Date.now() };
      commit({ sessions: [...ref.current.sessions, x] });
      local(() => db.sessions.put(x));
      push(sessDoc(x), clone(x) as unknown as Record<string, unknown>);
    },
    patchSession(id, fn) {
      const cur = ref.current.sessions.find((s) => s.id === id);
      if (!cur) return;
      const x = clone(cur);
      fn(x);
      x.updatedAt = Date.now();
      commit({ sessions: ref.current.sessions.map((s) => (s.id === id ? x : s)) });
      local(() => db.sessions.put(x));
      push(sessDoc(x), clone(x) as unknown as Record<string, unknown>);
    },
    removeSession(id) {
      const cur = ref.current.sessions.find((s) => s.id === id);
      if (!cur) return;
      commit({ sessions: ref.current.sessions.filter((s) => s.id !== id) });
      local(() => db.sessions.delete(id));
      push(sessDoc(cur), { deleted: true, updatedAt: Date.now() });
    },
    photoAdded(date) {
      if (!ref.current.lastPhoto || date > ref.current.lastPhoto) commit({ lastPhoto: date });
    },
    async importAll(b) {
      if (!b || b.app !== 'suki-shape' || !Array.isArray(b.days) || !Array.isArray(b.sessions)) {
        throw new Error('File này không phải bản sao lưu của Suki Shape.');
      }
      const at = Date.now();
      const settings = b.settings ? { ...defaultSettings(b.settings.startDate), ...b.settings, key: 'app' as const, updatedAt: at } : ref.current.settings;
      const days = new Map(b.days.map((d) => [d.date, { ...d, updatedAt: at }]));
      const sessions = b.sessions.map((s) => ({ ...s, id: s.id ?? s.startedAt, updatedAt: at }));
      const byDate = <T extends { date: string }>(x: T[] = []) => [...x].sort((p, q) => p.date.localeCompare(q.date));
      const old = ref.current.sessions;
      commit({ settings, days, sessions, measurements: byDate(b.measurements), inbody: byDate(b.inbody) });
      if (localOk.current) {
        try {
          await importBackup({ ...b, settings: settings ?? undefined, days: [...days.values()], sessions });
          const last = await db.photos.orderBy('date').last();
          commit({ lastPhoto: last?.date });
        } catch {
          setStatus((s) => ({ ...s, saveError: SAVE_ERR }));
        }
      }
      push('profile', profileBody());
      for (const d of days.values()) push(dayDoc(d.date), clone(d) as unknown as Record<string, unknown>);
      for (const s of sessions) push(sessDoc(s), clone(s) as unknown as Record<string, unknown>);
      for (const s of old) if (!sessions.some((x) => x.startedAt === s.startedAt)) push(sessDoc(s), { deleted: true, updatedAt: at });
    },
    clearError() { setStatus((s) => ({ ...s, saveError: null })); },
  }), [commit, local, push, profileBody]);

  const data = useMemo<AppData | null>(() => {
    const c = ref.current;
    return c.settings ? { ...c, settings: c.settings } : null;
    // tick is the change signal for the ref.
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => ({ data, status, actions }), [data, status, actions]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
