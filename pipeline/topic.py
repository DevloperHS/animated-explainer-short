"""Loads a topic file and resolves time anchors.

Usage in every pipeline script:  python pipeline/<step>.py [topics/<name>/topic.json]
Default topic: topics/agent-loops/topic.json. Outputs always go to video/data and video/assets/audio.

Anchors (used by shots, overlays, acting, path and events):
  12.5        seconds
  "L03"       start of line L03
  "L03.4"     start of word 4 (0-based) of L03
  "L03.end"   end of line L03
  "END"       end of the film
  any of the above + "+0.8" / "-0.2" for an offset, e.g. "L03.end+0.8"
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT/'topics/agent-loops/topic.json'


def topic_path(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    p = Path(argv[0]) if argv else DEFAULT
    return p if p.is_absolute() else Path.cwd()/p


def load(argv=None):
    return json.loads(topic_path(argv).read_text(encoding='utf-8'))


class Anchors:
    def __init__(self, timing):
        self.D = timing['duration']
        self.lines = {l['id']: l for l in timing['lines']}

    def __call__(self, a):
        if isinstance(a, (int, float)): return float(a)
        off = 0.0
        for sign in ('+', '-'):
            if sign in a[1:]:
                a, _, o = a.rpartition(sign)
                off = float(o) * (1 if sign == '+' else -1)
                break
        if a == 'END': return self.D + off
        i, _, w = a.partition('.')
        l = self.lines[i]
        if not w: return l['start'] + off
        return (l['end'] if w == 'end' else l['words'][int(w)]['start']) + off
