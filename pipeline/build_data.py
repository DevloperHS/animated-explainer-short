"""T1.4: edl.json, film-data.js and vo.wav from script.json + timing.json; then acceptance checks."""
import json, math
from pathlib import Path
import numpy as np, soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
DATA, AUDIO = ROOT/'video/data', ROOT/'video/assets/audio'
SR, FPS = 48000, 30
timing = json.loads((DATA/'timing.json').read_text())
script = json.loads((DATA/'script.json').read_text())
D = timing['duration']
LN = {l['id']: l for l in timing['lines']}

def T(a):
    """Anchor: number, 'Lnn', 'Lnn.w' (word start), 'Lnn.end', 'END'."""
    if isinstance(a, (int, float)): return float(a)
    if a == 'END': return D
    i, _, w = a.partition('.')
    if not w: return LN[i]['start']
    return LN[i]['end'] if w == 'end' else LN[i]['words'][int(w)]['start']
R3 = lambda v: round(v, 3)

# ---------------- shots
SHOTS = [('S01','NOOR_CU',0,'push',.06),('S02','WIDE','L01.6','drift',.05),('S03','PIP_CU','L02','track',0),
 ('S04','OTS_PIP','L03','static',0),('S05','TOPDOWN','L04','roll',12),('S06','DOLLY','L04.9','track',0),
 ('S07','STOVE','L05','push',.08),('S08','PIP_CU','L05.7','push',.05),('S09','NOOR_ECU','L05.11','push',.08),
 ('S10','WIDE','L06','push',.10),('S11','PIP_CU','L07','push',.05),('S12','TOPDOWN','L08','drift',.05),
 ('S13','DOLLY','L08.9','track',0),('S14','PIP_CU','L09','push',.10),('S15','NOOR_CU','L10','push',.07),
 ('S16','GATE','L10.5','push',.05),('S17','TICKET','L11','push',.04),('S18','WIDE','L11.8','drift',.05),
 ('S19','OTS_NOOR','L12','drift',.04),('S20','NOOR_CU','L13','push',.06),('S21','NOTES','L13.4','push',.08),
 ('S22','PIP_CU','L14','push',.04),('S23','TOPDOWN','L14.6','static',0),('S24','WIDE','L15','crane',1),
 ('S25','TWO_SHOT','L16','push',.05)]
WHOOSH = {'S05','S10','S15','S20','S24'}
shots = [dict(id=i, cam=c, start=R3(T(a)), end=R3(T(SHOTS[n+1][2])) if n+1 < len(SHOTS) else D,
              move=dict(type=m, amount=v), whoosh=i in WHOOSH) for n,(i,c,a,m,v) in enumerate(SHOTS)]

# ---------------- overlays
def B(a, do, target=None):
    b = dict(t=R3(T(a)), do=do)
    if target is not None: b['target'] = target
    return b
def O(i, typ, a, b, props, beats=()):
    return dict(id=i, type=typ, start=R3(T(a)), end=R3(T(b)), props=props, beats=list(beats))
REASONS = ['No definition of done', 'Old attempts get buried']
NOTES = ['GOAL: fix failing login test', 'TRIED: config check → failed x2', 'RESULT: config is fine', 'NEXT: read the error log']
def fix(num, title, code='', extra='none', notes=()):
    return dict(num=num, title=title, code=code, extra=extra, notes=list(notes))
