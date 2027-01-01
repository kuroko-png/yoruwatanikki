// ほかの端末と共有（スマホとPCなどで、同じ戦績とビルドを使う。12/29 てち「おすすめで進めて」・1/1 作成。おたより3回）
// しくみ：つないだ端末どうしで「共有コード」を持ち、戦績とビルドを暗号化して、受け取り口の同じ場所に置く。コードそのものは送らない（管理人にも読めない）。
//   読む → 手元と混ぜる → 変わっていれば書く。書くときは「読んだときの番号（rev）」を付け、そのあいだに別の端末が書いていたら断られるので、読み直して混ぜ直す
// 決めごと：
//   ・混ぜるのは戦績とビルドだけ。壺渡り・執事人形・設定・自動バックアップは端末ごと
//   ・戦績は、どちらかにあれば必ず残す（消えるのは、消した印〔deleted〕が付いたときだけ）
//   ・はじめて混ぜる前に、この端末の分をそのまま控える（KEEP）。「合わせる前に戻す」で戻せる（合わせたあとにつけた記録は残す）
//   ・公開したビルドには、はじめに公開した端末の番号（pubBy）を付ける。別の端末で直しても、みんなのビルドに2つ並ばないように
//   ・引き継ぎコードとは別のコード（「コードで戻す」は中身を置き換えるので、取りちがえても上書きしないように）
let H = null;
export const initShare = h => { H = h; };
const KEEP = 'yowatari-nikki-mae', KINDS = ['runs', 'presets', 'relics'], KEEP_DAYS = 30;

// ---------- 混ぜ方（画面にも通信にもさわらない。tools/check から確かめられる） ----------
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
// 中身の印：同じ中身なら、項目の並びがちがっても同じ印になる
export function markOf(o) { const s = JSON.stringify(sorted(o)); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return s.length.toString(36) + '.' + (h >>> 0).toString(36); }
const marks = list => Object.fromEntries(list.map(x => [x.id, markOf(x)]));
const when = o => Math.max(o.editedAt || 0, o.updatedAt || 0, o.createdAt || 0);
const BODY = ['charId', 'vesselId', 'style', 'spec', 'weaponType', 'weaponTypes', 'weaponName', 'normal', 'deep', 'name', 'note'];
const sameBuild = (a, b) => BODY.every(k => JSON.stringify(sorted(a[k] ?? null)) === JSON.stringify(sorted(b[k] ?? null)));
// base＝前に合わせたときの印（id → 印）。これと比べて「どちらの端末が変えたか」を決める。base にないものは、はじめて見るもの
//   片方だけが変えた → 変えたほう／両方が変えた → あとから変えたほう。両方で直したビルドは、負けたほうも別のビルドとして残す
//   片方にしかない → 残す。ただしビルドは「前はあった・中身も変えていない」なら、向こうで消したもの（戦績は消えないので、必ず残す）
export function mergeList(kind, base, mine, theirs, newId = () => Math.random().toString(36).slice(2)) {
  const T = new Map(theirs.map(x => [x.id, x])), M = new Set(mine.map(x => x.id)), out = [], n = { add: 0, change: 0, gone: 0, copy: 0 };
  for (const m of mine) {
    const t = T.get(m.id), b = base[m.id], hm = markOf(m);
    if (!t) { if (kind === 'runs' || b === undefined || b !== hm) out.push(m); else n.gone++; continue; }
    const ht = markOf(t); if (hm === ht || b === ht) { out.push(m); continue; }
    if (b === hm) { out.push(t); n.change++; continue; }
    const theirsWin = when(t) !== when(m) ? when(t) > when(m) : ht > hm, win = theirsWin ? t : m, lose = theirsWin ? m : t; out.push(win); if (theirsWin) n.change++;
    if (kind === 'presets' && b !== undefined && !lose.deleted && !sameBuild(win, lose)) { const { pubBy: _p, ...rest } = lose; out.push({ ...rest, id: newId(), name: `${String(lose.name || 'ビルド').slice(0, 50)}（別の端末）`, nameAuto: false, public: false }); n.copy++; }
  }
  for (const t of theirs) { if (M.has(t.id) || (kind !== 'runs' && base[t.id] !== undefined && base[t.id] === markOf(t))) continue; out.push(t); n.add++; }  // 2つ目：こちらで消したビルド
  return { list: out, n };
}

