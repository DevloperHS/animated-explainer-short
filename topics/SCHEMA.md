# topic.json reference

One file describes a whole film. Copy `examples/dns/topic.json` (generic profile, the template for new topics) and edit it.
Run any pipeline step with `python pipeline/<step>.py topics/<slug>/topic.json` (`build_data.py` and `tts.py` read it; `align`, `lipsync` and `mix` read what those wrote).

## Anchors

Every time field (`at`, `from`, `to`, `lift`, ...) takes an anchor:

| Anchor | Meaning |
|:---|:---|
| `12.5` | seconds |
| `"L03"` | start of line L03 |
| `"L03.4"` | start of word 4 (0-based) of L03 |
| `"L03.end"` | end of line L03 |
| `"END"` | end of the film |
| `"L03.end+0.8"` | any anchor plus or minus seconds |

## Top level

| Key | Required | Meaning |
|:---|:---|:---|
| `profile` | yes | `"generic"` for any new topic. `"agent-loops"` is the sample film's hand-fitted picture work (don't reuse it). |
| `title` | yes | two strings, shown as the title plate |
| `duration` | no | `[min, max]` seconds, default `[57.5, 61]`. TTS speed (0.87-1.15) is tuned to land inside it. |
| `pronunciations` | no | `{"word": "ARPABET"}` for words missing from the pocketsphinx dictionary, e.g. `"dns": "D IY EH N EH S"`. The pipeline names any word that needs one. |
| `voices` | no | `{"noor": ["af_heart", 1.05], "pip": ["am_puck", 1.10]}` (default) |
| `set` | no | `chalk` (rug text, `""` hides it), `monitorActions` (exactly 4 short strings shown on the monitor) |

## lines

```json
{"id": "L01", "who": "noor", "text": "How does typing a name reach the right server?",
 "emph": [2, 4, 8], "mood": "question", "rate": 1.0, "pauseBefore": 0.25}
```

- `id`: `L01`, `L02`, ... in order. `who`: `noor` (developer) or `pip` (robot).
- `emph`: 0-based word indices (split on spaces) that get pitch, stretch and loudness lift, and a body accent.
- `mood`: a preset name, `{"preset": "warm", "emph": 4}` to override, or a full dict. Presets: `neutral question chirpy deadpan warm ominous confused delighted decisive sheepish brisk triumphant quiet_joy`.
- `rate`: per-line speed factor. `pauseBefore`: extra seconds of gap.
- Write ~140-170 words so the film lands at 50-60 s. Gaps are 0.18 s same speaker, 0.28 s speaker change.

## shots

`{"id": "S01", "cam": "NOOR_CU", "at": 0, "move": "push", "amount": 0.06, "whoosh": true}`.
A shot runs until the next one starts. Aim for ~24 shots, each 1-4.5 s, mean under 3 s (build_data asserts 0.8-5 s and mean <= 3 s).

- `cam` (generic profile): `NOOR_CU NOOR_ECU PIP_CU OTS_PIP OTS_NOOR TWO_SHOT WIDE TOPDOWN DOLLY`. `STOVE GATE TICKET NOTES` belong to the sample film's props; don't use them.
- `move`: `push` (amount = fraction toward the subject), `drift` (sideways), `track`, `static`.

## overlays (cards)

`{"id": "O01", "type": "chip", "from": "L01.6", "to": "L02", "props": {...}, "beats": [{"at": "L09.4", "do": "highlight", "target": 1}]}`

| type | props | beats |
|:---|:---|:---|
| `title` | `lines` (2 strings) | none |
| `chip` | `text` (<= ~16 chars), `icon` (`""`, or `clock`, `repeat`) | none |
| `counter` | `label`, `from`, `to` | `set` with `target` = number |
| `reasonCard` | `items`, optional `pill`, `lead` | `reveal` with `target` = item index |
| `fixCard` | `num`, `title`, `code`, `extra: "none"`, `notes: []`, `pill` (default `FIX`) | none |
| `loopDiagram` | `nodes` (4), `words` (4 short, upper-case), `pill` | `highlight` with `target` = node index |
| `reportCard` | `rows`, optional `pill` | none |
| `recapCard` | `rows`, `stamp` | `tick` (target = row), `stamp` |

Keep every text short: cards must read at phone size and stay in the upper third (y 195-470). `barChart` and `fixCard.extra` of `tickets` or `notes` are tied to the sample film; skip them.

## acting

`{"who": "noor", "at": "L04", "expr": "explaining", "gesture": "twirl", "look": "camera", "seated": 1}`. Omitted fields persist.

- noor `expr`: `explaining deadpan exasperated determined delighted worried wince neutral`; pip `expr`: `happy eager focused shocked proud idea sheepish dizzy relieved`.
- `gesture`: `idle typing pointScreen palmUp twirl countOne countTwo countThree facepalm fistPump wave nod shrug armsUp pointUp highFive`.
- `look`: `camera`, `other` (the other character), `monitor`. `seated`: 1 or 0 (Noor stands up over 0.6 s).
- In the generic profile avoid `holding` (report/clipboard): the hand-over animation is sample-film only.

## path (Pip's movement) and pathStart

Segments must be contiguous and cover `0` to `"END"`.

```json
{"type": "hold", "from": 0,     "to": "L07", "face": "noor"}
{"type": "move", "from": "L07", "to": "L08", "a": "desk", "b": "loop:0"}
{"type": "loop", "from": "L09", "to": "L10", "laps": [0.0, 1.0]}
```

Positions: `desk`, `shelf`, `noor`, `camera`, `loop:<lap>` (a point on the rug circle), or `[x, z]`. `pathStart` is where Pip starts (`desk` or `loop:<lap>`). A `move` should start where the previous segment ended.

## music

`{"lift": "L09", "impact": "L15", "lpFrom": "L04", "lpTo": "L07.end"}`

- `lift`: where the score changes from minor to major. `impact`: where the riser lands (a recap line).
- `impact - lift` must be 14-32 s (tempo is derived from it), and `impact + 2 bars` must leave 1 s before the end. `build_data.py` asserts both.
- `lpFrom`/`lpTo` (optional): low-pass dip over the "problem" section.

## events (all optional)

`monitorDone` (monitor shows "done"), `typingUntil` (key-click SFX stop), `bell`, `riser`. The sample film also uses `coins`, `tickets`, `gate`, `stoveDim`, `chalkScuff`, `notesType`, `cardFeeds`, `coinMute`; the generic profile ignores them.
