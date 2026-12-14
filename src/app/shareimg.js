// 戦績と壺渡りの順位を、1枚の画像にして共有する（12/14 管理人：もっと多くの人に知ってもらうため）。押したときに初めて読み込む
// 名前は入れず、数字だけ。画像の下にアプリのURLを入れる（貼った画像が、そのまま紹介になる）
const W = 1080, PAD = 64, FOOT = 170, URL_TEXT = 'kuroko-png.github.io/yoruwatanikki';
const FONT = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", "Meiryo", sans-serif';
const f = (size, weight = 400) => `${weight} ${size}px ${FONT}`;

function colors() {
  const css = getComputedStyle(document.documentElement), v = (k, d) => css.getPropertyValue(k).trim() || d;
  return { bg0: v('--bg0', '#060814'), bg1: v('--bg1', '#0c1130'), panel: v('--panel', '#131938'), panel2: v('--panel-2', '#1b2250'), fg: v('--fg', '#ece7da'), dim: v('--dim', '#9ea2c8'),
    accent: v('--accent', '#dcb86c'), win: v('--win', '#5fc79a'), loss: v('--loss', '#e0707a'), deep: v('--deep', '#a395f5'), line: '#2a3470' };
}
const loadImg = src => new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
// 夜空の背景と、上のアプリ名・下のURL
function frame(ctx, H, C, title) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, C.bg1); g.addColorStop(1, C.bg0); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;  // 星（毎回同じ並び）
  for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(200,205,255,${0.15 + rnd() * 0.35})`; ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, rnd() < .8 ? 1.2 : 2, 0, 7); ctx.fill(); }
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.accent; ctx.font = f(40, 800); ctx.fillText('夜渡り日記', PAD, 92);
  ctx.fillStyle = C.dim; ctx.font = f(30, 500); ctx.textAlign = 'right'; ctx.fillText(title, W - PAD, 94); ctx.textAlign = 'left';
  ctx.fillStyle = C.line; ctx.fillRect(PAD, H - FOOT + 20, W - PAD * 2, 2);
  ctx.fillStyle = C.dim; ctx.font = f(26, 500); ctx.fillText('ナイトレインの戦績記録アプリ（無料・登録なし）', PAD, H - 104);
  ctx.fillStyle = C.fg; ctx.font = f(32, 700); ctx.fillText(URL_TEXT, PAD, H - 58);
}
// 数字のタイル。[見出し, 大きな数字, 下の小さな字, 金色にするか]
function tiles(ctx, C, y, list, h = 196) {
  const gap = 24, w = (W - PAD * 2 - gap * (list.length - 1)) / list.length;
  list.forEach(([k, v, sub, gold], i) => { const x = PAD + i * (w + gap);
    ctx.fillStyle = C.panel; rr(ctx, x, y, w, h, 22); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.dim; ctx.font = f(28, 500); ctx.fillText(k, x + 28, y + 44);
    ctx.fillStyle = gold ? C.accent : C.fg; ctx.font = f(v.length > 6 ? 52 : v.length > 4 ? 62 : 76, 800); ctx.fillText(v, x + 28, y + 104);
    if (sub) { ctx.fillStyle = C.dim; ctx.font = f(sub.length > 10 ? 22 : 26, 400); ctx.fillText(sub, x + 28, y + h - 30); } });
  return y + h;
}
const toBlob = cv => new Promise(res => cv.toBlob(res, 'image/png'));
const pctText = p => `${Math.round(p * 100)}%`;

// d＝{ scope: '全期間・全人数', tiles: [[見出し, 数, 下の字, 金色か]], charTitle, chars: [{ name, icon, n, w }], lordTitle, lords: [同じ形] }（自分の統計・みんなの統計の両方）
export async function statsCardBlob(d) {
  const C = colors(); await document.fonts?.ready;
  const chars = d.chars.slice(0, 3), lords = d.lords.slice(0, 10);
  const H = 160 + 196 + (chars.length ? 90 + 214 : 0) + (lords.length ? 90 + Math.ceil(lords.length / 2) * 88 : 0) + 30 + FOOT;  // 夜の王10体で 1080×1320 くらい
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  frame(ctx, H, C, d.scope);
  let y = tiles(ctx, C, 160, d.tiles);
  const icons = await Promise.all([...chars, ...lords].map(x => loadImg(x.icon)));
  const icon = (im, x, cy, size) => { ctx.fillStyle = C.panel2; ctx.beginPath(); ctx.arc(x + size / 2, cy, size / 2, 0, 7); ctx.fill(); if (im) ctx.drawImage(im, x + size * .14, cy - size * .36, size * .72, size * .72); };
  const head = s => { y += 90; ctx.fillStyle = C.fg; ctx.font = f(34, 800); ctx.fillText(s, PAD, y - 30); };
  // 勝率の横棒（勝ちは緑・残りは薄く）
  const bar = (x, cy, w, p) => { ctx.fillStyle = C.panel2; rr(ctx, x, cy - 9, w, 18, 9); ctx.fill(); if (p > 0) { ctx.fillStyle = C.win; rr(ctx, x, cy - 9, Math.max(18, w * p), 18, 9); ctx.fill(); } };
  // 夜渡り：上位3人を横に3つ並べる（12/14 管理人：縦長すぎたので、横に並べて4:5くらいに）
  if (chars.length) { head(d.charTitle);
    const gap = 24, cw = (W - PAD * 2 - gap * 2) / 3, ch = 214;
    chars.forEach((c, i) => { const x = PAD + i * (cw + gap);
      ctx.fillStyle = C.panel; rr(ctx, x, y, cw, ch, 22); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
      icon(icons[i], x + 24, y + 60, 72);
      ctx.fillStyle = C.fg; ctx.font = f(c.name.length > 3 ? 30 : 34, 700); ctx.fillText(c.name, x + 112, y + 60);
      ctx.fillStyle = C.accent; ctx.font = f(56, 800); ctx.fillText(pctText(c.w / c.n), x + 24, y + 146);
      ctx.fillStyle = C.dim; ctx.font = f(24, 500); ctx.fillText(`${c.n.toLocaleString('ja-JP')}戦`, x + 24, y + 190); });
    y += ch; }
  // 夜の王：2列に並べる（名前と勝率の下に横棒）
  if (lords.length) { head(d.lordTitle);
    const gap = 40, cw = (W - PAD * 2 - gap) / 2, rh = 88;
    lords.forEach((l, i) => { const x = PAD + (i % 2) * (cw + gap), top = y + Math.floor(i / 2) * rh, cy = top + 28;
      icon(icons[chars.length + i], x, cy + 8, 52);
      ctx.fillStyle = C.fg; ctx.font = f(28, 600); ctx.fillText(l.name, x + 66, cy);
      ctx.textAlign = 'right'; ctx.font = f(30, 800); ctx.fillText(pctText(l.w / l.n), x + cw, cy);
      ctx.fillStyle = C.dim; ctx.font = f(22, 500); ctx.fillText(`${l.n.toLocaleString('ja-JP')}戦`, x + cw, cy + 40); ctx.textAlign = 'left';
      bar(x + 66, cy + 40, cw - 66 - 110, l.w / l.n); });
    y += Math.ceil(lords.length / 2) * rh; }
  return toBlob(cv);
}

// d＝{ season: 'シーズン3', label: '12/15〜12/21', over: 終わったか, master: { rank, total, v }, boards: [[見出し, 順位の文字, 値の文字]], loops }
export async function kotsuboCardBlob(d) {
  const C = colors(); await document.fonts?.ready;
  const H = 1130, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  frame(ctx, H, C, '壺渡り');
  ctx.fillStyle = C.fg; ctx.font = f(56, 800); ctx.fillText(d.season, PAD, 196);
  ctx.fillStyle = C.dim; ctx.font = f(28, 500); ctx.fillText(`${d.label}${d.over ? '　結果' : '　開催中'}`, PAD, 252);
  // 壺の主（大きく）
  const y0 = 300, h0 = 360; ctx.fillStyle = C.panel; rr(ctx, PAD, y0, W - PAD * 2, h0, 26); ctx.fill(); ctx.strokeStyle = C.accent; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = C.accent; ctx.font = f(36, 800); ctx.fillText('👑 壺の主', PAD + 40, y0 + 62);
  const m = d.master;
  ctx.font = f(150, 900); const rt = m.rank ? `${m.rank}位` : '-'; ctx.fillText(rt, PAD + 40, y0 + 180);
  const rw = ctx.measureText(rt).width;
  ctx.fillStyle = C.dim; ctx.font = f(34, 500); if (m.total) ctx.fillText(`／ ${m.total}人`, PAD + 60 + rw, y0 + 206);
  if (m.v != null) { ctx.fillStyle = C.fg; ctx.font = f(34, 700); ctx.fillText(m.v, PAD + 40, y0 + h0 - 44); }
  if (d.loops) { ctx.textAlign = 'right'; ctx.fillStyle = C.deep; ctx.font = f(56, 900); ctx.fillText(`★${d.loops}`, W - PAD - 40, y0 + 70); ctx.textAlign = 'left'; }
  // マーク王・連打王・周回王
  const gap = 24, tw = (W - PAD * 2 - gap * 2) / 3, ty = y0 + h0 + 40, th = 230;
  d.boards.forEach(([k, r, v], i) => { const x = PAD + i * (tw + gap);
    ctx.fillStyle = C.panel; rr(ctx, x, ty, tw, th, 22); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = C.dim; ctx.font = f(28, 600); ctx.fillText(k, x + 26, ty + 46);
    ctx.fillStyle = C.fg; ctx.font = f(68, 800); ctx.fillText(r, x + 26, ty + 124);
    ctx.fillStyle = C.dim; ctx.font = f(v.length > 14 ? 22 : 26, 500); ctx.fillText(v, x + 26, ty + th - 40); });
  return toBlob(cv);
}

// スマホは共有シート（X・LINE・写真に保存など）。共有できないブラウザはダウンロード。戻り値：'shared' | 'saved' | 'cancelled'
export async function shareImage(blob, fname, text) {
  const file = new File([blob], fname, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
