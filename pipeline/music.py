"""Code-generated score. render(timing, edl) -> float32 (N,2) @48k, un-ducked."""
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000

def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def filt(x, f, kind, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)

def add(buf, sig, t, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i < 0: sig, i = sig[-i:], 0
    n = min(len(sig), len(buf) - i)
    if n <= 0: return
    a = (pan + 1) * np.pi / 4
    buf[i:i+n, 0] += sig[:n] * gain * np.cos(a) * 1.414
    buf[i:i+n, 1] += sig[:n] * gain * np.sin(a) * 1.414

def marimba(m, d=0.7):
    t = tt(d); f = hz(m)
    y = (np.sin(2*np.pi*f*t) * np.exp(-t*7) + 0.28*np.sin(2*np.pi*f*3.93*t) * np.exp(-t*22)
         + 0.08*np.sin(2*np.pi*f*9.2*t) * np.exp(-t*45))
    return y * np.minimum(1, t/0.003) * np.minimum(1, (d - t)/0.03)

def bass(m, d):
    t = tt(d); f = hz(m)
    y = np.sin(2*np.pi*f*t) + 0.25*np.sin(4*np.pi*f*t)
    return y * np.minimum(1, t/0.01) * np.exp(-t*2.2) * np.minimum(1, (d - t)/0.05)

def pad(notes, d, att=0.25, rel=0.4):
    t = tt(d)
    y = sum(np.sin(2*np.pi*hz(m)*t*dt) for m in notes for dt in (0.997, 1.003))
    return y / (2*len(notes)) * np.minimum(1, t/att) * np.clip((d - t)/rel, 0, 1)

def kick():
    t = tt(0.25)
    return np.sin(2*np.pi*(48*t + 70*(1-np.exp(-t*35))/35)) * np.exp(-t*16) * np.minimum(1, t/0.002)

def noise_hit(rng, d, lo, hi, decay):
    t = tt(d)
    return filt(rng.standard_normal(len(t)), [lo, hi], 'bandpass') * np.exp(-t*decay) * np.minimum(1, t/0.002)

def render(timing, edl):
    rng = np.random.default_rng(1207)
    D = timing['duration']; N = int(round(D * SR))
    L = {l['id']: l for l in timing['lines']}
    mu = edl['music']                  # from topic.json: key-change "lift", riser/impact, optional low-pass dip
    lift, impact = mu['lift'], mu['impact']
    bar = (impact - lift) / 8          # lift and impact both on bar lines (sample film: ~99 bpm)
    beat = bar / 4
    out = np.zeros((N, 2)); drums = np.zeros((N, 2))
    # (root midi for bass, chord tones)
    minor = [(38, [62, 65, 69]), (34, [58, 62, 65]), (31, [58, 62, 67]), (33, [57, 61, 64])]
    major = [(41, [65, 69, 72]), (36, [64, 67, 72]), (38, [62, 65, 69]), (34, [62, 65, 70])]
    pattern = [0, 2, 1, 2, 3, 2, 1, 2]   # eighths; 3 = root + octave
    final_t = impact + 2 * bar
    k0 = -int(np.ceil(lift / bar))
    for k in range(k0, 40):
        t0 = lift + k * bar
        if t0 >= final_t - 0.01: break
        happy = k >= 0
        root, ch = (major if happy else minor)[k % 4]
        tones = ch + [ch[0] + 12]
        building = 6 <= k < 8
        for e, p in enumerate(pattern):
            t = t0 + e * beat / 2
            if t < -0.01: continue
            vel = (1.0 if e % 4 == 0 else 0.7) * (0.93 + 0.14*rng.random())
            add(out, marimba(tones[p]), max(t, 0), 0.30*vel, -0.25 if e % 2 == 0 else 0.25)
            if happy and k >= 8 and e % 2 == 0:
                add(out, marimba(tones[p] + 12, 0.4), t, 0.10, 0.4)
        for b, off, dur in ((0, 0, 1.4), (2, 0, 0.9), (3, 0.5, 0.45)):
            t = t0 + (b + off) * beat
            if t >= 0: add(out, bass(root, dur*beat), t, 0.34)
        if t0 >= 0: add(out, pad(ch, bar + 0.2), t0, 0.10 if happy else 0.07)
        for b in range(4):
            t = t0 + b * beat
            if t < 0: continue
            if b in (0, 2): add(drums, kick(), t, 0.42)
            if b in (1, 3): add(drums, noise_hit(rng, 0.14, 1200, 4500, 38), t, 0.11, 0.1)
            for h in (0, 0.5):
                add(drums, noise_hit(rng, 0.05, 6000, 11000, 90), t + h*beat, 0.045 if h else 0.03, 0.3)
            if building:   # snare roll thickening into impact
                n = 2 if k == 6 else 4
                for j in range(n):
                    add(drums, noise_hit(rng, 0.09, 900, 5000, 50), t + j*beat/n, 0.03 + 0.07*((k-6)*4+b)/8)
    out += drums
    # riser into impact
    rd = 2 * bar; t = tt(rd); u = t / rd
    nz = rng.standard_normal(len(t))
    riser = (filt(nz, [300, 1500], 'bandpass') * (1-u) + filt(nz, [2000, 8000], 'bandpass') * u) * u**2.2 * 0.22
    riser += np.sin(2*np.pi*np.cumsum(180 * 2**(2.2*u))/SR) * u**3 * 0.07
    riser *= np.minimum(1, (rd - t)/0.02)
    add(out, riser, impact - rd)
    # impact
    t = tt(1.8)
    boom = np.sin(2*np.pi*(36*t + 60*(1-np.exp(-t*12))/12)) * np.exp(-t*3.2) * np.minimum(1, t/0.003)
    add(out, boom, impact, 0.55)
    add(out, noise_hit(rng, 1.6, 3000, 12000, 3.5), impact, 0.13)
    # final chord (F major)
    fd = D - final_t
    add(out, pad([53, 60, 65, 69, 72], fd, 0.02, 0.1), final_t, 0.30)
    add(out, bass(29, fd), final_t, 0.40)
    add(out, kick(), final_t, 0.45)
    for j, m in enumerate([65, 69, 72, 77, 81]):
        add(out, marimba(m, min(1.6, fd - j*0.05)), final_t + j*0.045, 0.22, -0.3 + 0.15*j)
    # low-pass closes over the "problem" section, reopens on the lift (skipped when the topic gives no dip)
    if mu.get('lpFrom') is not None:
        ts = [0, mu['lpFrom'], mu['lpTo'], lift - 0.08, lift, D]
        fs = [14000, 14000, 550, 550, 14000, 14000]
    else:
        ts, fs = [0, D], [14000, 14000]
    zi = np.zeros((2, 2, 2))  # sections, state, channels
    for i in range(0, N, 480):
        fc = np.exp(np.interp(i/SR, ts, np.log(fs)))
        sos = butter(4, fc, 'low', fs=SR, output='sos')
        out[i:i+480], zi = sosfilt(sos, out[i:i+480], axis=0, zi=zi)
    out *= np.clip((D - np.arange(N)/SR) / 0.8, 0, 1)[:, None]
    out[:240] *= np.linspace(0, 1, 240)[:, None]
    return out.astype(np.float32)
