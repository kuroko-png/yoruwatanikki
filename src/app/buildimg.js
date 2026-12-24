// ビルドを1枚の画像にする（12/4 おたより「ビルドを画像で出力」）。ビルドの編集画面の「画像で保存」から、押したときに初めて読み込む
// 絵（アイコン）は使わず、文字と色の丸だけで描く（読み込み待ちをなくすため）。幅1080px・高さは中身に合わせる
import { wantShort, wantGroups } from './wantnames.js';
const W = 1080, PAD = 64;

// 日本語は1文字ずつ測って折り返す
function wrap(ctx, text, maxW) {
  const out = []; let line = '';
  for (const ch of String(text)) {
    if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch.trim() ? ch : ''; } else line += ch;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

// p：プリセット。d：app.js から渡す道具（名前・色・効果の表など）
export async function buildImageBlob(p, d) {
  const css = getComputedStyle(document.documentElement), v = k => css.getPropertyValue(k).trim();
  const C = { bg: '#0b1030', card: '#161d45', line: '#2a3470', text: '#eef0ff', dim: '#9aa3d0', accent: v('--accent') || '#f0c674', deep: v('--deep') || '#a78bfa',
    red: v('--r-red') || '#e05a5a', blue: v('--r-blue') || '#5a8ae0', yellow: v('--r-yellow') || '#e0c05a', green: v('--r-green') || '#5ac08a' };
  const FONT = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", "Meiryo", sans-serif';
  await document.fonts?.ready;

  // 描く内容を先に「行」の並びにしてから、高さを決めて描く
  const rows = [];  // { t: 種類, ... }
  rows.push({ t: 'brand' }, { t: 'title', s: d.presetName(p) });
  const sub = [d.charName(p.charId), d.styleText(p)].filter(Boolean).join('・');
  if (sub) rows.push({ t: 'sub', s: sub });
  const relics = (kind, label) => {
    const list = (p[kind] || []).filter(Boolean);
    if (!list.length) return;
    rows.push({ t: 'head', s: label });
    list.forEach(r => {
      rows.push({ t: 'relic', s: d.relicName(r), color: r.special ? 'any' : r.color, deep: kind === 'deep' });
      const effs = r.special ? (d.SPECIAL[r.special]?.effects || []).map(e => [e, false])
        : r.effects.flatMap((e, j) => !e ? [] : [[d.ALL_EFF[e]?.name ?? '', false], ...(r.demerits?.[j] ? [['↳ ' + (d.ALL_EFF[r.demerits[j]]?.name ?? ''), true]] : [])]);
      effs.forEach(([s, dem]) => rows.push({ t: 'eff', s, dem }));
    });
  };
  relics('normal', '表の遺物'); relics('deep', '深層の遺物');
  const lords = (p.lords || []).map(id => d.LORD[id]?.name).filter(Boolean);
  if (lords.length) rows.push({ t: 'head', s: '夜の王' }, { t: 'text', s: lords.join('・') });
  const wg = wantGroups(p.wants); if (wg.length) rows.push({ t: 'head', s: '欲しい付帯' }, ...wg.map(([g, l]) => ({ t: 'text', s: `${g}：${l.map(wantShort).join('・')}` })));  // 短い名前で、カット・火力・ほかに分けて（12/23 てち）
  if (p.pubNote) rows.push({ t: 'head', s: 'メモ' }, { t: 'text', s: p.pubNote });
  rows.push({ t: 'foot' });

  const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  const style = { brand: [30, 400, 60], title: [56, 800, 76], sub: [34, 400, 54], head: [34, 800, 70], relic: [36, 700, 58], eff: [32, 400, 46], text: [34, 400, 50], foot: [28, 400, 90] };
  const inner = W - PAD * 2;
  const lay = rows.map(r => {
    const [size, weight, lh] = style[r.t];
    ctx.font = `${weight} ${size}px ${FONT}`;
    const indent = r.t === 'relic' ? 52 : r.t === 'eff' ? 52 : 0;
    const lines = r.t === 'brand' || r.t === 'foot' ? [''] : wrap(ctx, r.s, inner - indent);
    return { ...r, size, weight, lh, indent, lines, h: r.t === 'head' ? lh + (lines.length - 1) * lh : lines.length * lh };
  });
  const H = PAD + lay.reduce((a, r) => a + r.h, 0) + PAD / 2;
  const scale = 1;
  cv.width = W * scale; cv.height = H * scale; ctx.scale(scale, scale);

  // 背景（夜空の色に少しだけ明るさ）
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141a45'); g.addColorStop(1, C.bg);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = C.accent; ctx.globalAlpha = .5; ctx.lineWidth = 4; ctx.strokeRect(18, 18, W - 36, H - 36); ctx.globalAlpha = 1;

  let y = PAD;
  ctx.textBaseline = 'middle';
  lay.forEach(r => {
    ctx.font = `${r.weight} ${r.size}px ${FONT}`;
    if (r.t === 'brand') { ctx.fillStyle = C.accent; ctx.fillText('夜渡り日記　ビルド', PAD, y + r.lh / 2); }
    else if (r.t === 'foot') { ctx.fillStyle = C.dim; ctx.textAlign = 'right'; ctx.fillText('kuroko-png.github.io/yoruwatanikki', W - PAD, y + r.lh / 2 + 10); ctx.textAlign = 'left'; }
    else if (r.t === 'head') {
      ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(PAD, y + 14); ctx.lineTo(W - PAD, y + 14); ctx.stroke();
      ctx.fillStyle = C.accent; r.lines.forEach((ln, i) => ctx.fillText(ln, PAD, y + 14 + r.lh / 2 + i * r.lh));
    } else {
      if (r.t === 'relic') {  // 色の丸（白い枠・固有遺物は4色）
        const cx = PAD + 18, cy = y + r.lh / 2, rad = 15;
        if (r.color === 'any' || !C[r.color]) { ['red', 'blue', 'yellow', 'green'].forEach((k, i) => { ctx.fillStyle = C[k]; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, rad, -Math.PI / 2 + i * Math.PI / 2, i * Math.PI / 2); ctx.fill(); }); }
        else { ctx.fillStyle = C[r.color]; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill(); }
        if (r.deep) { ctx.strokeStyle = C.deep; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, rad + 5, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.fillStyle = r.t === 'title' || r.t === 'relic' ? C.text : r.dem ? C.dim : r.t === 'sub' ? C.dim : C.text;
      r.lines.forEach((ln, i) => ctx.fillText(ln, PAD + r.indent, y + r.lh / 2 + i * r.lh));
    }
    y += r.h;
  });
  return new Promise(res => cv.toBlob(res, 'image/png'));
}
