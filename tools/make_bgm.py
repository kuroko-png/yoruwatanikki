# BGM「夜風のしるべ」を作る（bgm/ に書き出す）
#
#   sudo apt-get install fluidsynth musescore-general-soundfont-lossless ffmpeg
#   pip install numpy scipy mido
#   python tools/make_bgm.py
#
# 「風の憧憬」（クロノ・トリガー）の雰囲気へのオマージュ。似せたのは空気感だけ
# （短調・ピチカートのくり返し・笛と弦・やわらかい打楽器・こだま）で、メロディ・コード進行・伴奏の形は自作。
# 音源は MuseScore_General（MIT／一部 CC0・PD）なので、できた曲はそのまま使える。
#
# 書き出すもの
#   yokaze.mp3        聴く用（終わりの和音まで）
#   yokaze_loop.ogg   くり返し用（頭と終わりが切れ目なくつながる）
#   yokaze.mid        楽譜データ（パートごと）
import os
import random
import subprocess
import sys
import tempfile
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mido
import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d, uniform_filter1d

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'bgm'
SF2 = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
SR = 48000
BPM = 100
TPB = 480                      # 1拍の細かさ（MIDI）
BAR = 4                        # 4拍子
SPB = SR * 60 // BPM           # 1拍のサンプル数（28800。割り切れるテンポにしてある）

# ───────── 音の名前 ─────────
STEP = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)


def pitch(s):
    n = STEP[s[0]]
    i = 1
    if s[1] in '#b':
        n += 1 if s[1] == '#' else -1
        i = 2
    return n + 12 * (int(s[i:]) + 1)


def P(s):
    return [pitch(x) for x in s.split()]


# ───────── 和音（低音 / 分散和音の5音 / 弦の和音）─────────
CH = {
    'Em9':   ('E2',  'E3 B3 F#4 G4 B4',  'G3 B3 D4 F#4'),
    'D/E':   ('E2',  'D3 A3 E4 F#4 A4',  'F#3 A3 D4 F#4'),
    'C/E':   ('E2',  'E3 B3 E4 G4 B4',   'G3 B3 C4 E4'),
    'CM9':   ('C2',  'C3 G3 D4 E4 B4',   'G3 B3 D4 E4'),
    'D/C':   ('C2',  'D3 A3 E4 F#4 A4',  'F#3 A3 D4 E4'),
    'G/B':   ('B1',  'B2 G3 D4 G4 B4',   'G3 B3 D4 G4'),
    'Am9':   ('A1',  'A2 E3 B3 C4 G4',   'G3 B3 C4 E4'),
    'Am7':   ('A1',  'A2 E3 A3 C4 G4',   'G3 A3 C4 E4'),
    'Bm7':   ('B1',  'B2 F#3 A3 D4 F#4', 'F#3 A3 B3 D4'),
    'Dsus':  ('D2',  'D3 A3 D4 G4 A4',   'G3 A3 D4 G4'),
    'D':     ('D2',  'D3 A3 E4 F#4 A4',  'F#3 A3 D4 F#4'),
    'D7':    ('D2',  'D3 A3 C4 F#4 A4',  'F#3 A3 C4 D4'),
    'Em7':   ('E2',  'E3 B3 D4 G4 B4',   'G3 B3 D4 E4'),
    'GM7':   ('G1',  'G2 D3 B3 D4 F#4',  'F#3 B3 D4 G4'),
    'F#m7b5': ('F#1', 'F#2 E3 A3 C4 E4', 'E3 A3 C4 E4'),
    'B7sus': ('B1',  'B2 F#3 A3 E4 F#4', 'F#3 A3 B3 E4'),
    'B7':    ('B1',  'B2 F#3 A3 D#4 F#4', 'F#3 A3 B3 D#4'),
}

# ───────── 構成（1小節に1〜2個の和音）─────────
FORM = {
    'intro':  'Em9 | D/E | C/E | D/E',
    'A1':     'Em9 | D/E | CM9 | G/B | Am9 | Bm7 | CM9 | Dsus D',
    'A2':     'Em9 | D/E | CM9 | G/B | Am9 | B7sus B7 | Em9 | D',
    'B':      'CM9 | D | Bm7 | Em7 | Am7 | D7 | GM7 | B7sus B7',
    'C':      'CM9 | Bm7 | Am7 | GM7 | F#m7b5 | B7sus B7 | Em9 | D',
    'A3':     'Em9 | D/E | CM9 | G/B | Am9 | Bm7 | CM9 | Dsus D',
    'outro':  'CM9 | D/C | Am9 | B7sus',
}
ORDER = ['intro', 'A1', 'A2', 'B', 'C', 'A3', 'outro']

