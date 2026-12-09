"""T1.1: synthesize lines (clean, 48k mono), tune global speed, write script.json and line timing."""
import json, math
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from kokoro_onnx import Kokoro
import sys, tempfile
sys.path.insert(0, str(Path(__file__).parent))
import emote as EM, align as AL
RATE = {'L02':1.04,'L03':0.92,'L09':1.06,'L12':0.95,'L14':1.05,'L15':0.97,'L16':0.92,'L07':0.98}

ROOT = Path(__file__).resolve().parents[1]
DATA, LINES = ROOT/'video/data', ROOT/'video/assets/audio/lines'
FPS, SR = 30, 48000
VOICES = {'noor': ('af_heart', 1.05), 'pip': ('am_puck', 1.10)}
SCRIPT = [
 ('L01','noor',"Why is my agent still running? It's been forty minutes.",[4,5,8,9]),
 ('L02','pip',"Almost done! Checking the config file again.",[6]),
 ('L03','noor',"That's the ninth time.",[2]),
 ('L04','noor',"Agents work in a loop: think, call a tool, read the result, repeat.",[4,5,8,11,12]),
 ('L05','noor',"And every lap re-sends the whole history, so each step costs more tokens than the last.",[5,6,11,12]),
 ('L06','noor',"Two reasons it circles. One: nobody defined done.",[3,7]),
 ('L07','pip',"Done? I thought the job was to keep going!",[0,7,8]),
 ('L08','noor',"Two: in a long history, old attempts get buried, so it tries them again.",[8,13]),
 ('L09','pip',"Ooh! Fresh idea: check the config file!",[5]),
 ('L10','noor',"Fix one: a stop condition. Tests pass? Return the answer.",[3,4,7]),
 ('L11','noor',"Fix two: a step budget. Twenty-five steps max, then report back.",[3,4,5]),
 ('L12','pip',"Out of steps. Here's what worked, and where I'm stuck.",[9]),
 ('L13','noor',"Fix three: progress notes. A short file it rewrites every step.",[2,3,9]),
 ('L14','pip',"Config check failed twice. Skip it. Next: the error log.",[4,8,9]),
 ('L15','noor',"Stop condition. Step budget. Progress notes. No more laps.",[0,2,4,8]),
 ('L16','pip',"Done. And this time, I know it.",[5]),
]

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
        start = 0.20 if end is None else end + (0.18 if who == prev else 0.28) + (0.25 if i in ('L10','L15') else 0)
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
            with tempfile.NamedTemporaryFile(suffix='.wav') as tf:
                sf.write(tf.name, x, sr)
                try: sp = AL.forced(tf.name, words)
                except Exception: sp = AL.proportional(len(x)/sr, words)
            spans = [(a, b, i in emph) for i, (a, b) in enumerate(sp)]
            x, _ = EM.emote(x, sr, who, EM.SPEC[lid], spans)
            audio.append(resample_poly(trim(x, sr), SR, sr).astype(np.float32))
        times = place([len(a)/SR for a in audio])
        D = math.ceil((times[-1][1] + 1.4)*FPS)/FPS
        print(f'scale {scale:.3f} -> D {D:.3f}', flush=True)
        if 57.5 <= D <= 61.0: break
        speech = sum(b-a for a, b in times)
        new = min(1.15, max(0.87, scale*speech/(speech + 58.2 - D)))  # 0.87: plan floor 0.9 still gives D<57
        if abs(new-scale) < 0.004: break
        scale = new
    assert 57 <= D <= 62, f'D={D} out of range'
    LINES.mkdir(parents=True, exist_ok=True); DATA.mkdir(parents=True, exist_ok=True)
    lines = []
    for (i, who, text, emph), a, (s, e) in zip(SCRIPT, audio, times):
        # level-match voices (speech RMS -20 dBFS, peak <= -2 dBFS)
        rms = np.sqrt(np.mean(a[np.abs(a) > 0.01]**2))
        a = a * min(0.1/rms, 0.79/np.abs(a).max())
        a = a * min(10**(EM.SPEC[i]['gain']/20), 0.93/np.abs(a).max())
        sf.write(LINES/f'{i}.wav', a, SR, subtype='PCM_16')
        lines.append(dict(id=i, speaker=who, text=text, start=round(s,4), end=round(e,4)))
    script = dict(title=['Why Your AI Agent','Runs In Circles'], fps=FPS, speedScale=round(scale,4),
        voices={w: dict(voice=v, speed=round(s*scale,4)) for w,(v,s) in VOICES.items()},
        lines=[dict(id=i, speaker=w, text=t, emph=e) for i,w,t,e in SCRIPT])
    (DATA/'script.json').write_text(json.dumps(script, indent=1))
    (DATA/'timing.json').write_text(json.dumps(dict(fps=FPS, duration=D, lines=lines), indent=1))

if __name__ == '__main__': main()