overlays = [
 O('O01','title',0,'L02',dict(lines=script['title'])),
 O('O02','chip','L01.8','L02',dict(text='40 min', icon='clock')),
 O('O03','counter','L02','L04',{'label':'config checks','from':7,'to':9}, [B('L02.6','set',8), B('L03.2','set',9)]),
 O('O04','loopDiagram','L04','L05',dict(nodes=['think','call a tool','read the result','repeat']),
   [B(f'L04.{w}','highlight',n) for n,w in enumerate((5,6,9,12))]),
 O('O05','barChart','L05','L05.end',dict(title='tokens per step', label='each step re-sends everything before it'), [B('L05.10','showLabel')]),
 O('O06','reasonCard','L06','L07',dict(items=REASONS), [B('L06.7','reveal',0)]),
 O('O06b','reasonCard','L08','L09',dict(items=REASONS), [B('L08','reveal',0), B('L08.8','reveal',1)]),
 O('O07','chip','L09.3','L10',dict(text='attempt #10 (same one)', icon='repeat')),
 O('O08','fixCard','L10','L10.5',fix(1,'STOP CONDITION')),
 O('O08b','fixCard','L10.5','L11',fix(1,'STOP CONDITION','if tests_pass():\n    return answer')),
 O('O09','fixCard','L11','L12',fix(2,'STEP BUDGET','max_steps = 25','tickets')),
 O('O10','reportCard','L12.3','L13',dict(rows=['Done: read files, ran tests','Stuck: 1 failing test (login)'])),
 O('O11','fixCard','L13','L15',fix(3,'PROGRESS NOTES','','notes',NOTES), [B('L14.4','strike',1), B('L14.6','highlight',3)]),
 O('O12','recapCard','L15','L16',dict(rows=['Stop condition','Step budget','Progress notes'], stamp='No more laps'),
   [B('L15.0','tick',0), B('L15.2','tick',1), B('L15.4','tick',2), B('L15.6','stamp')]),
]

# ---------------- acting (omitted fields persist)
def A(who, a, **kw): return dict(who=who, t=R3(T(a)), **kw)
n = lambda a, **kw: A('noor', a, **kw)
p = lambda a, **kw: A('pip', a, **kw)
acting = [
 n(0, expr='exasperated', gesture='typing', look='monitor', seated=1, holding='none'),
 p(0, expr='focused', gesture='idle', look='other', holding='none'),
 n('L01.4', gesture='pointScreen'), n('L01.8', look='camera'),
 p('L02', expr='eager', gesture='palmUp'),
 n('L03', expr='deadpan', gesture='palmUp', look='other'), p('L03', gesture='idle'),
 p('L03.end', expr='dizzy'), p(T('L03.end')+0.8, expr='sheepish'),
 n('L04', expr='explaining', gesture='idle', look='camera'), p('L04.5', expr='happy'), n('L04.4', gesture='twirl'),
 n('L05', gesture='idle'), n('L05.11', expr='wince'),
 n('L06', expr='explaining', gesture='countTwo', look='other', seated=0), p('L06', expr='focused', gesture='idle'),
 n('L06.7', gesture='palmUp'),
 p('L07', expr='shocked'), p('L07.7', expr='proud', gesture='armsUp'),
 n('L08', expr='worried', gesture='idle'), p('L08', expr='focused', gesture='idle'), n('L08.8', gesture='facepalm'),
 p('L09', expr='idea', gesture='pointUp', look='camera'),
 n('L10', expr='determined', gesture='countOne', look='camera'), p('L10', gesture='idle', look='other'), p('L10.7', expr='happy'),
 n('L11', gesture='countTwo', look='other'), p('L11', expr='focused'),
 p('L12', expr='sheepish', holding='report'), p('L12.3', gesture='handOver'),
 n('L12.3', expr='delighted', gesture='takeCard'),
 p('L12.4', expr='proud', holding='none'), n('L12.4', holding='report'),
 n('L13', expr='explaining', gesture='countThree', holding='clipboard'), p('L13', gesture='idle', expr='focused'),
 n('L13.6', gesture='handOver'), n('L13.7', holding='none'), p('L13.7', holding='clipboard'),
 n('L14', gesture='idle'), p('L14', expr='focused', gesture='read'), p('L14.4', gesture='nod'), p('L14.6', expr='happy', gesture='idle'),
 n('L15', expr='delighted', look='camera'), n('L15.6', gesture='fistPump'),
 p('L16', expr='relieved', gesture='ringBell', holding='none'), n('L16', expr='delighted', gesture='idle', look='other'),
 p('L16.5', gesture='highFive'), n('L16.5', gesture='highFive'),
]
acting.sort(key=lambda e: e['t'])   # stable

# ---------------- pip path
RAD, F0 = 0.95, -0.70
DESK, SHELF = (-1.35, -0.95), (2.2, 0.85)
NOOR_XZ, CAM_XZ = (-1.7, -2.1), (0.9, 4.3)
def loop_point(lap):
    th = F0 + 2*math.pi*lap
    return (RAD*math.cos(th), RAD*math.sin(th))
