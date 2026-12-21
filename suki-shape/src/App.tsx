import { lazy, Suspense, useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store';
import { Icon, ToastHost } from './components/ui';
import { SettingsSheet } from './components/sheets';
import Today from './screens/Today';
import Calendar from './screens/Calendar';
import Coach from './screens/Coach';
import Workout from './screens/Workout';
import { dayMonth, today, type ISODate } from './lib/date';

// Recharts is only needed on the progress tab, so it loads on first visit.
const Progress = lazy(() => import('./screens/Progress'));

type Tab = 'today' | 'calendar' | 'progress' | 'coach';
const TABS: { id: Tab; hash: string; label: string; icon: string }[] = [
  { id: 'today', hash: 'hom-nay', label: 'Hôm nay', icon: 'today' },
  { id: 'calendar', hash: 'lich', label: 'Lịch', icon: 'calendar' },
  { id: 'progress', hash: 'tien-do', label: 'Tiến độ', icon: 'progress' },
  { id: 'coach', hash: 'coach', label: 'Coach', icon: 'coach' },
];

/** The screen lives in React state. The hash only mirrors it (for a reload or a shared link); nothing listens to it. */
function initialRoute(): { tab: Tab; workout: number | null } {
  let h = '';
  try { h = window.location.hash.replace(/^#\/?/, ''); } catch { /* no location in some frames */ }
  const m = /^tap-(\d+)$/.exec(h);
  if (m) return { tab: 'today', workout: Number(m[1]) };
  return { tab: TABS.find((t) => t.hash === h)?.id ?? 'today', workout: null };
}

function mirrorHash(hash: string) {
  try {
    if (window.location.hash !== `#${hash}`) window.history.replaceState(null, '', `#${hash}`);
  } catch { /* a sandboxed frame may refuse; the screen does not depend on it */ }
}

/** Today's date, refreshed when the app comes back to the foreground and every minute. */
function useToday(): ISODate {
  const [d, setD] = useState(today());
  useEffect(() => {
    const tick = () => setD(today());
    const t = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return d;
}

export default function App() {
  return (
    <StoreProvider>
      <ToastHost>
        <Shell />
      </ToastHost>
    </StoreProvider>
  );
}

function Shell() {
  const { data, status, actions } = useStore();
  const todayISO = useToday();
  const [route, setRoute] = useState(initialRoute);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { tab, workout } = route;

  useEffect(() => { mirrorHash(workout != null ? `tap-${workout}` : TABS.find((t) => t.id === tab)!.hash); }, [tab, workout]);

  const theme = data?.settings.theme ?? 'auto';
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const t = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = t;
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', t === 'dark' ? '#16111b' : '#f7f4fb'));
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  const goTab = (t: Tab) => { setRoute({ tab: t, workout: null }); window.scrollTo(0, 0); };
  const openWorkout = (id: number) => { setRoute({ tab: 'today', workout: id }); window.scrollTo(0, 0); };

  if (!status.loaded) return <div className="min-h-dvh" aria-busy="true" />;
  if (!data) {
    if (!status.remoteChecked) {
      return <main className="min-h-dvh grid place-content-center"><p className="meta" role="status">Đang tìm dữ liệu…</p></main>;
    }
    return <Setup todayISO={todayISO} />;
  }

  // A workout id from the hash that no longer exists falls back to the tabs.
  const inWorkout = workout != null && data.sessions.some((s) => s.id === workout);
  const notice = status.saveError ?? (!status.local && status.sync !== 'on' ? 'Trình duyệt này không cho lưu dữ liệu: mọi thứ sẽ mất khi đóng trang.' : null);

  return (
    <>
      <main className={`mx-auto w-full max-w-xl ${inWorkout ? '' : 'md:max-w-4xl'} px-4 pt-[calc(16px+env(safe-area-inset-top))] ${inWorkout ? 'pb-8' : 'pb-[calc(88px+env(safe-area-inset-bottom))]'}`}>
        {notice && (
          <div className="flex items-start gap-2 mb-4" role="alert">
            <p className="notice flex-1">{notice}</p>
            {status.saveError && <button type="button" className="btn btn-text !min-h-8 !py-0" onClick={actions.clearError}>Ẩn</button>}
          </div>
        )}
        {inWorkout ? (
          <Workout data={data} id={workout as number} exit={() => goTab('today')} />
        ) : tab === 'calendar' ? (
          <Calendar data={data} todayISO={todayISO} />
        ) : tab === 'progress' ? (
          <Suspense fallback={<p className="meta p-6">Đang mở…</p>}><Progress data={data} todayISO={todayISO} /></Suspense>
        ) : tab === 'coach' ? (
          <Coach data={data} todayISO={todayISO} goToday={() => goTab('today')} />
        ) : (
          <Today data={data} todayISO={todayISO} openWorkout={openWorkout} openCalendar={() => goTab('calendar')} openSettings={() => setSettingsOpen(true)} />
        )}
      </main>
      {!inWorkout && (
        <nav className="tabbar" aria-label="Chuyển trang">
          {TABS.map((t) => (
            <button key={t.id} type="button" className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => goTab(t.id)}>
              <span className="tab-pill"><Icon name={t.icon} /></span>
              {t.label}
            </button>
          ))}
        </nav>
      )}
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} data={data} />
    </>
  );
}

function Setup({ todayISO }: { todayISO: ISODate }) {
  const { actions, status } = useStore();
  const [start, setStart] = useState(todayISO);
  const [err, setErr] = useState('');
  return (
    <main className="mx-auto max-w-md min-h-dvh px-4 py-10 grid content-center gap-6">
      <div className="grid gap-2">
        <p className="meta">6 tháng · 4 buổi tạ và 2 buổi cardio mỗi tuần</p>
        <h1>Suki Shape</h1>
        <p className="muted">Mở app là thấy bài hôm nay. {status.sync === 'on' ? 'Dữ liệu đồng bộ qua tài khoản Claude.' : 'Dữ liệu lưu trên máy này.'}</p>
      </div>
      <div className="card grid gap-4">
        <label className="field">
          <span>Ngày bắt đầu</span>
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => actions.setup(start || todayISO)}>
          Bắt đầu {start === todayISO ? 'hôm nay' : `ngày ${dayMonth(start)}`}
        </button>
        <label className="btn btn-text cursor-pointer">
          Đã có bản sao lưu? Nhập file
          <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try { await actions.importAll(JSON.parse(await f.text())); } catch (x) { setErr(x instanceof Error && !(x instanceof SyntaxError) ? x.message : 'Không đọc được file này.'); }
          }} />
        </label>
        {err && <p className="notice" role="alert">{err}</p>}
      </div>
    </main>
  );
}