// ---------- 通信 ----------
const st = () => H.prefs().share;
export const shareOn = () => !!st()?.on;
const me = () => H.online().id, myMark = () => markOf('cloud:' + H.normCode(H.cloud().code));
const mineOf = kind => H.db[kind].filter(x => x && x.id && !x.sample);  // 開発用の見本は混ぜない
const signPublic = () => H.db.presets.forEach(p => { if (p.public && !p.pubBy) p.pubBy = me(); });
const freshState = code => ({ on: true, code: H.fmtCode(code), rev: 0, base: {}, who: {}, at: 0 });
// 前に合わせたときから、こちらが変わったか
function dirty(sh) {
  if (!sh.who?.[me()] || sh.who[me()] !== myMark()) return true;
  return KINDS.some(k => { const b = sh.base[k] || {}, list = mineOf(k); return list.length !== Object.keys(b).length || list.some(x => b[x.id] !== markOf(x)); });
}
function pack(sh) {
  const mark = myMark(), who = { ...sh.who, [me()]: mark }; if (sh.leaving) Object.keys(who).forEach(k => { if (who[k] === mark) delete who[k]; });  // 印が同じ＝この端末の、引き継ぐ前の番号
  const body = { v: 1, who, ids: allIds() }; KINDS.forEach(k => { body[k] = structuredClone(mineOf(k)); });
  return { body, who, base: Object.fromEntries(KINDS.map(k => [k, marks(body[k])])) };
}
// 同じ人の、ほかの端末の番号（引き継ぐ前の端末・つないだ端末）。「自分の問題」を探すときに使う
export const allIds = () => [...new Set([me(), ...Object.keys(st()?.on ? st().who || {} : {}), ...(H.prefs().ids || [])])].slice(0, 8);
function keepBefore(sh) {
  if (sh.kept) return;
  localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), runs: H.db.runs, presets: H.db.presets, relics: H.db.relics }));  // 空きがなければ、ここで止まる（混ぜない）
  sh.kept = Date.now();
}
// 受け取ったものを、手元と混ぜる。ここは途中で待たない（待つあいだに記録が増えると、消えてしまうため）
function take(sh, d, rev) {
  const res = Object.fromEntries(KINDS.map(k => [k, mergeList(k, sh.base[k] || {}, mineOf(k), Array.isArray(d[k]) ? d[k].filter(x => x && x.id) : [], H.uid)]));
  const live = H.db.runs.filter(r => !r.deleted).length;
  if (KINDS.some(k => Object.values(res[k].n).some(Boolean))) {
    keepBefore(sh);
    KINDS.forEach(k => { H.db[k] = [...res[k].list, ...H.db[k].filter(x => x?.sample)]; }); H.tidy();
  }
  sh.base = Object.fromEntries(KINDS.map(k => [k, marks((d[k] || []).filter(x => x && x.id))])); sh.rev = rev; sh.who = d.who && typeof d.who === 'object' ? d.who : {};
  H.prefs().ids = [...new Set([...(H.prefs().ids || []), ...Object.keys(sh.who), ...(Array.isArray(d.ids) ? d.ids : [])])].filter(x => typeof x === 'string' && x !== me()).slice(0, 7);
  return { runs: H.db.runs.filter(r => !r.deleted).length - live, any: KINDS.some(k => Object.values(res[k].n).some(Boolean)), builds: res.presets.n.add, copy: res.presets.n.copy };
}
let timer = null, due = 0, busy = false, run = null, last = 0;
export const scheduleShare = (ms = 4000) => { if (!shareOn()) return; const at = Date.now() + ms; if (timer && due <= at) return; clearTimeout(timer); due = at; timer = setTimeout(() => { timer = null; shareSync(); }, ms); };
// force＝すぐ見に行く（開いたとき・押したとき）。leave＝画面を閉じるとき
// 合わせている最中に呼ばれたら、いまの分が終わるのを待つ（受け取り口の返事は1〜4秒かかる。重ねて送らない・「できませんでした」と言わない）
export const shareSync = (o = {}) => busy ? run : (run = syncOnce(o));
async function syncOnce({ force = false, leave = false }) {
  const sh = st(); if (!sh?.on || !navigator.onLine || !crypto.subtle) return false;
  if (H.hold(leave)) { scheduleShare(5000); return false; }  // ビルドを直している途中などは、終わるまで待つ
  if (!force && !dirty(sh) && Date.now() - last < 60000) return true;
  busy = true; let got = null, done = false; const still = () => st() === sh && sh.on;
  try {
    const { id, key } = await H.keys(sh.code, 'share');
    for (let i = 0; i < 4 && !done; i++) {
      const g = await H.post({ type: 'share_get', id, rev: sh.rev || 0 }); if (!g?.ok) throw new Error('get'); if (!still()) return false;
      if (!g.found) { sh.base = {}; sh.rev = 0; sh.who = {}; }  // 置き場所がなくなっていたら、手元の分で作り直す
      else if (!g.same) {
        const d = await H.unseal(g.data, key); if (!still()) return false;
        if (H.hold(leave)) { scheduleShare(5000); return false; }
        const r = take(sh, d, g.rev); got = got ? { runs: got.runs + r.runs, builds: got.builds + r.builds, copy: got.copy + r.copy, any: got.any || r.any } : r; H.save();
      }
      if (!dirty(sh) && !sh.leaving) { done = true; break; }
      const p = pack(sh);
      if (sh.leaving && !Object.keys(p.who).length) { await H.post({ type: 'share_del', id, rev: g.rev || 0 }); done = true; break; }  // 最後の1台：ネット上の分も消す
      const res = await H.post({ type: 'share_put', id, rev: g.rev || 0, data: await H.seal(p.body, key) }); if (!still()) return false;
      if (res?.ok) { sh.base = p.base; sh.rev = res.rev; sh.who = p.who; done = true; } else if (!res?.conflict) throw new Error(res?.error || 'put');
    }
    if (!done) throw new Error('busy');
    sh.at = last = Date.now(); delete sh.failed;
  } catch (e) { sh.failed = e?.name === 'QuotaExceededError' ? 'full' : 'net'; scheduleShare(60000); }
  finally {
    busy = false; H.save();
    if (got?.any) { H.merged(); if (got.runs > 0 || got.builds > 0) H.toast(`ほかの端末の記録が入りました（${[got.runs > 0 ? `戦績 ${got.runs}件` : '', got.builds > 0 ? `ビルド ${got.builds}件` : ''].filter(Boolean).join('・')}）`); }
    else H.paint();
    if (done && still() && dirty(sh)) scheduleShare();  // 送っているあいだに記録が増えた分
  }
  return done;
}