segs = []   # (t0, t1, mode, data)
def hold(a, b, face): segs.append((T(a), T(b), 0, face))
def loop(a, b, l0, l1): segs.append((T(a), T(b), 1, (l0, l1)))
def move(a, b, p0, p1): segs.append((T(a), T(b), 2, (p0, p1)))
GATE = loop_point(16.0)
loop(0,'L03',6.0,8.2);          hold('L03','L04',NOOR_XZ)
loop('L04','L06',8.2,12.1);     hold('L06','L08',NOOR_XZ)
loop('L08','L09',12.1,15.0);    hold('L09','L10.5',CAM_XZ)
loop('L10.5','L10.7',15.0,16.0); move('L10.7','L10.end',GATE,DESK)
hold('L10.end','L11',NOOR_XZ);  move('L11','L11.3',DESK,loop_point(16))
loop('L11.3','L11.8',16.0,19.0); move('L11.8','L12',loop_point(19),DESK)
hold('L12','L14.6',NOOR_XZ);    move('L14.6','L15',DESK,SHELF)
hold('L15','L15.2',(2.4,0.9));  move('L15.2','L16',SHELF,DESK)
hold('L16','END',NOOR_XZ)
for a, b in zip(segs, segs[1:]): assert abs(a[1]-b[0]) < 1e-9 and a[1] > a[0]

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
info, pos, lap, yaw = [], loop_point(6.0), 6.0, -(F0 + 2*math.pi*6.0) % (2*math.pi)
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
for e in laps:
    if T('L04') <= e['t'] <= R3(T('L09.end')):
        k = len(bursts)+1; cnt = min(k, 12)
        coins += [dict(t=R3(e['t']+0.07*j), burst=k-1, j=j, land=R3(e['t']+0.07*j+0.45)) for j in range(cnt)]
        bursts.append(dict(t=e['t'], n=cnt, k=k))
ta, tb = T('L11.5'), T('L11.8')
na, nb = T('L13.4'), T('L13.end')
events = dict(laps=laps, coins=coins, bursts=bursts,
    tickets=[dict(t=R3(ta+(tb-ta)*i/24), remaining=24-i) for i in range(25)],
    gate=dict(show=R3(T('L10.5')), red=R3(T('L10.5')), green=R3(T('L10.7'))),
    stoveDim=[R3(T('L10.7')), R3(T('L10.end'))], chalkScuff=[R3(T('L08')), R3(T('L08.9'))],
    notesType=[dict(t=R3(na+(nb-na)*i/4), line=i) for i in range(4)],
    monitorDone=R3(T('L15.6')), bell=R3(T('L16.0')), riser=R3(T('L15.0')),
    pipMoving=[])
for t0, t1, m, _ in segs:
    if m:
        iv = events['pipMoving']
        if iv and abs(iv[-1][1]-R3(t0)) < 2e-3: iv[-1][1] = R3(t1)
        else: iv.append([R3(t0), R3(t1)])

edl = dict(duration=D, shots=shots, overlays=overlays, acting=acting,
           pipTrack=dict(fps=FPS, frames=frames), events=events)
(DATA/'edl.json').write_text(json.dumps(edl, separators=(',',':'), ensure_ascii=False))
(ROOT/'video/assets/data').mkdir(parents=True, exist_ok=True)
(ROOT/'video/assets/data/film-data.js').write_text('window.FILM=' + json.dumps(
    dict(script=script, timing=timing, edl=edl), separators=(',',':'), ensure_ascii=False) + ';\n')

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
assert len(bursts) >= 4 and len(events['tickets']) == 25
info_ = sf.info(AUDIO/'vo.wav'); assert info_.frames == N and info_.samplerate == SR and info_.channels == 1
assert all(o['start'] < o['end'] and all(o['start']-1e-3 <= b['t'] <= o['end'] for b in o['beats']) for o in overlays), 'beats'
F = np.array(frames)
print('frames', len(frames), 'bursts', [(b['t'], b['n']) for b in bursts], 'coins', len(coins), 'tickets 25 vo samples', N)
print('max speed', F[:,3].max(), 'max pos step', np.hypot(np.diff(F[:,0]), np.diff(F[:,1])).max(), 'max yaw step', np.abs(np.diff(F[:,2])).max())
print('moving', events['pipMoving']); print('ALL CHECKS PASS')
