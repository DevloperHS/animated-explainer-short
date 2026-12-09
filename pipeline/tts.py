"""T1.1: synthesize lines (clean, 48k mono), tune global speed, write script.json and line timing."""
import json, math
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from kokoro_onnx import Kokoro
import sys, tempfile
sys.path.insert(0, str(Path(__file__).parent))
import emote as EM, align as AL
import topic as TP
TOPIC = TP.load()
AL.EXTRA.update(TOPIC.get('pronunciations', {}))

ROOT = Path(__file__).resolve().parents[1]
DATA, LINES = ROOT/'video/data', ROOT/'video/assets/audio/lines'
FPS, SR = 30, 48000
VOICES = {w: tuple(v) for w, v in TOPIC.get('voices', {'noor': ['af_heart', 1.05], 'pip': ['am_puck', 1.10]}).items()}
SCRIPT = [(l['id'], l['who'], l['text'], l['emph']) for l in TOPIC['lines']]
RATE = {l['id']: l['rate'] for l in TOPIC['lines'] if 'rate' in l}
PAUSE = {l['id']: l['pauseBefore'] for l in TOPIC['lines'] if 'pauseBefore' in l}
MOOD = {l['id']: EM.mood(l.get('mood')) for l in TOPIC['lines']}
DUR_LO, DUR_HI = TOPIC.get('duration', [57.5, 61.0])      # acceptable film length, seconds
DUR_TARGET = TOPIC.get('durationTarget', (DUR_LO + DUR_HI)/2 - 1.05)   # sample film: 58.2 -> 59.25 centre

def trim(x, sr):
    hop = sr//200
    env = np.array([np.abs(x[i:i+hop]).max() for i in range(0, len(x), hop)])
    on = np.where(env > env.max()*0.012)[0]
    a, b = max(0, on[0]*hop - int(.02*sr)), min(len(x), (on[-1]+1)*hop + int(.05*sr))
    y = x[a:b].copy()
    f = int(.005*sr); y[:f] *= np.linspace(0,1,f); y[-f:] *= np.linspace(1,0,f)
    return y

def place(durs):
    out, end, prev = [], None, None
    for (i, who, _, _), d in zip(SCRIPT, durs):
        start = 0.20 if end is None else end + (0.18 if who == prev else 0.28) + PAUSE.get(i, 0)
        end, prev = start + d, who
        out.append((start, end))
    return out

def main():
    k = Kokoro(str(ROOT/'models/kokoro-v1.0.onnx'), str(ROOT/'models/voices-v1.0.bin'))
    scale = 1.0
    for attempt in range(6):
        audio = []
        for lid, who, text, emph in SCRIPT:
            v, s = VOICES[who]
            x, sr = k.create(text, voice=v, speed=s*scale*RATE.get(lid, 1.0), lang='en-us')
            x = trim(x, sr).astype(np.float32)
            words = text.split()
            with tempfile.TemporaryDirectory() as td:      # (NamedTemporaryFile cannot be reopened by name on Windows)
                wav = Path(td)/'line.wav'
                sf.write(wav, x, sr)
                try: sp = AL.forced(wav, words)
                except Exception as ex:
                    print(f'  {lid}: proportional word timing ({ex})', flush=True); sp = AL.proportional(len(x)/sr, words)
            spans = [(a, b, i in emph) for i, (a, b) in enumerate(sp)]
            x, _ = EM.emote(x, sr, who, MOOD[lid], spans)
            audio.append(resample_poly(trim(x, sr), SR, sr).astype(np.float32))
        times = place([len(a)/SR for a in audio])
        D = math.ceil((times[-1][1] + 1.4)*FPS)/FPS
        print(f'scale {scale:.3f} -> D {D:.3f}', flush=True)
        if DUR_LO <= D <= DUR_HI: break
        speech = sum(b-a for a, b in times)
        new = min(1.15, max(0.87, scale*speech/(speech + DUR_TARGET - D)))  # 0.87: plan floor 0.9 still gives D<57
        if abs(new-scale) < 0.004: break
        scale = new
    assert DUR_LO - 0.5 <= D <= DUR_HI + 1, f'D={D} out of range {DUR_LO}-{DUR_HI}'
    LINES.mkdir(parents=True, exist_ok=True); DATA.mkdir(parents=True, exist_ok=True)
    lines = []
    for (i, who, text, emph), a, (s, e) in zip(SCRIPT, audio, times):
        # level-match voices (speech RMS -20 dBFS, peak <= -2 dBFS)
        rms = np.sqrt(np.mean(a[np.abs(a) > 0.01]**2))
        a = a * min(0.1/rms, 0.79/np.abs(a).max())
        a = a * min(10**(MOOD[i]['gain']/20), 0.93/np.abs(a).max())
        sf.write(LINES/f'{i}.wav', a, SR, subtype='PCM_16')
        lines.append(dict(id=i, speaker=who, text=text, start=round(s,4), end=round(e,4)))
    script = dict(title=TOPIC['title'], pronunciations=TOPIC.get('pronunciations', {}), fps=FPS, speedScale=round(scale,4),
        voices={w: dict(voice=v, speed=round(s*scale,4)) for w,(v,s) in VOICES.items()},
        lines=[dict(id=i, speaker=w, text=t, emph=e) for i,w,t,e in SCRIPT])
    (DATA/'script.json').write_text(json.dumps(script, indent=1))
    (DATA/'timing.json').write_text(json.dumps(dict(fps=FPS, duration=D, lines=lines), indent=1))

if __name__ == '__main__': main()
