# JarCard

The big "candy jar" card for today's workout: full width, filled with the area's candy, a striped lid band across the top and the session name huge in lowercase.

**Markup**
```html
<article class="cj-jar cj-area-legs" aria-labelledby="today">
  <div class="cj-jar-lid" aria-hidden="true"></div>
  <span class="cj-jar-blob" style="width:120px;height:120px;right:-30px;top:40px" aria-hidden="true"></span>
  <div class="cj-jar-body">
    <p class="cj-jar-kicker">hôm nay · thứ hai</p>
    <h2 class="cj-jar-name" id="today">chân căng</h2>
    <div class="cj-jar-meta"><span class="cj-jar-pill">45 phút</span><span class="cj-jar-pill">6 bài</span></div>
    <button class="cj-btn cj-btn--lg cj-btn--block">bắt đầu thôi</button>
  </div>
</article>
```
The consumer gives the area class, the session name, 1–3 meta pills and one button. Blobs are optional decoration: up to two, placed at the right edge, never under the name.

**Rules**
- One jar card per screen, at the top of home. It is the only full-candy surface on that screen.
- The name is benefit-first and short (2–4 words): "chân căng", "lưng thẳng vai xinh", "tim khoẻ bơi xa". It sits in `display-xl` (44/52 Baloo 2 700), `on-candy`; keep it to two lines at most.
- Top corners are `radius-lid` (40px), bottom `radius-card` (28px). The lid is `--area-pop` with the sheen and soft vertical ridges.
- When the workout is finished, add `cj-wobble` once and swap the button copy to a small win ("giỏi ghê, xong rồi đó"). Rest days use `cj-area-sleep`.
