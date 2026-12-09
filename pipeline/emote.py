"""Per-line emotional prosody: Praat PSOLA pitch/duration editing + word-level emphasis + energy.
emote(x, sr, who, text, emph, spec, spans) -> float32 array (same sr)."""
import numpy as np
import parselmouth
from parselmouth.praat import call

RANGE = {'noor': (110, 520), 'pip': (70, 330)}

# exp   : pitch-range expansion about the line's median (1 = untouched)
# shift : whole-line shift, semitones
# emph  : extra semitones on emphasised words (peak) ; stretch: duration ratio on them
# tilt  : semitone change from start -> end of line (pre-end), end: extra change over last 30% (rise +, fall -)
# jit   : slow wobble depth in semitones (liveliness) ; gain: dB ; ewords: dB boost on emphasised words
SPEC = {
 'L01': dict(exp=1.9, shift=+0.5, emph=4.0, stretch=1.18, tilt=-1.0, end=+3.5, jit=.5, gain=+1.0, ewords=2.5),   # exasperated question
 'L02': dict(exp=1.9, shift=+2.5, emph=3.5, stretch=1.10, tilt=+0.5, end=+1.0, jit=.7, gain=+1.5, ewords=2.0),   # chirpy
 'L03': dict(exp=1.5, shift=-1.5, emph=2.5, stretch=1.30, tilt=-2.5, end=-3.5, jit=.2, gain=-1.5, ewords=1.5),   # deadpan, dry
 'L04': dict(exp=1.7, shift=+0.5, emph=3.0, stretch=1.08, tilt=-0.5, end=-1.0, jit=.5, gain=0.0, ewords=2.0),    # warm teacher
 'L05': dict(exp=1.7, shift=-0.5, emph=3.5, stretch=1.12, tilt=-1.5, end=-2.0, jit=.4, gain=0.0, ewords=2.0),    # ominous build
 'L06': dict(exp=1.6, shift=+0.0, emph=3.5, stretch=1.15, tilt=-0.5, end=-1.5, jit=.4, gain=0.0, ewords=2.0),
 'L07': dict(exp=2.0, shift=+1.5, emph=4.5, stretch=1.12, tilt=+0.5, end=+4.0, jit=.6, gain=+0.5, ewords=2.5),   # innocent confusion
 'L08': dict(exp=1.6, shift=-0.5, emph=3.0, stretch=1.10, tilt=-1.0, end=-1.5, jit=.4, gain=-0.5, ewords=1.5),
 'L09': dict(exp=2.1, shift=+3.0, emph=4.5, stretch=1.10, tilt=+1.0, end=-1.5, jit=.8, gain=+2.0, ewords=3.0),   # delighted
 'L10': dict(exp=1.6, shift=+0.0, emph=3.5, stretch=1.10, tilt=-0.5, end=-3.0, jit=.3, gain=+0.5, ewords=2.5),   # decisive
 'L11': dict(exp=1.6, shift=+0.0, emph=3.5, stretch=1.10, tilt=-0.5, end=-3.0, jit=.3, gain=+0.5, ewords=2.5),
 'L12': dict(exp=1.6, shift=-1.5, emph=2.5, stretch=1.20, tilt=-1.5, end=-2.0, jit=.4, gain=-1.0, ewords=1.0),   # sheepish
 'L13': dict(exp=1.6, shift=+0.5, emph=3.0, stretch=1.08, tilt=-0.5, end=-1.0, jit=.5, gain=0.0, ewords=2.0),
 'L14': dict(exp=1.6, shift=+0.5, emph=3.5, stretch=1.05, tilt=-0.5, end=-2.0, jit=.4, gain=+0.5, ewords=2.0),   # brisk, focused
 'L15': dict(exp=1.8, shift=+1.0, emph=4.0, stretch=1.18, tilt=+0.5, end=-4.0, jit=.4, gain=+1.5, ewords=3.0),   # triumphant cadence
 'L16': dict(exp=1.8, shift=+0.0, emph=3.0, stretch=1.25, tilt=-0.5, end=-3.0, jit=.5, gain=-0.5, ewords=2.0),   # quiet proud joy
}

def _pts(tier):
    n = call(tier, 'Get number of points')
    t = np.array([call(tier, 'Get time from index', i) for i in range(1, n+1)])
    v = np.array([call(tier, 'Get value at index', i) for i in range(1, n+1)])
    return t, v

def emote(x, sr, who, spec, spans, dur_scale_ok=True):
    x = word_gain(x.astype(np.float32), sr, spans, spec['ewords'])
    snd = parselmouth.Sound(x.astype(np.float64), sampling_frequency=sr)
    T = snd.get_total_duration()
    lo, hi = RANGE[who]
    m = call(snd, 'To Manipulation', 0.01, lo, hi)
    tier = call(m, 'Extract pitch tier')
    t, f = _pts(tier)
    ok = f > 0
    t, f = t[ok], f[ok]
    med = np.median(f)
    lf = np.log2(f/med)*12                                   # semitones about median
    lf = lf*spec['exp']
    u = t/T
    lf += spec['shift'] + spec['tilt']*(u - 0.5)
    lf += spec['end']*np.clip((u - 0.7)/0.3, 0, 1)**1.5
    lf += spec['jit']*np.sin(2*np.pi*(t*2.3 + 0.37))
    emph_mask = np.zeros_like(t)
    for (a, b, e) in spans:
        if not e: continue
        c = a + 0.35*(b - a)
        w = max(0.07, 0.6*(b - a))
        emph_mask += np.exp(-0.5*((t - c)/w)**2)
    lf += spec['emph']*np.clip(emph_mask, 0, 1)
    nf = np.clip(med*2**(lf/12), lo*0.9, hi*0.95)
    newp = call('Create PitchTier', 'p', 0, T)
    for ti, fi in zip(t, nf): call(newp, 'Add point', float(ti), float(fi))
    call([m, newp], 'Replace pitch tier')
    if spec['stretch'] != 1.0:
        dt = call('Create DurationTier', 'd', 0, T)
        call(dt, 'Add point', 0.0, 1.0)
        for (a, b, e) in spans:
            if not e: continue
            ramp = 0.04
            for tt, r in ((a - ramp, 1.0), (a, spec['stretch']), (b - 0.01, spec['stretch']), (b + ramp, 1.0)):
                call(dt, 'Add point', float(max(0.001, min(T - 0.001, tt))), r)
        call(dt, 'Add point', float(T), 1.0)
        call([m, dt], 'Replace duration tier')
    out = call(m, 'Get resynthesis (overlap-add)')
    y = out.values[0].astype(np.float32)
    return y, spec['stretch']

def word_gain(y, sr, spans_out, db):
    """Boost emphasised words (spans in output time) with smooth envelope."""
    env = np.ones(len(y), dtype=np.float32)
    for (a, b, e) in spans_out:
        if not e: continue
        i, j = int(max(0, a)*sr), int(min(len(y)/sr, b)*sr)
        env[i:j] = 10**(db/20)
    k = int(0.03*sr); env = np.convolve(env, np.ones(k)/k, mode='same')
    return y*env