// ---------- つなぐ・やめる・戻す ----------
const cl = () => H.S.sheet;  // 開いている画面の状態
export function shareStart() { signPublic(); H.prefs().share = freshState(H.newCode()); H.save(); last = 0; H.countEvent('act:link'); return shareSync({ force: true }); }
export async function shareFind(code) {
  const { id, key } = await H.keys(code, 'share'), g = await H.post({ type: 'share_get', id, rev: 0 }); if (!g?.ok) throw new Error('通信できませんでした');
  return g.found && g.data ? { data: await H.unseal(g.data, key), rev: g.rev } : null;
}
export function shareJoin(code, found) {
  const sh = freshState(code); keepBefore(sh);  // 空きがなければ、ここで止まる
  // 引き継ぎコードで戻した端末は、もとの端末と同じ引き継ぎコードのまま。自動バックアップが上書きし合わないよう、この端末のコードを新しくする
  const twin = Object.entries(found.data.who || {}).some(([k, v]) => k !== me() && v === myMark());
  if (twin) Object.assign(H.cloud(), { code: H.newCode(), confirmed: false, savedAt: 0, sig: '', snoozeUntil: 0 });
  signPublic(); H.prefs().share = sh; const r = take(sh, found.data, found.rev); H.save(); H.countEvent('act:link'); last = 0; H.merged(); shareSync({ force: true });
  return { ...r, twin };
}
export async function shareStop() {
  const sh = st(); if (!sh?.on) return; sh.leaving = true; if (busy) await run;  // 合わせている最中なら、終わってからやめる（ネット上の分を残さないため）
  const done = await shareSync({ force: true }); H.prefs().share = { on: false, kept: sh.kept }; H.save(); if (!done) await shareLeave(sh);
}
// 全部消す・戻す・取り込むで中身を置き換えたとき：この端末だけ抜ける（ネット上の戦績・ビルドには触らない）
export async function shareLeave(sh) {
  if (!sh?.on || !navigator.onLine) return; const mark = myMark(), mine = me();
  try {
    const { id, key } = await H.keys(sh.code, 'share');
    for (let i = 0; i < 3; i++) {
      const g = await H.post({ type: 'share_get', id, rev: 0 }); if (!g?.found || !g.data) return;
      const d = await H.unseal(g.data, key), who = Object.fromEntries(Object.entries(d.who || {}).filter(([k, v]) => k !== mine && v !== mark));
      const r = Object.keys(who).length ? await H.post({ type: 'share_put', id, rev: g.rev, data: await H.seal({ ...d, who }, key) }) : await H.post({ type: 'share_del', id, rev: g.rev });
      if (r?.ok) return;
    }
  } catch { /* 抜けられなくても、つないだ端末の記録には関係ない */ }
}
const kept = () => { try { const k = JSON.parse(localStorage.getItem(KEEP) || 'null'); return k && Array.isArray(k.runs) ? k : null; } catch { return null; } };
export const shareForget = () => { try { localStorage.removeItem(KEEP); } catch { /* なくても進む */ } };
export function shareTidy() { const sh = st(); if (sh?.kept && Date.now() - sh.kept > KEEP_DAYS * 864e5) { shareForget(); delete sh.kept; } }
export async function shareUndo() {
  const k = kept(); if (!k) return null; await shareStop();
  const later = (kind, old) => H.db[kind].filter(x => !x.deleted && (x.createdAt || 0) > k.at && !old.some(o => o.id === x.id));  // 合わせたあとにつけた記録は、消さずに残す
  const olds = { runs: k.runs, presets: k.presets || [], relics: k.relics || [] };
  H.back({ runs: [...olds.runs, ...later('runs', olds.runs)], presets: [...olds.presets, ...later('presets', olds.presets)], relics: olds.relics }); H.prefs().share = { on: false }; shareForget(); H.save();
  return H.db.runs.filter(r => !r.deleted).length;
}
// 自動バックアップに入れる分：つないでいることとコードだけ（印は重いので入れない。戻したあとに、もう一度はじめから混ぜる）
export const sharePack = () => shareOn() ? { on: true, code: st().code } : undefined;
export const shareBack = s => { if (s?.on && H.validCode(s.code)) { H.prefs().share = freshState(s.code); last = 0; scheduleShare(500); } };

