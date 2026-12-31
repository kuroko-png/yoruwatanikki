// 絵本：最初の画面。窓あきの表紙の向こうに、いまの島が見える。開くと、とびらがめくれて、ページの絵の中へ入っていく（12/31 管理人「本を開くような演出に。絵本みたいだから」）
// 本の寸法は 900×1200 を元にする。ページの絵は、ゲームの画面そのもの（#cv）を小さくして、本の上に置いたもの
const Hon = (() => {
  const $ = id => document.getElementById(id), PG = [0, 20, 884, 1160], WIN = [490, 505, 560, 700], soft = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let k = .4, bx = 0, by = 0, s0 = 1, at = null, anims = [], zoomA = null, done = false, going = false, ready = false, seen = false;
  const box = (e, x, y, w, h) => Object.assign(e.style, { left: bx + x * k + 'px', top: by + y * k + 'px', width: w * k + 'px', height: h * k + 'px' });
  function layout() { // 本の大きさと場所：下のボタン（横長の小さい画面では右のボタン）と、右上の音のしるしをよける
    if (done) return; const W = innerWidth, H = innerHeight, side = H < 560 && W > H * 1.2, top = $('top').getBoundingClientRect().height + 2; document.body.classList.toggle('side', side); const c = $('btns').getBoundingClientRect();
    let bw, cx, cy; if (side) { const h = H - 34; bw = Math.min(h * .73, W * .42); cx = Math.max(bw / 2 + 24, c.left / 2); cy = H / 2 - 5; } else { const h = c.top - 16 - top; bw = Math.min(W * .86, h * .73, 540); cx = W / 2 - bw * .012; cy = top + h / 2; }
    k = bw / 900; bx = cx - bw / 2; by = cy - bw * 2 / 3; box($('dai'), -80, -80, 1060, 1360); box($('hon'), 0, 0, 900, 1200); box($('shiori'), 640, 1174, 80, 170); box($('peji'), ...PG); $('hon').style.perspective = bw * 4.2 + 'px'; $('peji').style.fontSize = Math.max(13, 46 * k) + 'px';
    const pw = PG[2] * k, ph = PG[3] * k, px = bx + (PG[0] + PG[2] / 2) * k, py = by + (PG[1] + PG[3] / 2) * k; s0 = Math.max(pw / W, ph / H); at = { W, H, px, py, iy: (H - ph / s0) / 2, ix: (W - pw / s0) / 2 };
    const v = $('cv').style; v.transform = `translate(${px - W / 2}px,${py - H / 2}px) scale(${s0})`; v.clipPath = `inset(${at.iy}px ${at.ix}px round 0 5px 5px 0)`;
  }
  // カメラへ：窓のまん中が、画面のまん中からどれだけずれているか（元の画面の大きさで）と、窓の大きさ
  const view = () => { const f = k / s0; return { dx: (WIN[0] - PG[0] - PG[2] / 2) * f, dy: (WIN[1] - PG[1] - PG[3] / 2) * f, w: WIN[2] * f * .97, h: WIN[3] * f * .86 }; };
  function end() { // 本をかたづけて、ふつうの画面へ
    if (done) return; done = true; going = false; for (const a of anims) a.cancel(); anims = []; const v = $('cv').style; v.transform = v.clipPath = ''; $('stage').className = 'off'; document.body.classList.remove('hiraku', 'side');
  }
  function open(line, long, start) { // line＝ページの下の一文、long＝はじめての時は少しゆっくり
    if (going || done) return; layout(); going = true; $('line').textContent = Kumi.fold(line, $('line'), { mid: 1 }); document.body.classList.add('hiraku'); const go = (e, f, o) => { const a = e.animate(f, { fill: 'both', easing: 'linear', ...o }); anims.push(a); return a; }, fin = () => { end(); start(); };
    if (soft) { zoomA = go($('stage'), [{ opacity: 1 }, { opacity: 0 }], { duration: 500 }); zoomA.onfinish = fin; return; }
    const D = long ? 3300 : 2500, Z = 1250, E = 'cubic-bezier(.5,.05,.3,1)', b = ['brightness(1)', 'brightness(.62)', 'brightness(.70)', 'brightness(1)'];
    go($('hyoshi'), [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-178deg)' }], { duration: 1450, easing: E }); go($('tobira'), [{ transform: 'rotateY(0deg) skewY(0deg)' }, { transform: 'rotateY(-62deg) skewY(-3.5deg)', offset: .42 }, { transform: 'rotateY(-128deg) skewY(-2.5deg)', offset: .68 }, { transform: 'rotateY(-175deg) skewY(0deg)' }], { delay: 780, duration: 1250, easing: 'cubic-bezier(.45,.05,.35,1)' });
    for (const [q, d, t] of [['hyoshi', 0, 1450], ['tobira', 780, 1250]]) { const [f, u] = $(q).children; go(f, [{ filter: b[0] }, { filter: b[1] }], { delay: d, duration: t * .42 }); go(u, [{ filter: b[2], offset: 0 }, { filter: b[2], offset: .35 }, { filter: b[3], offset: 1 }], { delay: d, duration: t }); }
    go($('kage'), [{ opacity: 1 }, { opacity: 0 }], { delay: 200, duration: 1500 }); go($('line'), [{ opacity: 0 }, { opacity: 1 }], { delay: 1500, duration: 500 });
    zoomA = go($('stage'), [{ transform: 'translate(0px,0px) scale(1)' }, { transform: `translate(${at.W / 2 - at.px / s0}px,${at.H / 2 - at.py / s0}px) scale(${1 / s0})` }], { delay: D, duration: Z, easing: 'cubic-bezier(.55,0,.3,1)' }); zoomA.D = D;
    go($('cv'), [{ clipPath: `inset(${at.iy}px ${at.ix}px round 0 5px 5px 0)` }, { clipPath: 'inset(0px 0px round 0 0 0 0)' }], { delay: D + Z * .25, duration: Z * .75, easing: 'cubic-bezier(.4,0,.4,1)' }); go($('peji'), [{ opacity: 1 }, { opacity: 0 }], { delay: D, duration: Z * .5 }); go($('kami'), [{ opacity: 0 }, { opacity: 1 }], { delay: D + Z * .2, duration: Z * .7 }); go($('hon'), [{ opacity: 1 }, { opacity: 0 }], { delay: D + Z * .3, duration: Z * .5 }); zoomA.onfinish = fin;
    Sound.hyoshi(); for (const [ms, f] of [[900, 'mekuru'], [1330, 'oku']]) { const a = go($('btns'), [], { duration: ms }); a.onfinish = () => Sound[f](); }
  }
  // さわると早送り
  $('cover').addEventListener('pointerdown', () => { if (going) for (const a of anims) a.updatePlaybackRate(3.5); });
  const show = () => { if (!seen) { seen = true; layout(); $('stage').classList.add('on'); } }; Promise.race([Promise.all(['lid', 'ura', 'tobira', 'dai'].map(n => { const i = new Image(); i.src = `hon/${n}.webp`; return i.decode().catch(() => { }); })), new Promise(r => setTimeout(r, 3500))]).then(show);
  addEventListener('resize', () => { if (going) { for (const a of anims) a.finish(); } else layout(); });
  return { layout, view, open, end, get done() { return done; }, get going() { return going; }, get zoom() { return !!zoomA && (soft || zoomA.currentTime >= zoomA.D); }, ready(cont) { ready = true; $('shiori').hidden = !cont; layout(); $('stage').classList.add('ready'); }, get isReady() { return ready; } };
})();
