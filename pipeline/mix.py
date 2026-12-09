"""vo.wav + music + sfx -> video/assets/audio/mix.wav (48k stereo, -15 LUFS, <= -1 dBTP)."""
import json, re, subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d
import music, sfx

SR = music.SR
ROOT = Path(__file__).resolve().parents[1]
AUD = ROOT/'video/assets/audio'
STEMS = ROOT/'sandbox/T6'
TARGET, CEIL_DB = -15.0, -1.6

def write(p, x): wavfile.write(p, SR, (np.clip(x, -1, 1)*32767).astype(np.int16))

def ebur(p):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(p), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                         capture_output=True, text=True, check=True).stderr
    s = err[err.rindex('Summary:'):]
    return float(re.search(r'I:\s+(-?[\d.]+)', s)[1]), float(re.search(r'Peak:\s+(-?[\d.]+)', s)[1])

def duck_curve(timing, N, depth_db=-9.0):
    """1 outside speech, depth under it; ramps down just before a line, releases after."""
    t = np.arange(N)/SR; amt = np.zeros(N)
    for l in timing['lines']:
        a, b = l['start'], l['end']
        amt = np.maximum(amt, np.clip(np.minimum((t - a + 0.12)/0.12, (b + 0.35 - t)/0.35), 0, 1))
    return 10 ** (depth_db*amt/20)

def compress(x, thr_db=-16, ratio=1.7):
    rms = np.sqrt(uniform_filter1d(x**2, int(0.012*SR)) + 1e-12)
    over = np.maximum(0, 20*np.log10(rms) - thr_db)
    return x * 10 ** (uniform_filter1d(-over*(1 - 1/ratio), int(0.03*SR))/20)

def limit(x, ceil_db=CEIL_DB):
    """Look-ahead limiter driven by 4x oversampled (true) peak."""
    up = np.abs(resample_poly(x, 4, 1, axis=0)).max(axis=1)
    peak = up[:len(x)*4].reshape(-1, 4).max(axis=1)
    g = np.minimum(1, 10**(ceil_db/20) / np.maximum(peak, 1e-9))
    w = int(0.004*SR)
    g = uniform_filter1d(minimum_filter1d(g, 2*w + 1), w)
    return x * g[:, None]

def main():
    timing = json.loads((ROOT/'video/data/timing.json').read_text())
    edl = json.loads((ROOT/'video/data/edl.json').read_text())
    N = int(round(timing['duration']*SR))
    STEMS.mkdir(parents=True, exist_ok=True)
    sr, vo = wavfile.read(AUD/'vo.wav')
    assert sr == SR
    vo = vo.astype(np.float64)/32768
    if vo.ndim > 1: vo = vo.mean(axis=1)
    vo = compress(np.pad(vo, (0, max(0, N - len(vo))))[:N])
    vo2 = np.repeat(vo[:, None], 2, axis=1)

    write(STEMS/'vo_stem.wav', vo2)
    vo_i = ebur(STEMS/'vo_stem.wav')[0]
    duck = duck_curve(timing, N)
    mu = music.render(timing, edl).astype(np.float64)
    write(STEMS/'m.wav', mu * 0.5)
    mu_i = ebur(STEMS/'m.wav')[0] + 6.02
    mu *= 10 ** ((vo_i - 10 - mu_i)/20)          # un-ducked bed 10 LU under voice
    mu *= duck[:, None]                          # a further 9 dB down while speaking
    end = timing['lines'][-1]['end']             # let the final chord bloom after the last word
    mu *= 10 ** (np.interp(np.arange(N)/SR, [end, end + 0.35], [0, 5])/20)[:, None]
    fx = sfx.render(timing, edl).astype(np.float64) * 0.55
    fx *= duck_curve(timing, N, -4.0)[:, None]

    raw = vo2 + mu + fx
    g = 10 ** ((TARGET - ebur_arr(raw))/20)
    for _ in range(5):
        out = limit(raw*g)
        write(AUD/'mix.wav', out)
        i, tp = ebur(AUD/'mix.wav')
        if abs(i - TARGET) < 0.15: break
        g *= 10 ** ((TARGET - i)/20)
    for name, x in (('voice', vo2), ('music', mu), ('sfx', fx)):
        write(STEMS/f'{name}_stem.wav', x*g)
        print(name, 'stem LUFS/dBTP', ebur(STEMS/f'{name}_stem.wav') if np.abs(x*g).max() < 1 else '(pre-limiter, clips)')
    speech = duck < 10**(-8.9/20)
    rms = lambda x: 10*np.log10(np.mean(x[speech]**2) + 1e-12)
    print(f'voice - music during speech: {rms(vo2) - rms(mu):.1f} dB; voice - sfx: {rms(vo2) - rms(fx):.1f} dB')
    (STEMS/'raw.wav').unlink(); (STEMS/'m.wav').unlink()
    print(f'mix.wav: {len(out)/SR:.3f} s, {i} LUFS, {tp} dBTP')

def ebur_arr(x):
    p = STEMS/'raw.wav'
    s = 0.25
    write(p, x*s)
    return ebur(p)[0] - 20*np.log10(s)

if __name__ == '__main__':
    main()
