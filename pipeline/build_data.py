"""T1.4: edl.json, film-data.js and vo.wav from topic.json + script.json + timing.json; then acceptance checks.
usage: python pipeline/build_data.py [topics/<name>/topic.json]"""
import json, math, sys
from pathlib import Path
import numpy as np, soundfile as sf
sys.path.insert(0, str(Path(__file__).parent))
import topic as TP

ROOT = Path(__file__).resolve().parents[1]
DATA, AUDIO = ROOT/'video/data', ROOT/'video/assets/audio'
SR, FPS = 48000, 30
TOPIC = TP.load()
timing = json.loads((DATA/'timing.json').read_text())
script = json.loads((DATA/'script.json').read_text())
D = timing['duration']
LN = {l['id']: l for l in timing['lines']}
T = TP.Anchors(timing)
R3 = lambda v: round(v, 3)
FAR = R3(D + 100)          # "never happens" time for optional events a topic leaves out

# ---------------- shots
SHOTS = [(s['id'], s['cam'], s['at'], s['move'], s['amount']) for s in TOPIC['shots']]
WHOOSH = {s['id'] for s in TOPIC['shots'] if s.get('whoosh')}
shots = [dict(id=i, cam=c, start=R3(T(a)), end=R3(T(SHOTS[n+1][2])) if n+1 < len(SHOTS) else D,
              move=dict(type=m, amount=v), whoosh=i in WHOOSH) for n,(i,c,a,m,v) in enumerate(SHOTS)]

# ---------------- overlays
overlays = [dict(id=o['id'], type=o['type'], start=R3(T(o['from'])), end=R3(T(o['to'])), props=o['props'],
                 beats=[dict(t=R3(T(b['at'])), do=b['do'], **({'target': b['target']} if 'target' in b else {}))
                        for b in o.get('beats', [])]) for o in TOPIC['overlays']]

# ---------------- acting (omitted fields persist)
acting = [dict(who=e['who'], t=R3(T(e['at'])), **{k: v for k, v in e.items() if k not in ('who', 'at')}) for e in TOPIC['acting']]
acting.sort(key=lambda e: e['t'])   # stable

# ---------------- pip path
RAD, F0 = 0.95, -0.70
RAD, F0 = 0.95, -0.70
POS = dict(desk=(-1.35, -0.95), shelf=(2.2, 0.85), noor=(-1.7, -2.1), camera=(0.9, 4.3))
def loop_point(lap):
    th = F0 + 2*math.pi*lap
    return (RAD*math.cos(th), RAD*math.sin(th))
def P(v):
    """Named position ('desk','shelf','noor','camera','loop:<lap>') or [x, z]."""
    if isinstance(v, str):
        return loop_point(float(v[5:])) if v.startswith('loop:') else POS[v]
    return tuple(v)
segs = []   # (t0, t1, mode, data)
for sg in TOPIC['path']:
    a, b = T(sg['from']), T(sg['to'])
    if sg['type'] == 'hold': segs.append((a, b, 0, P(sg['face'])))
    elif sg['type'] == 'loop': segs.append((a, b, 1, tuple(sg['laps'])))
    elif sg['type'] == 'move': segs.append((a, b, 2, (P(sg['a']), P(sg['b']))))
    else: raise ValueError(f"path segment type {sg['type']!r}: use hold, loop or move")
assert abs(segs[0][0]) < 1e-9 and abs(segs[-1][1] - D) < 1e-6, 'path must cover 0 -> END'

for a, b in zip(segs, segs[1:]): assert abs(a[1]-b[0]) < 1e-6 and a[1] > a[0], f'path segments must be contiguous: {a} -> {b}'

def trap(t, T_):
    """Trapezoid profile: fraction travelled, and its time derivative."""
    r = min(0.35, T_/3); v = 1/(T_-r); t = min(max(t, 0), T_)
    if t < r: return v*t*t/(2*r), v*t/r
    if t > T_-r: return 1 - v*(T_-t)**2/(2*r), v*(T_-t)/r
    return v*(t - r/2), v
def wrap(a): return (a + math.pi) % (2*math.pi) - math.pi

def state(seg, t, lap_in):
    t0, t1, mode, d = seg
    if mode == 1:
        f, df = trap(t-t0, t1-t0); l0, l1 = d
        lap = l0 + (l1-l0)*f
        x, z = loop_point(lap)
        return x, z, -(F0 + 2*math.pi*lap), df*(l1-l0)*2*math.pi*RAD, lap
    if mode == 2:
        f, df = trap(t-t0, t1-t0); (ax, az), (bx, bz) = d
        return ax+(bx-ax)*f, az+(bz-az)*f, math.atan2(bx-ax, bz-az), df*math.hypot(bx-ax, bz-az), lap_in
    raise ValueError

