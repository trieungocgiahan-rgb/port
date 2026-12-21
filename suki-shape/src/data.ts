import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db, type DayLog, type InBodyEntry, type Measurement, type Session, type Settings } from './db';
import { today, type ISODate } from './lib/date';

export interface AppData {
  settings: Settings;
  days: Map<ISODate, DayLog>;
  sessions: Session[];
  measurements: Measurement[];
  inbody: InBodyEntry[];
  lastPhoto: ISODate | undefined;
}

/** Everything except photo blobs. A 6-month plan stays well under a few hundred rows, so it is read whole. */
export function useData(): AppData | null | undefined {
  const settings = useLiveQuery(() => db.settings.get('app').then((s) => s ?? null), []);
  const days = useLiveQuery(() => db.days.toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const measurements = useLiveQuery(() => db.measurements.orderBy('date').toArray(), []);
  const inbody = useLiveQuery(() => db.inbody.orderBy('date').toArray(), []);
  const lastPhoto = useLiveQuery(async () => (await db.photos.orderBy('date').last())?.date ?? '', []);
  return useMemo(() => {
    if (settings === undefined || !days || !sessions || !measurements || !inbody || lastPhoto === undefined) return undefined;
    if (settings === null) return null;
    return { settings, days: new Map(days.map((d) => [d.date, d])), sessions, measurements, inbody, lastPhoto: lastPhoto || undefined };
  }, [settings, days, sessions, measurements, inbody, lastPhoto]);
}

/** Today's date, refreshed when the app comes back to the foreground after midnight. */
export function useToday(): ISODate {
  const [t, setT] = useState(today());
  useEffect(() => {
    const check = () => setT(today());
    document.addEventListener('visibilitychange', check);
    const id = window.setInterval(check, 60_000);
    return () => { document.removeEventListener('visibilitychange', check); window.clearInterval(id); };
  }, []);
  return t;
}

export function useHashRoute(): [string, (r: string) => void] {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'hom-nay';
  const [r, setR] = useState(read);
  useEffect(() => {
    const on = () => setR(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [r, (next: string) => { window.location.hash = `/${next}`; }];
}
