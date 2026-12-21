# Suki Shape

A 6-month training companion. Vietnamese UI, mobile-first, local-first PWA: no account, works offline, installs to the iPhone/iPad home screen.

- **Hôm nay** (home): today's workout is picked automatically from the weekday and plan week, plus one-tap logs for protein, water, sleep, steps, "no sugary drinks" and optional weight.
- **Workout mode**: one exercise per screen, prefilled from last time, double progression ("Lên tạ nhé"), auto rest timer, PBs on finish.
- **Lịch**: the week, missed workouts (rescheduled without guilt), weekly summary, a 26-week overview, the weekly "bữa tự do" (free meal) at 5 of 6 workouts.
- **Tiến độ**: PBF/SMM against the baseline InBody, a 7-day average weight, measurements, strength charts, photo compare, editable goals.
- **Coach**: rule-based tips, plus a chat with Claude when the app runs as a Claude artifact (built-in `sample`, no API key). Elsewhere only the tips show.

The whole plan (schedule, exercises, cues, swaps, deload weeks, targets, baseline) lives in `src/plan.ts`.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for progression, schedule and coach rules
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ locally
```

## Deploy (Netlify)

The repo root has a `netlify.toml` that builds this folder. Connect the repo in Netlify and deploy; no settings needed. To deploy by hand: `npm run build`, then drag `dist/` onto Netlify Drop.

The build uses relative paths (`base: './'`), so `dist/` also works from any sub-folder or static host.

## Data

- **On the device**: IndexedDB (Dexie, database `suki-shape`) is the local cache. Every change updates the screen first, then saves; a failed save shows a short notice.
- **Sync (Claude artifact only)**: the artifact's private database keeps one document per day (`d-YYYY-MM-DD`), one per workout (`s-<start time>`) and one `profile` (settings, measurements, InBody) under `data/users/<your id>/`, each with `updatedAt`. On load the newest copy wins, so the phone and the iPad stay in step. Outside the viewer, Settings says "Đang lưu trên máy này".
- **Photos** stay on the device only.
- **Backup**: Cài đặt → Sao chép bản sao lưu (or Xuất file JSON outside the viewer); restore with Nhập từ file.
- **Coach chat** sends the plan, goals and a summary of the last 14 days with each question; nothing is stored.
