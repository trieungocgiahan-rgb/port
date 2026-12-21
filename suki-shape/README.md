# Suki Shape

A 6-month training companion. Vietnamese UI, mobile-first, local-first PWA: no account, works offline, installs to the iPhone/iPad home screen.

- **Hôm nay** (home): today's workout is picked automatically from the weekday and plan week, plus one-tap logs for protein, water, sleep, steps, "no sugary drinks" and optional weight.
- **Workout mode**: one exercise per screen, prefilled from last time, double progression ("Lên tạ nhé"), auto rest timer, PBs on finish.
- **Lịch**: the week, missed workouts (rescheduled without guilt), weekly summary, a 26-week overview, the weekly "bữa tự do" (free meal) at 5 of 6 workouts.
- **Tiến độ**: PBF/SMM against the baseline InBody, a 7-day average weight, measurements, strength charts, photo compare, editable goals.
- **Coach**: rule-based tips, and optional Claude chat if you paste an Anthropic API key (stored only on the device).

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

Everything is stored in IndexedDB on the device (Dexie). Back up with **Cài đặt → Xuất file JSON** and restore with **Nhập từ file**. The export never includes the API key. Coach chat sends the last 14 days, the plan and the goals to Anthropic only when you send a message.