# per-segment start position, lap and yaw (yaw eased over 0.4 s from the previous heading, kept unwrapped)
_s = TOPIC.get('pathStart', 'desk')
if _s.startswith('loop:'):
    lap = float(_s[5:]); pos = loop_point(lap); yaw = -(F0 + 2*math.pi*lap) % (2*math.pi)
else:
    lap = 0.0; pos = P(_s); yaw = math.pi
info = []
def sample(k, t):
    t0, t1, mode, d = segs[k]; pos, lap, y0 = info[k]
    if mode == 0:
        x, z = pos; speed = 0.0; target = math.atan2(d[0]-x, d[1]-z); l = lap
    else:
        x, z, target, speed, l = state(segs[k], t, lap)
    u = min(1, (t-t0)/0.4); u = u*u*(3-2*u)
    # base(t) is the segment's own heading (continuous on the loop); ease out the initial mismatch
    base0 = -(F0 + 2*math.pi*d[0]) if mode == 1 else target
    off = wrap(base0 - y0)
    y = target + (y0 + off - base0) - off*(1-u)
    return x, z, y, speed, l, mode
for k, s in enumerate(segs):
    info.append((pos, lap, yaw))
    x, z, yaw, _, lap, _ = sample(k, s[1])
    pos = (x, z)

NF = round(D*FPS)
frames = []
for f in range(NF+1):
    t = min(f/FPS, D)
    k = next((i for i, s in enumerate(segs) if t < s[1]), len(segs)-1)
    x, z, y, sp, l, m = sample(k, t)
    frames.append([round(x,4), round(z,4), round(y,4), round(sp,3), round(l,4), m])


# ---------------- events
EV = TOPIC.get('events', {})
def time_at(seg, lap):
    t0, t1, _, (l0, l1) = seg
    if lap >= l1 - 1e-9: return t1
    lo, hi, goal = 0.0, t1-t0, (lap-l0)/(l1-l0)
    for _ in range(50):
        mid = (lo+hi)/2
        lo, hi = (mid, hi) if trap(mid, t1-t0)[0] < goal else (lo, mid)
    return t0 + lo
laps = [dict(t=R3(time_at(s, i)), lap=i) for s in segs if s[2] == 1
        for i in range(math.floor(s[3][0]+1e-9)+1, math.floor(s[3][1]+1e-9)+1)]
bursts, coins = [], []
if 'coins' in EV:
    c0, c1, cmax = T(EV['coins']['from']), T(EV['coins']['to']), EV['coins'].get('max', 12)
    for e in laps:
        if c0 <= e['t'] <= R3(c1):
            k = len(bursts)+1; cnt = min(k, cmax)
            coins += [dict(t=R3(e['t']+0.07*j), burst=k-1, j=j, land=R3(e['t']+0.07*j+0.45)) for j in range(cnt)]
            bursts.append(dict(t=e['t'], n=cnt, k=k))
tickets = []
if 'tickets' in EV:
    ta, tb, nt = T(EV['tickets']['from']), T(EV['tickets']['to']), EV['tickets']['count']
    tickets = [dict(t=R3(ta+(tb-ta)*i/(nt-1)), remaining=nt-1-i) for i in range(nt)]
notes = []
if 'notesType' in EV:
    na, nb, nn = T(EV['notesType']['from']), T(EV['notesType']['to']), EV['notesType']['lines']
    notes = [dict(t=R3(na+(nb-na)*i/nn), line=i) for i in range(nn)]
def when(key, default=FAR): return R3(T(EV[key])) if key in EV else default
def span(key): return [R3(T(EV[key][0])), R3(T(EV[key][1]))] if key in EV else [FAR, R3(FAR + 1)]
gate = dict(show=when('gate', FAR), red=FAR, green=FAR) if 'gate' not in EV else \
       dict(show=R3(T(EV['gate']['show'])), red=R3(T(EV['gate']['red'])), green=R3(T(EV['gate']['green'])))
events = dict(laps=laps, coins=coins, bursts=bursts, tickets=tickets, gate=gate,
    stoveDim=span('stoveDim'), chalkScuff=span('chalkScuff'), notesType=notes,
    monitorDone=when('monitorDone'), bell=when('bell'), riser=when('riser', R3(D)), pipMoving=[])
if 'cardFeeds' in EV: events['cardFeeds'] = EV['cardFeeds']
if 'coinMute' in EV: events['coinMute'] = EV['coinMute']
if 'typingUntil' in EV: events['typingUntil'] = R3(T(EV['typingUntil']))
for t0, t1, m, _ in segs:
    if m:
        iv = events['pipMoving']
        if iv and abs(iv[-1][1]-R3(t0)) < 2e-3: iv[-1][1] = R3(t1)
        else: iv.append([R3(t0), R3(t1)])

