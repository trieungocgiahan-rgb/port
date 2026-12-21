# Chip

A little gummy: a pill toggle for filters and quick picks, 44px tall, that fills with its area's candy when on.

**Markup.** `<button class="cj-chip" aria-pressed="false">label</button>` inside a `role="group"` with an `aria-label`. Area class on the chip or an ancestor. Optional `<span class="cj-chip-dot"></span>` before the label shows the area's pop colour when the chip names an area.

**States**
- off: `card-soft` fill, `ink` label.
- on (`aria-pressed="true"` or `.is-on`): `--area` candy fill with sheen, `on-candy` label, a 2px inset ring in `--area-pop`. On and off differ in fill lightness *and* the ring, not hue alone.

**Rules**
- Labels are one or two lowercase words: "chân", "thân trên", "30 g".
- Keep 8px (`space-2`) between chips; wrap, never scroll a single row off-screen without a hint.
- Do not use a chip as the main action; that is a `Button`.
