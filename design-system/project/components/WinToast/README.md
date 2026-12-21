# WinToast

A pill-shaped message that celebrates a small win, with a candy gem in the area's colour.

**Markup.** `<div class="cj-toast cj-area-legs" role="status"><span class="cj-toast-gem" aria-hidden="true"></span>lên tạ rồi đó 🍬</div>`. Add `cj-pop-in` when it appears. The consumer gives the area and the line.

**Rules**
- One short lowercase line, at most one emoji, no exclamation pile-ups.
- Celebrate what happened ("lên tạ rồi đó", "7 ngày liền rồi đó"), never what didn't. Missed days get a rest-day line in `cj-area-sleep`: "nghỉ cũng là tập, mai mình quay lại".
- Show one at a time near the bottom, for about 3 seconds; `role="status"` announces it.
