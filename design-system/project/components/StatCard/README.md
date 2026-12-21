# StatCard

A white card for one area's daily number: lowercase title, a little candy tag, the big number, a bar and one friendly hint.

**Markup.** `<section class="cj-card cj-stat cj-area-protein">` holding `.cj-stat-head` (`h3.cj-stat-title` + optional `span.cj-stat-tag`), `p.cj-stat-num` with the unit in `<small>`, a `ProgressBar`, and one `cj-muted` hint line. The consumer gives the area, title, value, goal and hint.

**Rules**
- Titles are product-name short and benefit-first: "đạm đủ chưa", "ngủ ngon", "tim khoẻ", "tiến độ".
- Number in Baloo 2 36/44 700 `ink` with tabular figures; unit in Be Vietnam Pro `ink-muted`. The candy appears only in the tag and the bar: the card itself stays `card`.
- The hint suggests, never scolds: "thêm một hũ sữa chua là vừa đẹp", not "bạn thiếu 18 g đạm".
