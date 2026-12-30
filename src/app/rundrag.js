// 履歴：戦績を長押しでつかんで、上下に動かして順番を入れ替える。別の日へ動かすと日付も変わる（12/30 てち。前は「↑ ↓」のボタンだった）
// ここは指の動きと見た目だけ。順番と日付を書き換えるのは app.js の placeRun（onDrop で呼ぶ）
const HOLD = 380, SLOP = 8;       // つかむまでの長押し（ミリ秒。スマホ自身の長押しより少し早く）・押している間にこれより動いたら、ただのスクロールとみなす
const EDGE = 70, SPEED = 620;     // 画面の上下の端から EDGE の中に指があると、自動で送る（1秒に SPEED まで）
let press = null, D = null, eat = 0;
export const runDragging = () => !!D;   // つかんでいる間は、画面のスクロールと「引いて更新」を止める（app.js）
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const unpress = () => { if (press) clearTimeout(press.t); press = null; };
const topOf = el => el.getBoundingClientRect().top;

export function initRunDrag({ onDrop }) {
  function lift() {
    const { el, x, y, sy } = press, list = el.closest('.run-list'); press = null;
    if (!list || !el.isConnected || Math.abs(scrollY - sy) > 2) return;
    // 開いている中身は、動かす間だけ隠す（つかんだ行は指の下に残す）
    const top0 = topOf(el);
    list.classList.add('sorting'); scrollBy(0, topOf(el) - top0);
    // 日の見出しと戦績を、上から1列に並べて考える。rest＝つかんだ行を抜いた残り、slots[k]＝rest[k] のすぐ下に入れたときの位置
    const all = [...list.querySelectorAll('.day-head, .day .run')], box = all.map(i => i.getBoundingClientRect()), from = all.indexOf(el);
    const gap = box[from].top - box[from - 1].bottom, H = box[from].height + gap, rest = all.filter(i => i !== el);
    const slots = box.filter((_, i) => i !== from).map((b, i) => b.bottom + scrollY + gap - (i >= from ? H : 0));
    D = { el, list, rest, slots, H, from, k: from - 1, sh: rest.map(() => 0), x0: x, y0: y, y, grab: y - box[from].top, first: box[0].top + scrollY, last: Math.max(...box.map(b => b.bottom)) + scrollY,
      moved: false, raf: 0, at: 0, head: document.querySelector('.appbar')?.getBoundingClientRect().bottom || 0, foot: document.querySelector('.tabs')?.getBoundingClientRect().top || innerHeight };
    navigator.vibrate?.(12);
    paint(); D.raf = requestAnimationFrame(tick);
  }
  const dayOf = i => i.closest('.day');
  // 指の位置から、つかんだ行の位置と入る場所（いちばん近い slots）を決めて、ほかの行をよける
  function paint() {
    const { el, list, rest, slots, H, from } = D, top = clamp(D.y - D.grab + scrollY, slots[0], slots.at(-1));
    if (!list.classList.contains('sorting')) { list.classList.add('sorting'); D.sh.fill(0); }  // 途中で画面が作り直されたとき
    let k = 0; for (let i = 1; i < slots.length; i++) if (Math.abs(slots[i] - top) < Math.abs(slots[k] - top)) k = i;
    D.k = k;
    rest.forEach((it, i) => { const s = i >= from && i <= k ? -H : i < from && i > k ? H : 0; if (s !== D.sh[i]) { D.sh[i] = s; it.style.transform = s ? `translateY(${s}px)` : ''; } });
    el.classList.add('lift'); el.style.transform = `translateY(${top - slots[from - 1]}px) scale(1.02)`;
    // 別の日に入るときは、その日の見出しを光らせて、つかんだ行にも日付を出す（見出しが画面の外でも分かるように）
    const day = dayOf(rest[k]), to = day === dayOf(el) ? null : day.querySelector('.day-head');
    if (D.to !== to) { D.to?.classList.remove('to'); to?.classList.add('to'); D.to = to; }
    if (to) el.dataset.to = `${to.querySelector('b').textContent}へ`; else delete el.dataset.to;
  }
  // 戦績が画面に入りきらないとき：上下の端へ持っていくと、ゆっくり送る
  function tick(now) {
    if (!D) return;
    const dt = D.at ? Math.min(.05, (now - D.at) / 1000) : 0; D.at = now;
    const up = clamp((D.head + EDGE - D.y) / EDGE, 0, 1), down = clamp((D.y - (D.foot - EDGE)) / EDGE, 0, 1);
    const roomUp = D.head + 12 - (D.first - scrollY), roomDown = D.last - scrollY - (D.foot - 12);
    const go = D.moved && up && roomUp > 0 ? -Math.min(roomUp, up * SPEED * dt) : D.moved && down && roomDown > 0 ? Math.min(roomDown, down * SPEED * dt) : 0;
    if (go) { D.rest0 = (D.rest0 || 0) + go; const px = Math.trunc(D.rest0); if (px) { D.rest0 -= px; scrollBy(0, px); paint(); } }
    D.raf = requestAnimationFrame(tick);
  }
  function clear(d) {
    d.rest.forEach((it, i) => { if (d.sh[i]) it.style.transform = ''; }); d.to?.classList.remove('to');
    d.el.classList.remove('lift', 'drop'); d.el.style.transform = ''; delete d.el.dataset.to; d.list.classList.remove('sorting');
  }
  function drop(cancel) {
    const d = D, { el, rest, slots, from } = d; cancelAnimationFrame(d.raf);
    if (d.moved) eat = Date.now() + 300;   // 離したときの「タップ」で、中身が開かないように
    if (cancel || !d.moved || d.k === from - 1) {  // 動かさなかった：元の場所へ戻すだけ（隠していた中身が出ても、行は同じ位置に）
      const top = slots[from - 1] - scrollY; D = null; clear(d); if (d.list.querySelector('.run-detail')) scrollBy(0, topOf(el) - top); return;
    }
    // 入る場所へすっと動かしてから、本当に入れ替える
    el.classList.add('drop'); el.style.transform = `translateY(${slots[d.k] - slots[from - 1]}px)`;
    D = { ...d, done: true };              // 動き終わるまでは、次をつかませない
    setTimeout(() => {
      const id = el.dataset.v, a = rest[d.k], b = rest[d.k + 1], day = dayOf(a), top = slots[d.k] - scrollY; D = null; clear(d);
      onDrop(id, { day: day.dataset.day, above: a.dataset.v, below: b && dayOf(b) === day ? b.dataset.v : undefined, up: d.k < from - 1 });
      const now = [...document.querySelectorAll('.run-list .run')].find(r => r.dataset.v === id); if (now) scrollBy(0, topOf(now) - top);  // 空になった日の見出しが消えても、行は指の下に残す
    }, 140);
  }
  document.addEventListener('pointerdown', e => {
    unpress(); if (D || !e.isPrimary || e.button) return;
    const el = e.target.closest?.('.run-list .run'); if (!el || el.closest('.run-list').querySelectorAll('.run').length < 2) return;
    press = { el, x: e.clientX, y: e.clientY, sy: scrollY, t: setTimeout(lift, HOLD) };
  });
  document.addEventListener('pointermove', e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) unpress();
    if (!D || D.done || !e.isPrimary) return;
    D.y = e.clientY; if (Math.hypot(e.clientX - D.x0, D.y - D.y0) > SLOP) D.moved = true;
    paint();
  });
  document.addEventListener('pointerup', e => { if (!e.isPrimary) return; unpress(); if (D && !D.done) drop(false); });
  document.addEventListener('pointercancel', e => { if (!e.isPrimary) return; unpress(); if (D && !D.done) drop(true); });
  // Android の長押しで出るメニューを止める（出ると、つかんだ指が外れてしまう）。マウスの右クリックはそのまま
  document.addEventListener('contextmenu', e => { if (press || D) e.preventDefault(); });
  document.addEventListener('click', e => { if (Date.now() < eat && e.isTrusted) { eat = 0; e.stopPropagation(); e.preventDefault(); } }, true);
}
