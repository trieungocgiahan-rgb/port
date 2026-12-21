# ProgressRing

A thick, round-capped ring in the area's candy that fills like a gummy ring, with the number in the middle.

**Markup.** Inside an area class:
```html
<div class="cj-ring" role="img" aria-label="đạm hôm nay: 92 / 110 g">
  <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
    <circle class="cj-ring-track" cx="64" cy="64" r="50"/>
    <circle class="cj-ring-fill"  cx="64" cy="64" r="50" stroke-dasharray="314.16" stroke-dashoffset="(1 − p) × 314.16"/>
    <circle class="cj-ring-sheen" cx="64" cy="64" r="53" stroke-dasharray="333.01" stroke-dashoffset="(1 − p × 0.92) × 333.01"/>
  </svg>
  <div class="cj-ring-label"><span class="cj-ring-value">92</span><span class="cj-ring-unit">/ 110 g</span></div>
</div>
```
The consumer gives the progress `p` (0–1, clamped), the value text, the unit / goal and the `aria-label`.

**Rules**
- Stroke is `ring-stroke` (14px), round caps. The track is the area's light candy at 55%, the fill its pop, the sheen a thin `sheen` arc along the outer edge.
- Always show the number in the middle (`title` size, `ink`, tabular figures) and the goal under it (`ink-muted`). Several pops are under 3:1 against `bg`, so the ring is never the only carrier of the value.
- Fill animates over `dur-fill` with `ease-spring`; under reduced motion set the final offset directly.
- Over 100%: clamp the ring at full and say it in the copy ("vượt mục tiêu rồi"), never a second lap.
