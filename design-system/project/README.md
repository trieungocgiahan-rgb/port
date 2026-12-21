A playful "vintage candy jar" wellness system for Gen Z girls: fun, glossy, a little luxe. Every screen should feel like opening a jar of gummies, never like a clinic or a hardcore gym. The app has its own identity: use no real brand's name, logo, wordmark, spiral motif or product imagery. There is no logo yet: set the name in `display` type, lowercase.

## Content fundamentals

- **Language:** Vietnamese. Write it the way a close friend texts: short, warm, a bit cheeky.
- **Case:** lowercase wherever possible: titles, buttons, chips, toasts. Body copy is sentence case.
- **Titles are product names:** short and benefit-first. "chân căng", "lưng thẳng vai xinh", "đạm đủ chưa", "ngủ ngon", "tiến độ". Not "Leg Day Workout" or "Protein Tracker".
- **Buttons are verbs:** "bắt đầu thôi", "ghi bữa ăn", "đi ngủ sớm", "để sau nha".
- **Celebrate small wins:** "lên tạ rồi đó 🍬", "đủ đạm hôm nay rồi nha", "7 ngày liền rồi đó ✨". **At most one emoji per message.**
- **Never shame.** A missed day is a rest day: "nghỉ cũng là tập, mai mình quay lại". Hints suggest, they do not scold: "thêm một hũ sữa chua là vừa đẹp", not "bạn thiếu 18 g đạm".
- No medical or gym jargon on the surface: "tạ vừa" not "RPE 7"; "đạm" not "macro".

## Visual foundations

