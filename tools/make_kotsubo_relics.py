# 壺渡りの遺物のアイコン（このアプリ用に、立体の計算で描いた絵）を、1枚の画像にまとめて書き出す
# 使い方：python tools/make_kotsubo_relics.py → icons/kotsubo/relics.webp（Chrome と、この PC のグラフィックを使う）
#   確かめ用：python tools/make_kotsubo_relics.py --look 出力.png [番号,番号…]（大きく描いて、画面の色の上に並べる）
# 並び：横10マス×縦4段。1段目＝叩く力などの遺物（kotsubo.js の RELICS の順）／2段目＝心得／3段目＝極意／4段目＝真髄（どれも HIRE の順）
#   並びを変えたら、kotsubo.js の relicIco（どのマスを出すか）も合わせる
# 形は tools/kotsubo_relics/objects.js、光と素材は shade.glsl、部品は common.glsl
# 見た目の決まり（12/26 てち）：色は付けない。白ベースのアニメ調（面は光・影・濃い影の3段、重なり目と角に墨の線）。縁どりなし・絵文字っぽくしない。真髄だけ、形に沿って白く光らせる（shine）
import hashlib, json, os, subprocess, sys, tempfile, threading
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageChops, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); DIR = os.path.join(HERE, 'kotsubo_relics')
CHROME = next(p for p in (r'C:\Program Files\Google\Chrome\Application\chrome.exe', r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe') if os.path.exists(p))
CELL = 128

def glsl():  # 光と部品のファイルを、ページから読める形にまとめる
    rd = lambda n: open(os.path.join(DIR, n), encoding='utf-8').read()
    open(os.path.join(DIR, 'glsl.js'), 'w', encoding='utf-8', newline='\n').write('const COMMON = ' + json.dumps(rd('common.glsl'), ensure_ascii=False) + ', SHADE = ' + json.dumps(rd('shade.glsl'), ensure_ascii=False) + ';\n')

PROF = os.path.join(tempfile.gettempdir(), 'kotsubo_relics')  # 描く用の Chrome の置き場所（次から速くなるように残す。消してもよい）

def key(i):  # 形・光・部品の中身から作る印
    rd = lambda n: open(os.path.join(DIR, n), encoding='utf-8').read(); o = rd('objects.js'); me = o.split("\n{ n: '")[i + 1]
    return hashlib.md5((rd('common.glsl') + rd('shade.glsl') + rd('render.html') + o.split('const OBJ')[0] + me).encode()).hexdigest()[:12]

tries = []
def draw(i, cell, ss):  # 1個を描いて返す。同時に動かすと、たまに真っ白になるので、描けるまでやり直す
    w = threading.current_thread().name.split('_')[-1]; png = os.path.join(PROF, f'{i}.png'); url = 'file:///' + os.path.join(DIR, 'render.html').replace('\\', '/') + f'?cell={cell}&ss={ss}&only={i}'
    keep = os.path.join(PROF, f'keep_{i}_{cell}_{ss}_{key(i)}.png')  # 前に描いた絵（形も光も変わっていなければ、それを使う）
    if os.path.exists(keep): return Image.open(keep).convert('RGBA')
    for turn in range(10):
        if os.path.exists(png): os.remove(png)
        try: subprocess.run([CHROME, '--headless=new', '--use-angle=gl', '--disable-gpu-watchdog', '--hide-scrollbars', '--allow-file-access-from-files', '--default-background-color=00000000', f'--user-data-dir={os.path.join(PROF, "w" + w)}', '--window-size=600,500', f'--screenshot={png}', url], capture_output=True, timeout=20)
        except subprocess.TimeoutExpired: continue
        if not os.path.exists(png): continue
        im = Image.open(png).convert('RGBA'); g = im.crop((0, 0, cell, cell))
        if im.crop((0, cell, im.width, im.height)).getchannel('A').getextrema()[1]: im.save(os.path.join(PROF, f'err{i}.png')); raise SystemExit(f'{i} 番にまちがいがあります（{PROF}\\err{i}.png にエラーの文字）')
        if g.getchannel('A').getextrema()[1] > 200 and g.getpixel((0, 0))[3] < 60: g.save(keep); return g  # 左上まで塗られているのは、描く所が落ちたときの印
        tries.append(i)
    raise SystemExit(f'{i} 番が描けません')

def shine(im):  # 真髄だけ：品物の形に沿って、白く光らせる（12/26 てち）。マスのはしで光が切れないよう、ふちへ向けて消す
    w = im.width; u = w / 128; a = im.getchannel('A').point(lambda v: 255 if v > 200 else 0)
    g = ImageChops.lighter(a.filter(ImageFilter.GaussianBlur(2.2 * u)).point(lambda v: min(255, round(v * .95))), a.filter(ImageFilter.GaussianBlur(7 * u)).point(lambda v: min(255, round(v * .85))))
    m = Image.new('L', (w, w), 0); k = round(5 * u); m.paste(255, (k, k, w - k, w - k)); g = ImageChops.multiply(g, m.filter(ImageFilter.GaussianBlur(2.4 * u)))
    back = Image.new('RGBA', (w, w), (255, 255, 255, 0)); back.putalpha(g); return Image.alpha_composite(back, im)

def draw_all(ids, cell, ss):  # 4個ずつ同時に描く
    os.makedirs(PROF, exist_ok=True); glsl()
    with ThreadPoolExecutor(4) as ex:
        try: got = dict(zip(ids, ex.map(lambda i: draw(i, cell, ss), ids)))
        finally: os.remove(os.path.join(DIR, 'glsl.js'))
    for k, im in got.items():  # はしで切れている品がないか
        a = im.getchannel('A'); w = im.width; edge = max(a.crop(b).getextrema()[1] for b in ((0, 0, w, 1), (0, w - 1, w, w), (0, 0, 1, w), (w - 1, 0, w, w)))
        if edge > 60: print(f'△ {k} 番は、はしで切れているかも（{edge}）')
    print('やり直した回数：', len(tries)); return {n: shine(im) if n >= 27 else im for n, im in got.items()}

if __name__ == '__main__':
    if '--look' in sys.argv:
        i = sys.argv.index('--look'); png = os.path.abspath(sys.argv[i + 1]); ids = [int(x) for x in sys.argv[i + 2].split(',')] if len(sys.argv) > i + 2 else list(range(37)); c = 256 if len(ids) < 20 else 180; cols = 6 if len(ids) < 20 else 10
        got = draw_all(ids, c, 2); im = Image.new('RGBA', (cols * c, -(-len(ids) // cols) * c), '#20264d')
        for k, n in enumerate(ids): im.alpha_composite(got[n], (k % cols * c, k // cols * c))
        im.convert('RGB').save(png); print(png)
    else:
        got = draw_all(list(range(37)), CELL, 4); im = Image.new('RGBA', (CELL * 10, CELL * 4)); out = os.path.join(ROOT, 'icons', 'kotsubo', 'relics.webp')
        for n, g in got.items(): k = n if n < 7 else n + 3; im.paste(g, (k % 10 * CELL, k // 10 * CELL))
        im.save(out, 'WEBP', quality=90, method=6); print('書き出しました：', out, os.path.getsize(out), 'バイト', len(got), '個')
