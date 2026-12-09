"""T1.3: Rhubarb visemes (A-H, X) per line, on the clean voice, in absolute seconds."""
import json, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA, LINES = ROOT/'video/data', ROOT/'video/assets/audio/lines'
RHUBARB = next((p for p in (ROOT/'tools/rhubarb/rhubarb.exe', ROOT/'tools/rhubarb/rhubarb') if p.exists()), ROOT/'tools/rhubarb/rhubarb')

def main():
    timing = json.loads((DATA/'timing.json').read_text())
    with tempfile.TemporaryDirectory() as tmp:
        for line in timing['lines']:
            txt = Path(tmp)/'d.txt'; txt.write_text(line['text'])
            r = subprocess.run([str(RHUBARB), '-f', 'json', '--extendedShapes', 'GHX',
                '--threads', '2', '-d', str(txt), str(LINES/f"{line['id']}.wav")], check=True, capture_output=True, text=True)
            cues = json.loads(r.stdout)['mouthCues']
            vis = [dict(t=round(line['start']+c['start'], 3), shape=c['value']) for c in cues if line['start']+c['start'] < line['end']]
            vis.append(dict(t=line['end'], shape='X'))
            line['visemes'] = vis
            print(line['id'], ''.join(v['shape'] for v in vis), flush=True)
    (DATA/'timing.json').write_text(json.dumps(timing, indent=1))

if __name__ == '__main__': main()