### Colour
- Page is `bg` (soft lavender; deep plum in dark). Cards are `card`, quiet tiles `card-soft`. Text is `ink`, secondary text `ink-muted`. Dark-mode `ink` is a softened off-white (#ece4f5, ≥ 11:1) rather than near-white, so light text on plum does not halate.
- **One candy per area**, used as flat, saturated fields. Put the area class on a container (`cj-area-legs`, `cj-area-upper`, `cj-area-cardio`, `cj-area-protein`, `cj-area-sleep`) and components pick up `--area`, `--area-pop`, `--area-btn`, `--area-on-btn`, `--area-shadow`:

| area | field | pop | button | label on button |
| --- | --- | --- | --- | --- |
| chân / glutes | `pink` | `pink-pop` | `pink-pop` | `on-pop` |
| thân trên | `lilac` | `lilac-pop` | `lilac-deep` | `on-deep` (white) |
| cardio / bơi | `mint` | `mint-pop` | `mint-pop` | `on-pop` |
| dinh dưỡng / protein | `coral` | `coral-pop` | `coral-pop` | `on-pop` |
| ngủ / nghỉ | `butter` | `butter-pop` | `butter-pop` | `on-pop` |

- **Contrast (WCAG AA) is fixed by these pairings; keep them.**
  - Plum `on-candy` on every light candy field (5.5–9.8:1). White on a light candy field fails.
  - `on-pop` (a deeper plum, #241c2b) on pop fills (5.3–10.7:1). Plain `ink` on light `pink-pop` is only 4.32:1, so it is not used for pop labels.
  - White appears only on `lilac-deep` (5.26:1). Light `lilac-pop` takes neither white (4.23:1) nor plum (2.89:1) as text, so the thân trên button uses `lilac-deep`, a darker violet added for this. White on `pink-pop`, `mint-pop` or `coral-pop` fails (2.2–2.8:1).
  - Several pops are under 3:1 against `bg` as marks, so rings and bars always carry their number in text.
  - `butter-pop` is also an addition: the brief gives sleep no pop, and rings need one.
- In dark mode the candies step slightly brighter (dark values in `tokens.json`); light candy fields still take plum `on-candy`.

### Type
- **Both faces must carry the full Vietnamese set** (the `vietnamese` subset: ẳ ế ộ ữ …). A face without it drops those letters to a system fallback mid-word, and the mixed glyphs are what make text tiring to read. Never swap in a face that lacks it.
- Headings and big numbers: `display` family (Baloo 2; Nunito fallback, also Vietnamese-complete), **always lowercase**: `display-xl` 44/52 700 (jar card name), `display-lg` 36/44 700 (one screen title), `heading` 32/40 600, `title` 24/32 600. Use 700 only at 36px and up; smaller sizes take 600 so the counters stay open. Add `cj-title` / `cj-lower` to force lowercase.
- Body and labels: `sans` family (Be Vietnam Pro, drawn for Vietnamese marks): `body` 17/26 400, `label` 16/22 600, `meta` 14/20 500 in `ink-muted`. 14px is the smallest text allowed.
- **Line height never under 1.18 for display and 1.5 for body copy:** Vietnamese stacks marks above and below the letters, and tighter leading makes lines collide. No negative letter-spacing.
- Keep running text under 60 characters a line (`cj-prose`, which also avoids one-word last lines). Titles balance their lines (`text-wrap: balance`), so "lưng thẳng / vai xinh" never leaves "xinh" alone.
- Numbers that change or sit in columns (grams, minutes, sets, the numbers inside rings) use tabular figures (`cj-num`; built into `cj-ring-value` and `cj-stat-num`), so they do not shift as they update.
- At most three weights on a screen: 400 for reading, 600 for labels and small titles, 700 for one big name or number. Bold is a signal, not a texture.
- `components/bundle.css` loads exactly those five font files in one request (Baloo 2 600/700, Be Vietnam Pro 400/500/600) with `display=swap`. Google serves only the subsets a page uses. In an app, add `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`, or self-host the same five files.

### Shape and surface
- Everything is rounded. Cards `radius-card` (28px), inner tiles `radius-tile` (16px), buttons, chips and bars `radius-pill`.
- **Gummy sheen:** pop buttons, chips that are on, bars, ring arcs and the jar lid carry a soft white gradient from `sheen` at the top to clear at about 55%, like a gummy catching light. Use the `cj-sheen` utility or the built-in component styles; never a full glossy reflection.
- **Coloured shadows, never grey:** `shadow-card` (plum-tinted) under cards; `shadow-pink` … `shadow-butter` under that area's button or jar card.
- **Today's workout is a candy jar** (`JarCard`): full width, area-coloured, a striped lid band and 40px `radius-lid` top corners, the session name huge in lowercase.
- Spacing steps: `space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 24 · `space-6` 32 · `space-7` 48. Phone side margin `space-4`, card padding `space-5`, jar card padding `space-6`.

### Imagery
- Simple flat blobs and gummy shapes (`Blob`) in the area's candy, cropped at card edges. No stock photos, no fitness bodies, no faces.

### Motion
- Tap: a small spring, scale 0.96 → 1 over `dur-tap` with `ease-spring`.
- Finishing a workout: one jelly wobble (`cj-wobble`, `dur-wobble`) on the jar card or the finish button.
- Rings and bars fill over `dur-fill` with `ease-spring`; toasts enter with `cj-pop-in`.
- **All of it is off under `prefers-reduced-motion: reduce`:** components then render at their final state.

### States and accessibility
- Every tap target is at least `tap-min` (44px) both ways.
- Focus: a solid 3px `focus` outline at 3px offset (≥ 9.6:1 on `bg` and `card` in both themes).
- Text respects the reader's own size setting: size in `rem` in the app (the px values here are at the 16px default) and let layouts grow; never lock text size.
- On / off states change fill lightness and add a ring, never hue alone. Disabled is 50% opacity with its label kept.

## Iconography

- No icon set is defined yet. Until one is, use the label and the area's candy dot (`cj-chip-dot`) instead of icons. When icons arrive they should be rounded, 2px stroke, round caps, in `ink`.
- Emoji appear only in microcopy, at most one per message, never as icons or decoration in the UI.
