# Button

A fully pill-shaped button in the area's candy, with a soft white sheen across its top like a gummy catching light.

**Markup.** `<button class="cj-btn">label</button>`. Put the area class (`cj-area-legs`, `cj-area-upper`, `cj-area-cardio`, `cj-area-protein`, `cj-area-sleep`) on the button or on any ancestor; with none it is bubblegum pink.

**Variants**
- default: `--area-btn` fill, `--area-on-btn` label, coloured `--area-shadow`. Pop areas use `on-pop` (deep plum); thân trên uses `lilac-deep` with white `on-deep`, the only white-text button.
- `cj-btn--soft`: `card` fill, `ink` label, `shadow-card`. For the second action next to a candy button.
- `cj-btn--quiet`: `card-soft` fill, no sheen, no shadow. For skip / cancel.
- `cj-btn--lg` (56px tall, 18px label) and `cj-btn--block` (full width) for the one main action on a screen.

**Rules**
- One candy button per view. Everything else is soft or quiet.
- Labels are short, lowercase, verb-first: "bắt đầu thôi", "ghi bữa ăn", "đi ngủ sớm". No "OK", no "Submit".
- Never put white text on pink, mint, coral or butter: it fails contrast.
- Min height `tap-min` (44px). Tap springs 0.96 → 1 over `dur-tap` with `ease-spring`; add `cj-wobble` once when a workout finishes. Both are off under reduced motion.
- Focus: 3px `focus` outline, 3px offset.
