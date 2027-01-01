// オフラインでも開けるようにするための service worker。
// 画面やデータのファイルを直したら、下の VERSION を1つ上げてください（利用者の端末で新しい版に入れ替わります）。
const VERSION = 'v82';
const CACHE = `yowatari-nikki-${VERSION}`;
const FILES = [
  './', './index.html', './manifest.webmanifest',
  './src/css/style.css', './src/app/app.js', './src/app/store.js', './src/app/scan.js', './src/app/kotsubo.js', './src/app/knowledge.js', './src/app/dex.js', './src/app/calc.js', './src/app/quiz.js', './src/app/builds.js', './src/app/typeguess.js', './src/app/wantnames.js', './src/app/stats.js', './src/app/share.js', './src/app/rundrag.js', './src/app/lord_analysis.js', './src/app/merchant.js', './src/data/merchants.js', './src/data/quiz_en.js', './src/app/buildsum.js', './src/app/buildimg.js', './src/app/shareimg.js', './src/data/calc.js', './src/data/calc_weapons.js', './src/css/calc.css', './src/css/stats.css', './src/data/boss_clues.js',
  ...['events', 'bases', 'relics', 'buffs', 'items', 'weapons', 'skills', 'sorceries', 'incantations'].map(id => `./src/data/dex_${id}.js`), './icons/dex.svg',
  './src/data/lords.js', './src/data/characters.js', './src/data/effects.js',
  './src/data/vessels.js', './src/data/relics.js', './src/data/ngwords.js', './src/data/privacy.js', './src/data/labels.js', './src/data/help.js', './src/data/changelog.js', './src/data/enemies.js', './src/data/night_bosses.js',
  './icons/favicon.png', './icons/logo.png', ...['record', 'history', 'stats', 'builds', 'enemies', 'knowledge'].map(id => `./icons/tabs/${id}.png`), './icons/kotsubo/jar.svg', './icons/kotsubo/relics.webp', './icons/know/unknown.png', ...['event', 'relic', 'weapon', 'quiz', 'calc', 'base', 'shop', 'jar', 'doll'].map(id => `./icons/know/${id}.svg`), './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png', './icons/apple-touch-icon.png',
  // 夜の王・夜渡りのアイコン（tools/make_unit_icons.py で作る）
  ...['gladius', 'adel', 'gnoster', 'maris', 'libra', 'fulghor', 'caligo', 'final', 'harmonia', 'strages'].map(id => `./icons/lords/${id}.png`),
  ...['wylder', 'guardian', 'ironeye', 'duchess', 'raider', 'revenant', 'recluse', 'executor', 'scholar', 'undertaker'].map(id => `./icons/chars/${id}.png`),
];

self.addEventListener('install', e => {
  // ブラウザに残っている古いファイルではなく、必ずサーバーの最新を取って保存する
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// まずネットから最新を取り、つながらないときは保存しておいた版を使う
// 同じサイトのファイルは毎回サーバーに「新しくなったか」を確かめる（公開直後に古いファイルと新しいファイルが混ざらないように）
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const same = new URL(req.url).origin === location.origin;
  e.respondWith(
    (same ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req)).then(res => {
      if (res.ok && (new URL(req.url).origin === location.origin || req.url.includes('fonts.g'))) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    // つながらないとき：保存しておいた版を使う。アプリの画面そのもの（ページを開くとき）だけは、なければ index.html で代わりにする
    // ミニゲーム（shitsuji/）は FILES に入れていない（重いので、ひらいた人だけ）。まだひらいたことがなければ日記にもどす
    // （通信の受け取り口などに index.html を返すと、読み込みに失敗し続けてしまうため）
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode !== 'navigate' ? Response.error() : /\/shitsuji\//.test(req.url) ? Response.redirect(new URL('./index.html', self.registration.scope).href) : caches.match('./index.html'))))
  );
});