# ---------------- music anchors (see music.py)
MU = TOPIC['music']
music = dict(lift=R3(T(MU['lift'])), impact=R3(T(MU['impact'])))
if 'lpFrom' in MU: music.update(lpFrom=R3(T(MU['lpFrom'])), lpTo=R3(T(MU['lpTo'])))
_bar = (music['impact'] - music['lift'])/8
assert 14 <= music['impact'] - music['lift'] <= 32, f"music: impact-lift must be 14-32 s (got {music['impact']-music['lift']:.1f}); tempo = 4 beats per (gap/8)"
assert music['impact'] + 2*_bar <= D - 1.0, f"music: final chord at {music['impact']+2*_bar:.1f}s leaves < 1 s before the end ({D:.1f}s); move 'impact' earlier"

edl = dict(profile=TOPIC.get('profile', 'generic'), duration=D, shots=shots, overlays=overlays, acting=acting,
           pipTrack=dict(fps=FPS, frames=frames), events=events, music=music, set=TOPIC.get('set', {}))
(DATA/'edl.json').write_text(json.dumps(edl, separators=(',',':'), ensure_ascii=False))
(ROOT/'video/assets/data').mkdir(parents=True, exist_ok=True)
(ROOT/'video/assets/data/film-data.js').write_text('window.FILM=' + json.dumps(
    dict(script=script, timing=timing, edl=edl), separators=(',',':'), ensure_ascii=False) + ';\n')

# ---------------- stamp the real duration and title into the HyperFrames entry page
import re
idx = ROOT/'video/index.html'
html = idx.read_text(encoding='utf-8')
html = re.sub(r'data-duration="[\d.]+"', f'data-duration="{round(D, 3)}"', html)
html = re.sub(r'<title>.*?</title>', '<title>' + ' '.join(TOPIC['title']) + '</title>', html)
idx.write_text(html, encoding='utf-8')

# ---------------- vo.wav (pip gets the robot fx here, after lip sync)
def robot(x):
    t = np.arange(len(x))/SR
    y = 0.85*x + 0.15*x*np.sin(2*np.pi*90*t)
    d = int(0.006*SR); out = y.copy(); out[d:] += 0.3*y[:-d]
    return out * np.sqrt(np.mean(x**2)/np.mean(out**2))
N = NF*SR//FPS
vo = np.zeros(N, dtype=np.float64)
for l in timing['lines']:
    x, sr = sf.read(AUDIO/'lines'/f"{l['id']}.wav"); assert sr == SR and x.ndim == 1
    if l['speaker'] == 'pip': x = robot(x)
    i = round(l['start']*SR); vo[i:i+len(x)] += x
peak = np.abs(vo).max()
if peak > 0.89: vo *= 0.89/peak
sf.write(AUDIO/'vo.wav', vo, SR, subtype='PCM_16')

# ---------------- acceptance
words = [w for l in timing['lines'] for w in l['words']]
assert all(w['end'] > w['start'] for w in words) and all(b['start'] >= a['end']-1e-6 for a, b in zip(words, words[1:])), 'word times'
dur = [s['end']-s['start'] for s in shots]
for s, d_ in zip(shots, dur): print(s['id'], s['cam'], s['start'], f'{d_:.2f}')
print('D', D, '| shots min/max/mean', f'{min(dur):.2f} {max(dur):.2f} {sum(dur)/len(dur):.2f}')
assert min(dur) >= 0.8 and max(dur) <= 5.0 and sum(dur)/len(dur) <= 3, 'shot lengths'
assert len(frames) == math.ceil(D*30)+1, 'pipTrack'
if 'coins' in EV: assert len(bursts) >= 4, 'coins: need at least 4 laps in the window'
if 'tickets' in EV: assert len(tickets) == EV['tickets']['count']
info_ = sf.info(AUDIO/'vo.wav'); assert info_.frames == N and info_.samplerate == SR and info_.channels == 1
assert all(o['start'] < o['end'] and all(o['start']-1e-3 <= b['t'] <= o['end'] for b in o['beats']) for o in overlays), 'beats'
F = np.array(frames)
print('frames', len(frames), 'bursts', [(b['t'], b['n']) for b in bursts], 'coins', len(coins), 'tickets', len(tickets), 'vo samples', N)
print('max speed', F[:,3].max(), 'max pos step', np.hypot(np.diff(F[:,0]), np.diff(F[:,1])).max(), 'max yaw step', np.abs(np.diff(F[:,2])).max())
print('moving', events['pipMoving']); print('ALL CHECKS PASS')