bars = []                      # [(区間名, 区間の中の番号, [和音, …])]
START = {}
for name in ORDER:
    START[name] = len(bars)
    for i, b in enumerate(FORM[name].split('|')):
        bars.append((name, i, b.split()))
NBAR = len(bars)
LOOP_BEATS = NBAR * BAR


def chord_at(beat):
    _, _, cs = bars[int(beat // BAR) % NBAR]
    return cs[int((beat % BAR) // (BAR / len(cs)))]


# ───────── 旋律（音名:拍。r は休み。~ は前打音つき。| は小節の見やすさ用）─────────
MEL_A1 = '''
~F#5:1.5 G5:.5 F#5:.5 E5:.5 B4:1 | D5:1.5 E5:.5 A4:2 |
G4:.5 B4:.5 ~E5:1.5 D5:.5 B4:1 | D5:3 B4:.5 D5:.5 |
~E5:1.5 F#5:.5 G5:.5 F#5:.5 E5:1 | F#5:1.5 D5:.5 B4:1 D5:.5 E5:.5 |
E5:1 G5:1 ~B5:1.5 A5:.5 | A5:2 F#5:1 B4:.5 D5:.5 |'''
MEL_A2 = '''
~F#5:1.5 G5:.5 F#5:.5 E5:.5 B4:1 | D5:1.5 E5:.5 A5:2 |
~B5:1.5 A5:.5 G5:1 E5:.5 G5:.5 | A5:.5 G5:.5 D5:2 E5:.5 F#5:.5 |
~G5:1.5 F#5:.5 E5:1 C5:1 | F#5:1.5 E5:.5 D#5:1 B4:1 |
E5:4 | r:3 G5:.5 A5:.5 |'''
MEL_B = '''
B5:2.5 A5:.5 G5:.5 A5:.5 | A5:1.5 F#5:.5 D5:2 |
F#5:.5 A5:.5 D6:2 B5:1 | G5:3 E5:.5 G5:.5 |
C6:1.5 B5:.5 A5:1 G5:1 | A5:1.5 G5:.5 F#5:1 D5:1 |
G5:.5 A5:.5 B5:3 | A5:1.5 G5:.5 F#5:1 D#5:1 |'''
MEL_C = '''
~E5:2 D5:1 B4:1 | D5:2 A4:1 B4:1 |
~C5:2 B4:1 G4:1 | B4:3 D5:1 |
~E5:2 C5:1 A4:1 | E5:2 D#5:2 |
E5:1 F#5:1 G5:1 A5:1 | A5:2 F#5:1 B4:.5 D5:.5 |'''
MEL_OUT = '''
~G5:1.5 F#5:.5 E5:2 | r:2 A4:.5 B4:.5 D5:1 |
E5:3 C5:1 | B4:4 |'''

# 裏の旋律
CELLO_A2 = '''
r:2 G3:1 B3:1 | A3:2 F#3:.5 A3:.5 D4:1 |
E4:2 D4:1 B3:1 | G3:1 A3:.5 B3:.5 D4:2 |
C4:2 B3:1 A3:1 | F#3:2 A3:2 |
G3:1 A3:.5 B3:.5 E4:2 | D4:2 F#3:1 A3:1 |'''
HORN_B = '''
E4:4 | D4:2 F#4:2 | D4:3 F#4:1 | E4:4 |
C4:2 E4:2 | F#4:2 C4:2 | D4:2 B3:2 | E4:2 D#4:2 |'''
DESC_A3 = '''
r:3 B5:.5 D6:.5 | r:2 D6:1.5 E6:.5 |
E6:2 D6:1 B5:1 | r:1 G5:.5 A5:.5 B5:1 D6:1 |
C6:2 B5:2 | A5:2 D6:2 |
E6:4 | D6:3 r:1 |'''
FLUTE_END = 'B4:8 |'


def parse(text, start, strict=True):
    """[(拍, 長さ, 音, 前打音か)]。小節の長さが合わなければ止める"""
    out, t = [], start
    for i, bar in enumerate([b for b in text.split('|') if b.strip()]):
        t0 = t
        for tok in bar.split():
            g = tok.startswith('~')
            n, d = tok.lstrip('~').split(':')
            if n != 'r':
                out.append((t, float(d), pitch(n), g))
            t += float(d)
        if strict and abs(t - t0 - BAR) > 1e-6:
            sys.exit(f'小節の長さが合いません：{bar.strip()}（{t - t0}拍）')
    return out


# ───────── パートごとの MIDI ─────────
class Part:
    """1パート＝1つの MIDI。後で別々に鳴らして混ぜる"""

    def __init__(self, name, bank, prog, drum=False):
        self.name, self.bank, self.prog, self.drum = name, bank, prog, drum
        self.notes = []        # (拍, 長さ, 音, 強さ)
        self.ccs = []          # (拍, 番号, 値)
        self.rnd = random.Random(name)

    def note(self, t, d, n, v, human=.008):
        """human＝人が弾いたようなずれ（拍）"""
        t = max(0, t + self.rnd.gauss(0, human)) if human else t
        v = int(min(127, max(1, v + self.rnd.gauss(0, 3))))
        self.notes.append((t, d, n, v))

    def cc(self, t, c, v):
        self.ccs.append((max(0, t), c, int(min(127, max(0, v)))))

    def track(self, passes, ending=None, ch=0, bank=None):
        """passes 回くり返して（最後に ending をつけて）MIDI のトラックにする"""
        ch = 9 if self.drum else ch
        src = [(k * LOOP_BEATS, self) for k in range(passes)] + ([(passes * LOOP_BEATS, ending)] if ending else [])
        evs = [(t + o, 1, ('cc', c, v)) for o, p in src for t, c, v in p.ccs]
        same = {}
        for o, p in src:
            for t, d, n, v in p.notes:
                same.setdefault(n, []).append([t + o, t + o + d, v])
        for n, xs in same.items():
            xs.sort()
            for i, (a, z, v) in enumerate(xs):
                # 同じ高さを弾き直すときは、前の音を先に離す（離す合図が後の音を消さないように）
                if i + 1 < len(xs):
                    z = min(z, xs[i + 1][0] - .02)
                evs.append((a, 2, ('on', n, v)))
                evs.append((max(z, a + .01), 0, ('off', n)))
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage('track_name', name=self.name))
        tr.append(mido.Message('control_change', channel=ch, control=0, value=self.bank if bank is None else bank))
        tr.append(mido.Message('program_change', channel=ch, program=self.prog))
        last = 0
        for tick, _, m in sorted((round(t * TPB), o, m) for t, o, m in evs):
            dt, last = tick - last, tick
            if m[0] == 'on':
                tr.append(mido.Message('note_on', channel=ch, note=m[1], velocity=m[2], time=dt))
            elif m[0] == 'off':
                tr.append(mido.Message('note_off', channel=ch, note=m[1], time=dt))
            else:
                tr.append(mido.Message('control_change', channel=ch, control=m[1], value=m[2], time=dt))
        return tr


def sing(part, notes, vel, base=88, swell=26, vib=46, octave=0, grace=True):
    """歌うように鳴らす：音ごとのふくらみ（CC11）と、伸ばす音だけ遅れてかかるビブラート（CC1）"""
    for i, (t, d, n, g) in enumerate(notes):
        n += 12 * octave
        joined = i + 1 < len(notes) and abs(notes[i + 1][0] - (t + d)) < 1e-6
        if g and grace:        # 前打音：和音の音階で1つ下から
            low = n - (1 if n % 12 in (7, 0) else 2)
            part.note(t - .02, .13, low, vel - 16, 0)
            t, d = t + .1, d - .1
        part.note(t, d + (.03 if joined else -.06), n, vel + (4 if d >= 1.5 else 0), .006)
        k = max(2, int(d / .125))
        for j in range(k):
            x = j / k
            shape = np.sin(np.pi * min(1, x * .8 + .12)) if d >= 1 else .72
            part.cc(t + d * x, 11, base + swell * shape)
            part.cc(t + d * x, 1, vib * min(1, max(0, (d * x - .55) / .9)))


def pad(part, a, b, vel, lo=62, hi=96):
    """弦の和音。同じ音はつないだまま、小節ごとにゆっくりふくらむ"""
    held = {}
    t = a * BAR
    while t < b * BAR:
        span = BAR / len(bars[int(t // BAR)][2])
        want = set(P(CH[chord_at(t)][2]))
        for n in [n for n in held if n not in want]:
            part.note(held[n], t - held[n] + .12, n, vel, 0)
            del held[n]
        for n in want:
            held.setdefault(n, t)
        t += span
    for n, s in held.items():
        part.note(s, b * BAR - s + .05, n, vel, 0)
    for i in range(int((b - a) * BAR * 4)):
        x = i / 4
        part.cc(a * BAR + x, 11, lo + (hi - lo) * (.5 - .5 * np.cos(2 * np.pi * x / (BAR * 2))))


# 分散和音の形（8分音符。3＋3＋2 の重心で、2小節で1まとまり）
PIZZ = [[0, 2, 4, 1, 3, 4, 2, 3], [0, 3, 2, 1, 4, 3, 1, 2]]
ACC = [1, .62, .74, .92, .62, .74, .86, .66]


def section(name):
    s = START[name]
    return s, s + len(FORM[name].split('|'))


def build():
    parts = {}

    def new(key, name, bank, prog, drum=False):
        parts[key] = Part(name, bank, prog, drum)
        return parts[key]

    pz = new('pizz', 'Pizzicato', 0, 45)
    gt = new('guitar', 'Nylon Guitar', 0, 24)
    hp = new('harp', 'Harp', 0, 46)
    bs = new('bass', 'Fretless Bass', 0, 35)
    st = new('strings', 'Strings', 0, 49)
    fl = new('flute', 'Flute', 0, 73)
    oc = new('ocarina', 'Ocarina', 0, 79)
    vn = new('violins', 'Violins', 20, 49)
    vc = new('cello', 'Cello', 0, 42)
    hn = new('horn', 'Horns', 0, 60)
    ob = new('oboe', 'Oboe', 0, 68)
    gl = new('glock', 'Celesta', 0, 8)
    pc = new('perc', 'Percussion', 0, 0, True)

    # ピチカート：ずっと続くくり返し。Cの前半は休んで、後半で戻る
    for b, (sec, i, cs) in enumerate(bars):
        if sec == 'C' and i < 4:
            continue
        loud = {'intro': 70, 'A1': 72, 'A2': 74, 'B': 78, 'C': 58 + i * 3, 'A3': 80, 'outro': 72}[sec]
        for k in range(8):
            t = b * BAR + k * .5
            arp = P(CH[chord_at(t)][1])
            n = arp[PIZZ[b % 2][k]]
            pz.note(t, .4, n + (12 if n < 52 else 0), loud * ACC[k])
            if sec in ('B', 'A3') and k in (0, 3, 6):      # 盛り上がるところは上を重ねる
                pz.note(t, .4, arp[PIZZ[b % 2][k]] + 12, loud * .55)

    # ギター：16分のつまびき（A1から）
    GT = [(0, 0), (.75, 2), (1, 3), (1.5, 1), (1.75, 4), (2, 2), (2.5, 3), (2.75, 1), (3, 4), (3.5, 2)]
    for b, (sec, i, cs) in enumerate(bars):
        if sec in ('intro', 'outro'):
            continue
        v = {'A1': 58, 'A2': 60, 'B': 66, 'C': 54, 'A3': 66}[sec]
        for dt, k in GT:
            t = b * BAR + dt
            gt.note(t, 1.1, P(CH[chord_at(t)][1])[k], v + (8 if dt in (0, 1.5) else 0), .01)

    # ハープ：B は上で8分、C は主役のうねる16分、終わりと切れ目に駆け上がり
    for b, (sec, i, cs) in enumerate(bars):
        for k in range(16):
            t = b * BAR + k * .25
            arp = P(CH[chord_at(t)][1])
            if sec == 'C':
                up = arp + [arp[1] + 12, arp[2] + 12, arp[3] + 12]
                hp.note(t, 1.2, up[[0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 4, 3, 2, 1][k]],
                        52 + 12 * np.sin(np.pi * k / 15) + (i if i > 3 else 0), .008)
            elif sec == 'B' and k % 2 == 0:
                hp.note(t, .9, arp[[1, 3, 4, 2, 4, 3, 4, 2][k // 2]] + 12, 46 + (6 if k in (0, 6, 12) else 0))
            elif sec in ('intro', 'outro') and k == 0:
                for j, n in enumerate(arp):                # じゃらん、と1回
                    hp.note(t + j * .07, 3, n + 12, 50 - j * 2, 0)
    SCALE = [0, 2, 4, 6, 7, 9, 11]                         # Eの自然短音階（ド=0で数えた G の音階）
    run = [n for n in range(62, 92) if n % 12 in SCALE]
    for sec in ('B', 'A3'):                                # 前の小節の最後の1拍で駆け上がる
        t1 = START[sec] * BAR
        r = run[:14]
        for j, n in enumerate(r):
            hp.note(t1 - 1.1 + j * 1.05 / len(r), 1.2, n, 40 + j * 2, 0)

    # ベース：付点のゆれ。小節の終わりで次の根音へ寄る
    for b, (sec, i, cs) in enumerate(bars):
        if sec == 'intro' or (sec == 'C' and i < 4):
            if sec == 'C':
                bs.note(b * BAR, 3.8, pitch(CH[cs[0]][0]), 66)
            continue
        v = {'A1': 74, 'A2': 78, 'B': 84, 'C': 74, 'A3': 86, 'outro': 70}[sec]
        t = b * BAR
        r1, r2 = pitch(CH[cs[0]][0]), pitch(CH[cs[-1]][0])
        nxt = pitch(CH[chord_at(t + BAR)][0])
        if sec == 'outro':
            bs.note(t, 3.7, r1, v)
            continue
        fifth = r2 + 7
        if chord_at(t).startswith('F#'):
            fifth = r2 + 12
        bs.note(t, 1.35, r1, v)
        bs.note(t + 1.5, .4, r1, v - 14)
        bs.note(t + 2, 1.35 if i % 2 == 0 else .9, fifth if len(cs) == 1 else r2, v - 6)
        if i % 2 == 1:
            step = nxt - 2 if nxt > r2 else nxt + (2 if (nxt + 2) % 12 in SCALE else 1)
            bs.note(t + 3, .45, r2, v - 12)
            bs.note(t + 3.5, .42, step, v - 10)
        else:
            bs.note(t + 3.5, .42, r2, v - 14)

    # 弦の和音
    pad(st, 0, START['A1'], 66, 56, 92)
    pad(st, *section('A1'), 62)
    pad(st, *section('A2'), 68)
    pad(st, *section('B'), 78, 72, 108)
    pad(st, *section('C'), 58, 54, 88)
    pad(st, *section('A3'), 80, 74, 110)
    pad(st, *section('outro'), 66, 56, 92)

    # 主旋律
    at = lambda s: START[s] * BAR
    A1, A2, B, C, OUTM = (parse(m, at(s)) for m, s in
                          ((MEL_A1, 'A1'), (MEL_A2, 'A2'), (MEL_B, 'B'), (MEL_C, 'C'), (MEL_OUT, 'outro')))
    A3 = parse(MEL_A1, at('A3'))
    sing(oc, A1, 84)                                       # A1：オカリナ（笛をうすく重ねる）
    sing(fl, A1, 58, base=66, swell=20)
    sing(fl, A2, 88)                                       # A2：笛＋弦が下から支える
    sing(vn, A2, 66, base=70, swell=24, vib=0, octave=-1, grace=False)
    sing(vc, parse(CELLO_A2, at('A2')), 78, base=80)
    sing(vn, B, 92, base=88, swell=34, vib=0, grace=False)  # B：弦が主役
    sing(fl, B, 76, base=78, swell=28)
    sing(hn, parse(HORN_B, at('B')), 66, base=70, swell=30, vib=0)
    sing(ob, C, 82, base=82, swell=30)                     # C：オーボエとハープ
    sing(vc, [(t, d, n - 12, g) for t, d, n, g in C[-6:]], 68, base=66, swell=30, grace=False)
    sing(vn, A3, 94, base=88, swell=34, vib=0, grace=False)  # A3：全員。上で笛が応える
    sing(oc, A3, 82, base=84)
    sing(fl, parse(DESC_A3, at('A3')), 74, base=74, swell=26)
    sing(vc, [(t - at('A2') + at('A3'), d, n, g) for t, d, n, g in parse(CELLO_A2, at('A2'))][:18],
         72, base=74)
    sing(fl, OUTM, 74, base=74, swell=24)

    # チェレスタ：旋律のすき間に小さく光る
    for sec, beats in (('A2', (2.5, 3, 3.5)), ('B', (1.5, 3.5)), ('A3', (2.5, 3, 3.5)), ('outro', (1, 2.5, 3))):
        a, z = section(sec)
        for b in range(a, z):
            if sec != 'B' and (b - a) % 2 == 0 and sec != 'outro':
                continue
            for j, dt in enumerate(beats):
                gl.note(b * BAR + dt, 1.2, P(CH[chord_at(b * BAR + dt)][1])[4 - j % 3] + 12, 46 - j * 3)

    # 打楽器：シェイカー・ボンゴ・コンガ・タンバリン・トライアングル
    SHK, TMB, TRI, BHI, BLO, CGM, CGO, CGL, KICK, RIM, CRASH = 82, 54, 81, 60, 61, 62, 63, 64, 36, 37, 49
    for b, (sec, i, cs) in enumerate(bars):
        t = b * BAR
        if sec == 'intro' and i < 2 or sec == 'outro' and i >= 2:
            continue
        if sec == 'C' and i < 4:
            pc.note(t, 1, TRI, 44)
            continue
        full = sec in ('B', 'A3')
        lift = {'intro': -16, 'A1': -4, 'A2': 0, 'B': 6, 'C': -12 + 2 * i, 'A3': 8, 'outro': -14}[sec]
        for k in range(16):                                # シェイカー
            if k % 2 and sec in ('intro', 'outro', 'C'):
                continue
            pc.note(t + k * .25, .1, SHK, (56 if k % 4 == 2 else 40 if k % 2 == 0 else 26) + lift, .006)
        if sec in ('intro', 'outro'):
            continue
        for dt, n, v in ((0, CGL, 62), (.75, BLO, 40), (1.5, CGO, 58), (2, CGM, 38),
                         (2.5, BHI, 46), (3, CGO, 54), (3.5, BLO, 44), (3.75, BHI, 34)):
            pc.note(t + dt, .3, n, v + lift, .008)
        if full:
            pc.note(t, .3, KICK, 58, .004)
            pc.note(t + 2.5, .3, KICK, 44, .004)
            for dt in (1, 3):
                pc.note(t + dt, .3, TMB, 46, .008)
                pc.note(t + dt, .3, RIM, 34, .006)
        elif sec == 'A2':
            pc.note(t + 3, .3, TMB, 34, .008)
        if i % 4 == 0:
            pc.note(t, 1, TRI, 48 + lift)
        if i == 7:                                         # 次へのつなぎ
            for j, (dt, n) in enumerate(((3, BHI), (3.25, BHI), (3.5, BLO), (3.75, CGL))):
                pc.note(t + dt, .3, n, 50 + j * 5 + lift, .004)
    for sec in ('B', 'A3'):
        pc.note(START[sec] * BAR, 2, CRASH, 48, 0)
    return parts


def endings():
    """聴く用の、終わりの和音（Em(add9) をハープで駆け上がって、笛が残る）"""
    e = {}
    tmp = None

    def take(key):
        nonlocal tmp
        if key:
            e[key] = tmp
        tmp = Part('end', 0, 0)
    take(None)
    for j, n in enumerate(P('E2 B2 G3 B3 F#4 G4 B4 F#5 G5 B5 E6')):
        tmp.note(j * .11, 7, n, 62 - j * 2, 0)
    take('harp')
    tmp.cc(0, 11, 60)
    for i in range(32):
        tmp.cc(i / 4, 11, 84 * np.cos(np.pi / 2 * i / 32) ** .7)
    for n in P('E3 G3 B3 F#4'):
        tmp.note(0, 8, n, 60, 0)
    take('strings')
    sing(tmp, parse(FLUTE_END, 0, False), 62, base=60, swell=22)
    take('flute')
    tmp.note(0, 7, pitch('E2'), 64, 0)
    take('bass')
    for j, (dt, n) in enumerate(((1.5, 'B4'), (2, 'F#5'), (2.5, 'B5'), (4, 'E6'))):
        tmp.note(dt, 3, pitch(n), 42 - j * 2, 0)
    take('glock')
    tmp.note(0, 1, 81, 40, 0)
    take('perc')
    return e


# ───────── 鳴らす・混ぜる ─────────
#        音量dB 左右   残響  こだま 低い音を切るHz
MIX = {
    'pizz':    (4,   -.28, .30, .34, 140),
    'guitar':  (-5,   .42, .22, .10, 110),
    'harp':    (-5,  -.50, .42, .22, 90),
    'bass':    (-2,   .00, .06, .00, 35),
    'strings': (-3,   .12, .50, .00, 170),
    'flute':   (-3,   .10, .42, .20, 220),
    'ocarina': (-4,  -.05, .42, .24, 220),
    'violins': (0.5,  -.20, .48, .08, 180),
    'cello':   (-6,   .30, .40, .00, 80),
    'horn':    (-4.5,   .25, .52, .00, 110),
    'oboe':    (-3.5,   .05, .46, .22, 200),
    'glock':   (-3,   .55, .50, .36, 300),
    'perc':    (-1.5,   .05, .24, .05, 45),
}


def meta_track():
    tr = mido.MidiTrack()
    tr.append(mido.MetaMessage('track_name', name='Yokaze no Shirube'))
    tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM)))
    tr.append(mido.MetaMessage('time_signature', numerator=4, denominator=4))
    tr.append(mido.MetaMessage('key_signature', key='Em'))
    return tr


def save_midi(path, tracks):
    m = mido.MidiFile(ticks_per_beat=TPB)
    m.tracks += [meta_track()] + tracks
    m.save(path)


def play(tr, tmp, n, tag):
    """1パートを鳴らして n サンプルにそろえる（音源の残響は切る。あとで自前でかける）"""
    mid, wav = tmp / f'{tag}.mid', tmp / f'{tag}.wav'
    save_midi(mid, [tr])
    subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-O', 'float',
                    '-o', 'synth.polyphony=512', '-T', 'wav', '-F', str(wav), SF2, str(mid)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', wavfile.WavFileWarning)
        x = wavfile.read(wav)[1].astype(np.float64)
    wav.unlink()
    y = np.zeros((n, 2))
    y[:min(n, len(x))] = x[:n]
    return y


def reverb_ir(sec=2.6, seed=7):
    """残響：帯域ごとに消える速さの違うノイズ（高い音ほど早く消える）"""
    rng = np.random.default_rng(seed)
    n = int(sec * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for lo, hi, rt, g in ((150, 500, 2.1, 1), (500, 1500, 1.9, 1), (1500, 4000, 1.4, .8), (4000, 9000, .8, .5)):
        sos = signal.butter(2, (lo, hi), 'bandpass', fs=SR, output='sos')
        ir += g * signal.sosfilt(sos, rng.standard_normal((n, 2)), axis=0) * 10 ** (-3 * t / rt)[:, None]
    ir *= np.minimum(1, t / .012)[:, None]
    ir = np.vstack([np.zeros((int(.022 * SR), 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))


def echo(x, beats=.75, fb=.42, taps=6):
    """こだま：付点8分で左右に行き来し、返るたびに丸くなる"""
    y = np.zeros_like(x)
    sos = signal.butter(1, 3800, 'low', fs=SR, output='sos')
    w, d = x.mean(1), int(SPB * beats)
    for k in range(1, taps + 1):
        w = signal.sosfilt(sos, w)
        g = fb ** (k - 1)
        if k * d >= len(w):
            break
        y[k * d:, (k + 1) % 2] += g * w[:-k * d]
        y[k * d:, k % 2] += .25 * g * w[:-k * d]
    return y


def wind(loop, n):
    """風の音：頭と終わりがつながるように、1周ぶんを輪にして作る"""
    rng = np.random.default_rng(3)
    f = np.fft.rfftfreq(loop, 1 / SR)
    out = np.zeros((loop, 2))
    t = np.arange(loop) / loop
    for c, w, rate, ph in ((330, 120, 9, 0), (560, 170, 13, 1.7), (900, 260, 17, 3.1)):
        for ch in (0, 1):
            s = np.fft.rfft(rng.standard_normal(loop)) * np.exp(-.5 * ((f - c) / w) ** 2)
            g = (.5 + .5 * np.sin(2 * np.pi * rate * t + ph + ch * .8)) ** 1.6
            x = np.fft.irfft(s, loop)
            out[:, ch] += x / x.std() * g * (500 / c) ** .8
    env = np.interp(np.arange(loop) / SPB / BAR,           # 静かなところでだけ聞こえる
                    [0, 3, 5, START['C'] - 1, START['C'] + 1, START['C'] + 4, START['C'] + 7,
                     START['outro'], START['outro'] + 3, NBAR],
                    [1, .8, .12, .05, .8, .7, .1, .1, 1, 1])
    out *= env[:, None] * 10 ** (-46 / 20)
    return np.tile(out, (n // loop + 1, 1))[:n]


def master(x):
    x = signal.sosfilt(signal.butter(2, 28, 'high', fs=SR, output='sos'), x, axis=0)
    hi = signal.sosfilt(signal.butter(1, 3500, 'high', fs=SR, output='sos'), x, axis=0)
    x = x + .4 * hi                                        # 高いところを少しだけ明るく
    lvl = np.sqrt(signal.sosfilt(signal.butter(1, 6, 'low', fs=SR, output='sos'), (x ** 2).mean(1)).clip(1e-12))
    over = np.maximum(0, 20 * np.log10(lvl / 10 ** (-20 / 20)))
    return x * 10 ** (-over * .35 / 20)[:, None]           # ゆるく押さえて音量をそろえる


def loudness(x, tmp):
    p = tmp / 'l.wav'
    wavfile.write(p, SR, x.astype(np.float32))
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(p), '-af', 'ebur128', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    return float(r[r.rindex('I:') + 2:].split()[0])


def limit(x, ceil=10 ** (-1.5 / 20)):
    """はみ出す山だけを先読みで押さえる"""
    w = int(.004 * SR)
    pk = np.abs(x).max(1)
    g = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    g = uniform_filter1d(minimum_filter1d(g, 2 * w + 1), w)
    return x * g[:, None]


def render(parts, passes, ending, tmp, stems=None):
    n = passes * LOOP_BEATS * SPB + (12 * SPB if ending else 0)
    dry, rev, ech = (np.zeros((n, 2)) for _ in range(3))

    def one(key):                                          # 音源で鳴らすところは、パートごとに同時に進める
        x = play(parts[key].track(passes, ending.get(key) if ending else None), tmp, n, key)
        return signal.sosfilt(signal.butter(2, MIX[key][4], 'high', fs=SR, output='sos'), x, axis=0)
    with ThreadPoolExecutor(min(4, os.cpu_count() or 1)) as ex:
        waves = ex.map(one, parts)
    for key, x in zip(parts, waves):
        db, pan, r, e, _ = MIX[key]
        x *= 10 ** (db / 20)
        th = (pan + 1) * np.pi / 4                         # 音源の左右の広がりは残して、位置だけ寄せる
        x = x * np.array([np.cos(th), np.sin(th)]) * np.sqrt(2)
        dry += x
        rev += r * x
        ech += e * x
        if stems is not None:
            stems[key] = x
    ec = echo(ech)
    ir = reverb_ir()
    wet = np.stack([signal.fftconvolve(rev[:, c] + .35 * ec[:, c], ir[:, c])[:n] for c in (0, 1)], 1)
    return master(dry + ec + .8 * wet + wind(LOOP_BEATS * SPB, n))


def main():
    OUT.mkdir(exist_ok=True)
    parts = build()
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        chs = [c for c in range(16) if c != 9]             # 楽譜データは、どの音源でも鳴るように標準の音色番号で
        save_midi(OUT / 'yokaze.mid', [p.track(1, endings().get(k), chs[i], 0) for i, (k, p) in enumerate(parts.items())])
        full = render(parts, 1, endings(), tmp)
        two = render(parts, 2, None, tmp)
        gain = 10 ** ((-16 - loudness(full, tmp)) / 20)    # 音量は -16 LUFS
        L = LOOP_BEATS * SPB
        full = limit(full * gain)
        fade = int(3 * SR)
        full[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
        loop = limit(two * gain)[L:2 * L]                  # 2周目だけを切り出す＝1周目の余韻が頭に入っている
        for x, name, enc in ((full, 'yokaze.mp3', ['-c:a', 'libmp3lame', '-b:a', '256k']),
                             (loop, 'yokaze_loop.ogg', ['-c:a', 'libvorbis', '-q:a', '6'])):
            wavfile.write(tmp / 'o.wav', SR, x.astype(np.float32))
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(tmp / 'o.wav'), *enc,
                            '-metadata', 'title=夜風のしるべ', str(OUT / name)], check=True)
            print(f'{name}: {len(x) / SR:.2f}秒 / {(OUT / name).stat().st_size / 1e6:.1f}MB')


if __name__ == '__main__':
    main()