// ---------- 画面 ----------
export const shareSub = () => { const sh = st(); return !sh?.on ? 'スマホとPCで、同じ記録を使えます' : sh.failed ? '<span class="bad">合わせられませんでした（自動でやり直します）</span>' : `オン・最後に合わせた：${H.agoText(sh.at)}`; };
const INFO = `<ul class="hint info-text share-info"><li>合わさるのは、戦績とビルドだけです（壺渡り・執事人形・設定は端末ごと）</li><li>片方で消すと、もう片方でも消えます</li><li>同じ試合を両方でつけていたら、2つ並びます</li><li>みんなの統計では、同じ戦績は1回だけ数えます</li><li>コードは、ほかの人に見せないでください</li></ul>`;
export function shareSheet() {
  const sh = st(), s = cl(), on = sh?.on, H1 = `<h2>ほかの端末と共有</h2>`, esc = H.esc;
  const info = `<button class="info-btn" data-act="shareInfo" aria-label="共有の注意" aria-expanded="${!!s.info}">!</button>`, back = kept() ? `<button class="link-btn ${H.S.confirmDel === 'shareUndo' ? 'danger-text' : 'dim-link'}" data-act="shareUndo">${H.S.confirmDel === 'shareUndo' ? 'もう一度押すと、合わせる前に戻す' : '合わせる前に戻す'}</button>` : '';
  let body;
  if (s.busy) body = `<p class="hint">${esc(s.busy)}</p>`;
  else if (on) {
    const n = new Set(Object.values(sh.who || {})).size;  // 引き継いだ端末は、前の端末と同じ印なので1台と数える
    body = `<div class="cloud-box compact"><div class="cloud-head"><b>共有：オン${n > 1 ? `（${n}台）` : ''}${info}</b><span class="hint">${sh.failed === 'full' ? '<span class="bad">端末の空きが足りません</span>' : sh.failed ? '<span class="bad">合わせられませんでした</span>' : sh.at ? `最後に合わせた：${H.agoText(sh.at)}` : '準備しています…'}</span></div>
      ${s.info ? INFO : ''}
      ${sh.at ? `<div class="code-row"><span class="code" aria-label="共有コード">${esc(sh.code)}</span><button class="ghost small" data-act="shareCopy">${navigator.share ? '送る' : 'コピー'}</button></div>${n > 1 ? '' : `
      <p class="hint">もう1台の「データ管理」→「ほかの端末と共有」で、このコードを入れてください</p>`}` : ''}
      <div class="cloud-foot"><button class="ghost small" data-act="shareNow">いま合わせる</button>${back}<button class="link-btn ${H.S.confirmDel === 'shareStop' ? 'danger-text' : 'dim-link'}" data-act="shareStop">${H.S.confirmDel === 'shareStop' ? 'もう一度押すとやめる' : '共有をやめる'}</button></div></div>`;
  } else if (s.found) {
    const d = s.found.data, live = (d.runs || []).filter(r => !r.deleted).length, b = (d.presets || []).filter(p => !p.deleted).length, mr = H.db.runs.filter(r => !r.deleted).length, mb = H.db.presets.filter(p => !p.deleted).length;
    body = `<div class="card import-preview share-both"><div><span class="hint">つなぐ相手</span><b>戦績 ${live}件</b><b>ビルド ${b}件</b></div><i aria-hidden="true">＋</i><div><span class="hint">この端末</span><b>戦績 ${mr}件</b><b>ビルド ${mb}件</b></div></div>
      <p class="hint">どちらの記録も消えません。${KEEP_DAYS}日間は、合わせる前に戻せます。</p>
      <div class="form-actions"><button class="ghost" data-act="shareOpen">やめる</button><button class="primary" data-act="shareJoin">合わせる</button></div>`;
  } else body = `<div class="cloud-box off"><b>1台目の端末${info}</b>${s.info ? INFO : ''}<p class="hint">コードを作って、もう1台に入れます</p><button class="primary" data-act="shareStart">コードを作る</button></div>
      <div class="cloud-box off"><b><label for="share-code">2台目の端末</label></b><p class="hint">1台目に出ているコードを入れます</p>
      <input type="text" id="share-code" value="${esc(s.code || '')}" placeholder="例：K7QM-82XP-4HZD-W9TA" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24">
      ${s.err ? `<p class="hint import-err">${esc(s.err)}</p>` : ''}<button class="ghost" data-act="shareFind">つなぐ</button></div>${back ? `<div class="cloud-foot">${back}</div>` : ''}`;
  return `<div class="scrim" data-act="sClose"></div><div class="sheet" role="dialog" aria-label="ほかの端末と共有"><div class="sheet-head">${H1}<button class="ghost" data-act="menu">戻る</button></div><div class="sheet-list import-list">${body}</div></div>`;
}
// ボタン。true を返したら、画面を作り直す
export function shareAct(a) {
  const S = H.S, s = S.sheet, set = x => { S.sheet = { type: 'share', ...x }; H.paint(true); };
  switch (a) {
    case 'shareOpen': S.confirmDel = null; S.sheet = { type: 'share' }; if (shareOn()) shareSync({ force: true }); return true;
    case 'shareInfo': s.info = !s.info; s.code = document.getElementById('share-code')?.value ?? s.code; return true;
    case 'shareStart': shareStart().then(ok => { if (!ok) H.toast('通信できる所で、もう一度ひらいてください'); }); return true;
    case 'shareNow': shareSync({ force: true }).then(ok => H.toast(ok ? '合わせました' : '合わせられませんでした。通信できる所でもう一度お試しください')); return false;
    case 'shareCopy': { const code = st().code; if (navigator.share) navigator.share({ title: '夜渡り日記の共有コード', text: code }).catch(() => {}); else navigator.clipboard?.writeText(code).then(() => H.toast('コピーしました'), () => H.toast('コピーできませんでした')); return false; }
    case 'shareFind': {
      const code = document.getElementById('share-code')?.value || ''; if (!H.validCode(code)) { S.sheet = { type: 'share', code, err: 'コードは、英数字16文字です（例：K7QM-82XP-4HZD-W9TA）' }; return true; }
      set({ busy: '探しています…' });
      shareFind(code).then(found => set(found ? { code, found } : { code, err: H.normCode(code) === H.normCode(H.cloud().code) ? 'これは引き継ぎコードです。1台目の「ほかの端末と共有」に出ているコードを入れてください' : '見つかりませんでした。1台目の「ほかの端末と共有」に出ているコードか、確かめてください' }), () => set({ code, err: 'つなげませんでした。通信できる所でもう一度お試しください' }));
      return false; }
    case 'shareJoin': {
      let r; try { r = shareJoin(s.code, s.found); } catch { S.sheet = { type: 'share', code: s.code, err: '端末の空きが足りないため、合わせられませんでした' }; return true; }
      S.sheet = { type: 'share' }; H.toast(r.twin ? '合わせました。引き継ぎコードも新しくなったので、「バックアップ」で控えてください' : '合わせました'); return true; }
    case 'shareStop': if (S.confirmDel !== 'shareStop') { S.confirmDel = 'shareStop'; return true; } S.confirmDel = null; set({ busy: '共有をやめています…' }); shareStop().then(() => { set({}); H.toast('共有をやめました。この端末の記録は、そのまま残ります'); }); return false;
    case 'shareUndo': if (S.confirmDel !== 'shareUndo') { S.confirmDel = 'shareUndo'; return true; } S.confirmDel = null; set({ busy: '戻しています…' }); shareUndo().then(n => { set({}); H.toast(n === null ? '戻す控えがありません' : `合わせる前に戻しました（戦績 ${n}件）`); }); return false;
    default: return null;
  }
}
