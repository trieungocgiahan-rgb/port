# ProgressBar

A 16px candy bar, fully rounded, for weekly totals and lists where a ring would be too big.

**Markup.** Inside an area class:
```html
<div class="cj-bar" role="progressbar" aria-label="thân trên" aria-valuemin="0" aria-valuemax="3" aria-valuenow="2">
  <div class="cj-bar-fill" style="width:66.7%"></div>
</div>
```
The consumer gives the width, the ARIA values and a text row above it: the label left in `label` weight, the "2 / 3 buổi" count right in `ink-muted` with `cj-num`.

**Rules**
- Track `card-soft`, fill `--area-pop` with the sheen, height `bar-height`, `radius-pill`.
- Always print the count as text; the bar is the picture, not the data.
- Stack bars 18px apart inside a `cj-card`. Fill over `dur-fill`, `ease-spring`; set directly under reduced motion.
