"""T1.2: word timings by pocketsphinx forced alignment (fallback: proportional)."""
import json, re
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from pocketsphinx import Decoder

ROOT = Path(__file__).resolve().parents[1]
DATA, LINES = ROOT/'video/data', ROOT/'video/assets/audio/lines'
EXTRA = {'ooh': 'UW', 'config': 'K AA N F IH G', 'rewrites': 'R IY R AY T S', 'sends': 'S EH N D Z', 're': 'R IY'}

def tokens(word):
    return [p for p in re.sub(r"[^a-z' -]", '', word.lower()).replace('-', ' ').split()]

def forced(path, words):
    x, sr = sf.read(path, dtype='float32')
    pad = 0.1
    y = np.concatenate([np.zeros(int(pad*16000)), resample_poly(x, 16000, sr), np.zeros(int(pad*16000))])
    pcm = (np.clip(y, -1, 1)*32767).astype(np.int16).tobytes()
    d = Decoder(samprate=16000, loglevel='FATAL')
    toks, owner = [], []
    for i, w in enumerate(words):
        for t in tokens(w):
            if d.lookup_word(t) is None:
                if t not in EXTRA: raise KeyError(f"no pronunciation for '{t}': add it under \"pronunciations\" in topic.json, e.g. \"{t}\": \"K AA N F IH G\"")
                d.add_word(t, EXTRA[t], True)
            toks.append(t); owner.append(i)
    d.set_align_text(' '.join(toks))
    d.start_utt(); d.process_raw(pcm, full_utt=True); d.end_utt()
    segs = [s for s in d.seg() if not s.word.startswith(('<', '[', '('))]
    got = [re.sub(r'\(\d+\)$', '', s.word) for s in segs]
    if got != toks: raise RuntimeError(f'alignment mismatch {got} != {toks}')
    spans = [None]*len(words)
    for s, i in zip(segs, owner):
        a, b = s.start_frame/100 - pad, (s.end_frame+1)/100 - pad
        spans[i] = (a, b) if spans[i] is None else (spans[i][0], b)
    return spans

def proportional(dur, words):
    w = np.array([len(re.sub(r'\W', '', t)) + 1.5 for t in words])
    e = np.cumsum(w)/w.sum()*dur
    return list(zip([0, *e[:-1]], e))

def main():
    timing = json.loads((DATA/'timing.json').read_text())
    sj = json.loads((DATA/'script.json').read_text())
    EXTRA.update(sj.get('pronunciations', {}))
    script = {l['id']: l for l in sj['lines']}
    for line in timing['lines']:
        words = line['text'].split()
        dur = line['end'] - line['start']
        try:
            spans, how = forced(LINES/f"{line['id']}.wav", words), 'forced'
        except Exception as ex:
            spans, how = proportional(dur, words), f'PROPORTIONAL ({ex})'
        out, prev = [], 0.0
        for i, (t, (a, b)) in enumerate(zip(words, spans)):
            a = min(max(a, prev), dur - 0.02); b = min(max(b, a + 0.02), dur); prev = b
            out.append(dict(i=i, text=t, start=round(line['start']+a, 3), end=round(line['start']+b, 3),
                            emph=i in script[line['id']]['emph']))
        line['words'] = out
        print(line['id'], how, ' '.join(f"{w['text']}@{w['start']-line['start']:.2f}-{w['end']-line['start']:.2f}" for w in out))
    (DATA/'timing.json').write_text(json.dumps(timing, indent=1))

if __name__ == '__main__': main()
