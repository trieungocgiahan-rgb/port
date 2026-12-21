import { lazy, Suspense, useEffect, useState } from 'react';
import { db, defaultSettings, importBackup } from './db';
import { useData, useHashRoute, useToday } from './data';
import { Icon, ToastHost } from './components/ui';
import { SettingsSheet } from './components/sheets';
import Today from './screens/Today';
import Calendar from './screens/Calendar';
import Coach from './screens/Coach';
import Workout from './screens/Workout';
import { dayMonth } from './lib/date';

// Recharts is only needed on the progress tab, so it loads on first visit.
const Progress = lazy(() => import('./screens/Progress'));

const TABS = [
  { id: 'hom-nay', label: 'Hôm nay', icon: 'today' },
  { id: 'lich', label: 'Lịch', icon: 'calendar' },
  { id: 'tien-do', label: 'Tiến độ', icon: 'progress' },
  { id: 'coach', label: 'Coach', icon: 'coach' },
];

export default function App() {
  return (
    <ToastHost>
      <Shell />
    </ToastHost>
  );
}

function Shell() {
  const data = useData();
  const todayISO = useToday();
  const [route, go] = useHashRoute();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [noStorage, setNoStorage] = useState(false);
  useEffect(() => { db.open().catch(() => setNoStorage(true)); }, []);

  const theme = data?.settings.theme ?? 'auto';
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const t = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = t;
      document.querySelector('meta[name="theme-color"]:not([media])')?.remove();
      const m = document.createElement('meta');
      m.name = 'theme-color';
      m.content = t === 'dark' ? '#1e1726' : '#e9e1f5';
      document.head.append(m);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  if (noStorage) {
    return (
      <main className="mx-auto max-w-md min-h-dvh px-5 grid content-center">
        <div className="card grid gap-2" role="alert">
          <h1 className="t-title">Trình duyệt đang chặn lưu dữ liệu</h1>
          <p>Suki Shape lưu mọi thứ ngay trên máy. Hãy tắt chế độ ẩn danh, hoặc mở app bằng Safari/Chrome thường.</p>
        </div>
      </main>
    );
  }
  if (data === undefined) return <div className="min-h-dvh" aria-busy="true" />;
  if (data === null) return <Setup todayISO={todayISO} />;

  const m = /^tap-(\d+)$/.exec(route);
  const inWorkout = !!m;
  const screen = route;
  const tab = TABS.some((t) => t.id === screen) ? screen : 'hom-nay';

  return (
    <>
      <main className={`mx-auto w-full max-w-xl ${inWorkout ? "" : "md:max-w-4xl"} px-4 pt-[calc(16px+env(safe-area-inset-top))] ${inWorkout ? 'pb-8' : 'pb-[calc(96px+env(safe-area-inset-bottom))]'}`}>
        {inWorkout ? (
          <Workout data={data} id={Number(m?.[1])} go={go} />
        ) : tab === 'lich' ? (
          <Calendar data={data} todayISO={todayISO} />
        ) : tab === 'tien-do' ? (
          <Suspense fallback={<p className="meta p-6">Đang mở…</p>}><Progress data={data} todayISO={todayISO} /></Suspense>
        ) : tab === 'coach' ? (
          <Coach data={data} todayISO={todayISO} go={go} openSettings={() => setSettingsOpen(true)} />
        ) : (
          <Today data={data} todayISO={todayISO} go={go} openSettings={() => setSettingsOpen(true)} />
        )}
      </main>
      {!inWorkout && (
        <nav className="tabbar" aria-label="Chuyển trang">
          {TABS.map((t) => (
            <button key={t.id} type="button" className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => { go(t.id); window.scrollTo(0, 0); }}>
              <span className="tab-pill"><Icon name={t.icon} /></span>
              {t.label}
            </button>
          ))}
        </nav>
      )}
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={data.settings} />
    </>
  );
}

function Setup({ todayISO }: { todayISO: string }) {
  const [start, setStart] = useState(todayISO);
  const [err, setErr] = useState('');
  return (
    <main className="mx-auto max-w-md min-h-dvh px-5 py-10 grid content-center gap-6">
      <section className="jar a-legs">
        <div className="jar-lid" />
        <span className="jar-blob" style={{ width: 170, height: 170, right: -50, top: 20 }} />
        <span className="jar-blob" style={{ width: 70, height: 70, right: 100, top: 140 }} />
        <div className="p-6 grid gap-3">
          <p className="label">6 tháng · 4 buổi tạ + 2 buổi cardio mỗi tuần</p>
          <h1 className="t-display">Suki Shape</h1>
          <p>Mở app là thấy việc hôm nay. Không cần tài khoản, mọi thứ lưu trên máy này.</p>
        </div>
      </section>
      <div className="card grid gap-4">
        <label className="field">
          <span>Ngày bắt đầu</span>
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <button type="button" className="btn btn-lg btn-block a-legs" onClick={() => db.settings.put(defaultSettings(start || todayISO))}>
          Bắt đầu {start === todayISO ? 'hôm nay' : `ngày ${dayMonth(start)}`}
        </button>
        <label className="btn btn-ghost meta cursor-pointer">
          Đã có bản sao lưu? Nhập file
          <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try { await importBackup(JSON.parse(await f.text())); } catch (x) { setErr(x instanceof Error ? x.message : 'Không đọc được file'); }
          }} />
        </label>
        {err && <p className="label" role="alert">{err}</p>}
      </div>
    </main>
  );
}
