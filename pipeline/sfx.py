"""Code-generated sound effects. render(timing, edl) -> float32 (N,2) @48k. Never more than 3 sounds at once."""
import numpy as np
from music import SR, tt, filt, add, noise_hit

def env(t, d, a=0.004, r=0.02): return np.minimum(1, t/a) * np.clip((d - t)/r, 0, 1)

def whoosh(rng):
    d = 0.42; t = tt(d); u = t/d; n = rng.standard_normal(len(t))
    y = filt(n, [250, 1100], 'bandpass')*(1-u) + filt(n, [1200, 5000], 'bandpass')*u
    return y * np.sin(np.pi*u**0.75)**2 * 0.55

def pop():
    d = 0.11; t = tt(d)
    return np.sin(2*np.pi*np.cumsum(380 + 560*np.minimum(1, t/0.05))/SR) * np.exp(-t*32) * env(t, d) * 0.5

def clink(rng):
    d = 0.17; t = tt(d); f = 2500*(0.92 + 0.2*rng.random())
    y = sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*k) for r, a, k in ((1, 1, 28), (1.51, .6, 35), (2.37, .35, 50)))
    return y * env(t, d, 0.001) * 0.17

def whoomp(rng):
    d = 0.5; t = tt(d)
    y = np.sin(2*np.pi*(55*t + 45*(1-np.exp(-t*10))/10)) * 0.8 + filt(rng.standard_normal(len(t)), 600, 'low') * 1.2
    return y * np.minimum(1, t/0.05) * np.exp(-t*8) * env(t, d) * 0.45

def key(rng): return noise_hit(rng, 0.035, 1800, 6500, 130) * 0.22

def tear(rng, d):
    t = tt(d); y = np.zeros(len(t))
    for i in np.arange(0, d - 0.04, 0.0588):
        add_n = noise_hit(rng, 0.04, 1500, 7000, 80); j = int(i*SR); y[j:j+len(add_n)] += add_n
    return y * env(t, d) * 0.28

def bell(f=1560, d=2.2):
    t = tt(d)
    y = sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*k) for r, a, k in ((1, 1, 2.2), (2.01, .5, 3.5), (2.76, .35, 5), (5.4, .15, 12)))
    return y * env(t, d, 0.001, 0.2) * 0.24

def clap(rng): return noise_hit(rng, 0.16, 800, 3800, 35) * 0.5

def whirr(rng, d):
    t = tt(d)
    f = 74 + 4*np.sin(2*np.pi*0.9*t)
    ph = 2*np.pi*np.cumsum(f)/SR
    y = filt(np.sign(np.sin(ph)), 520, 'low') * 0.5 + filt(rng.standard_normal(len(t)), [200, 900], 'bandpass') * 0.8
    y *= 0.75 + 0.25*np.sin(2*np.pi*13*t)   # tread clatter
    return y * env(t, d, 0.15, 0.2) * 0.055

def render(timing, edl):
    rng = np.random.default_rng(4051)
    N = int(round(timing['duration']*SR))
    ev = edl['events']
    items = []   # (priority, t, signal, audible_len, pan)
    def put(pri, t, sig, pan=0.0, hold=None):
        items.append((pri, t, sig, hold or len(sig)/SR, pan))

    put(0, ev['bell'], bell(), -0.2, 0.9)
    for s in edl['shots']:
        if s['whoosh']: put(1, s['start'] - 0.22, whoosh(rng))
    for a in edl['acting']:
        if a.get('gesture') == 'highFive' and a['who'] == 'pip': put(1, a['t'] + 0.3, clap(rng))
    for land in ev.get('cardFeeds', []):  # card stacks hitting the stove (sample film only)
        put(2, land, whoomp(rng), 0.35, 0.35)
    tk = ev['tickets']
    if tk: put(2, tk[0]['t'], tear(rng, tk[-1]['t'] - tk[0]['t'] + 0.08))
    if ev['gate']['green'] < timing['duration']: put(2, ev['gate']['green'], bell(1175, 0.6)*0.55, 0.2, 0.35)
    for o in edl['overlays']:
        if o['start'] > 0.05: put(3, o['start'], pop())
        for b in o.get('beats', []):
            if b['t'] - o['start'] > 0.1: put(4, b['t'], pop()*0.65)
    mute = ev.get('coinMute') or [1e9, 1e9]
    for c in [c for c in ev['coins'] if not mute[0] < c["land"] < mute[1]]:
        put(5, c['land'], clink(rng), 0.2 + 0.4*rng.random(), 0.12)
    # typing at the start, until she points
    stop = ev.get('typingUntil') or 0
    t = 0.05
    while t < stop:
        put(6, t, key(rng), -0.4); t += 0.09 + 0.08*rng.random()
    for n in ev['notesType']:
        for j in range(5): put(6, n['t'] + j*0.075, key(rng)*0.6)

    out = np.zeros((N, 2)); used = np.zeros(N, np.int8)
    for a, b in ev['pipMoving']:      # tread bed takes one of the three voices
        add(out, whirr(rng, b - a), a)
        used[int(a*SR):int(b*SR)] += 1
    dropped = 0
    for pri, t, sig, hold, pan in sorted(items, key=lambda x: (x[0], x[1])):
        i, j = max(0, int(t*SR)), min(N, int((t + hold)*SR))
        if j <= i: continue
        if used[i:j].max() >= 3: dropped += 1; continue
        used[i:j] += 1
        add(out, sig, t, 1.0, pan)
    print(f'sfx: {len(items)} one-shots, {dropped} dropped for the 3-voice cap')
    return out.astype(np.float32)
