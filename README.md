<div align="center">

# animated-explainer-short

**Turn a topic into a 58-second vertical 3D animated explainer. Free tools, no GPU.**

Two original characters, a 3D set, emotional voices, generated music and sound effects,<br>
word-highlight captions and on-screen cards, rendered to an MP4 (720x1280, 30 fps).

<br>

![HyperFrames](https://img.shields.io/badge/HyperFrames-0.10.25-111111?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-88CE02?style=flat-square&logo=greensock&logoColor=black)
![Python](https://img.shields.io/badge/Python_3-3776AB?style=flat-square&logo=python&logoColor=white)
![Kokoro](https://img.shields.io/badge/Kokoro--82M-TTS-555555?style=flat-square)
![ffmpeg](https://img.shields.io/badge/ffmpeg-007808?style=flat-square&logo=ffmpeg&logoColor=white)
![Claude skill](https://img.shields.io/badge/Claude_Code-skill-D97757?style=flat-square)

[**Use it as a skill**](#use-it-as-a-claude-skill) · [**How it works**](#how-it-works) · [**Run it by hand**](#run-the-pipeline-by-hand) · [**Make your own topic**](#make-your-own-topic) · [**Project structure**](#project-structure)

</div>

<br>

The sample film in this repo is *"Why your AI agent runs in circles"*: a developer (Noor) and a cute agent robot (Pip) who keeps re-checking the same config file. Everything in it is original: the script, characters and set.

> [!IMPORTANT]
> **The pipeline is wired to the sample film.** The script, shot list and per-line voice settings live in Python files (see [Make your own topic](#make-your-own-topic)). The easiest way to make a new video is to let Claude do those edits through the skill.

## ✨ What you get

| Piece | How it is made |
|:---|:---|
| 🎙️ **Voices** | Kokoro-82M text-to-speech (`af_heart` and `am_puck`), then Praat pitch and duration edits per line so the acting is not flat. |
| 👄 **Lip sync** | Rhubarb mouth shapes (A-H, X) on the clean voice. |
| ⏱️ **Word timing** | pocketsphinx forced alignment, with a proportional fallback. Drives the captions. |
| 🎬 **Scene** | Three.js low-poly set and characters, ~25 shots with varied cameras, depth of field, glow and grade. |
| 🎵 **Music and SFX** | Generated in numpy (marimba score, whooshes, pops, bell), ducked under the voice, mixed to -15 LUFS. |
| 🅰️ **Captions and cards** | Chunky 2-4 word captions with the active word highlighted, plus one overlay card per beat. |
| 📤 **Render** | HyperFrames turns the HTML scene into a deterministic MP4. |

## 🧩 Use it as a Claude skill

The skill in [`skill/SKILL.md`](skill/SKILL.md) holds the whole workflow and the lessons learned. Install it, then ask Claude for a video.

**macOS / Linux**

```bash
git clone https://github.com/DevloperHS/animated-explainer-short.git
mkdir -p ~/.claude/skills
cp -r animated-explainer-short/skill ~/.claude/skills/animated-explainer-short
```

**Windows (PowerShell)**

```powershell
git clone https://github.com/DevloperHS/animated-explainer-short.git
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse animated-explainer-short\skill "$HOME\.claude\skills\animated-explainer-short"
```

Restart Claude Code, then try:

```text
make an explainer short about how DNS works
```

Or call it directly with `/animated-explainer-short`. Claude writes the script, builds the shot list, generates audio and renders the video, using the pipeline in this repo as the reference implementation.

## ⚙️ How it works

```mermaid
flowchart LR
    A["📝 Script<br/>16 lines, 2 speakers"] --> B["🎙️ tts.py<br/>Kokoro + emotion"]
    B --> C["⏱️ align.py<br/>word timings"]
    C --> D["👄 lipsync.py<br/>Rhubarb visemes"]
    D --> E["📦 build_data.py<br/>shots, cards, film-data.js"]
    E --> F["🎵 mix.py<br/>music + SFX + voice"]
    F --> G["🎬 hyperframes render<br/>MP4"]
```

Audio comes first. Every line is spoken, timed and lip-synced, and all cuts, cards and sound effects are anchored to those timings (for example `L10.5` means word 5 of line 10). Then HyperFrames plays the Three.js scene frame by frame against that data.

## 🚀 Run the pipeline by hand

**Requirements:** Python 3.10+, Node.js 20+, ffmpeg and ffprobe on your `PATH`, and a system Chrome (HyperFrames uses it to render).

> [!NOTE]
> Software WebGL is slow: about 0.8 s per frame, so a 58 s render takes **25-35 minutes**. Run it in the background and don't re-render to check small tweaks. Screenshot a single frame instead.

**1. Clone and install the Python packages**

```bash
git clone https://github.com/DevloperHS/animated-explainer-short.git
cd animated-explainer-short
pip install kokoro-onnx numpy scipy soundfile pocketsphinx praat-parselmouth pillow
```

**2. Download the models and tools** (not stored in git)

```bash
mkdir -p models tools/rhubarb video/data video/assets/audio/lines video/assets/data

# Kokoro voice model
curl -L -o models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o models/voices-v1.0.bin  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

Rhubarb Lip Sync: download the release for your OS from [DanielSWolf/rhubarb-lip-sync](https://github.com/DanielSWolf/rhubarb-lip-sync/releases) and unzip it so the executable is at `tools/rhubarb/rhubarb` (on Windows that is `rhubarb.exe`; change the path in `pipeline/lipsync.py` to match).

**3. Generate data and audio** (run from the repo root, in this order)

```bash
python pipeline/tts.py          # voices -> video/assets/audio/lines/*.wav, video/data/script.json + timing.json
python pipeline/align.py        # word timings (pocketsphinx)
python pipeline/lipsync.py      # mouth shapes (Rhubarb)
python pipeline/build_data.py   # edl.json, film-data.js, vo.wav + acceptance checks
python pipeline/mix.py          # voice + music + SFX -> video/assets/audio/mix.wav (-15 LUFS)
```

`pipeline/sfx.py` and `pipeline/music.py` are imported by `mix.py`, so you don't run them yourself. If you change the voice settings later, re-run `align.py`, `lipsync.py` and `build_data.py` too, because every timing shifts.

**4. Preview, check and render**

```bash
cd video
npx --yes hyperframes@0.10.25 preview   # live preview in the browser   (npm run dev)
npx --yes hyperframes@0.10.25 check     # validate the composition      (npm run check)
npx --yes hyperframes@0.10.25 render    # render the MP4 (25-35 min)    (npm run render)
```

**5. Verify the result**

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 <your-video>.mp4     # expect 57-62 s
ffmpeg -i <your-video>.mp4 -af ebur128=peak=true -f null - 2>&1 | tail -n 12   # expect about -15 LUFS
```

## 🎨 Make your own topic

The sample film's content sits in a few places. Edit these, or ask Claude to do it with the skill:

| File | What to change |
|:---|:---|
| `pipeline/tts.py` | `SCRIPT` (lines, speaker, emphasis word indices), `VOICES`, per-line `RATE`. Keep the total at 57-61 s. |
| `pipeline/emote.py` | `SPEC`: per-line mood (pitch range, emphasis, rise and fall, gain). |
| `pipeline/align.py` | `EXTRA`: pronunciations for words missing from the dictionary. |
| `pipeline/build_data.py` | `SHOTS`, overlay cards and the acting and event timeline. |
| `pipeline/music.py`, `sfx.py` | The score and the sound effects. |
| `video/assets/js/` | `set.js`, `characters.js`, `cameras.js`, `overlays.js` for the look. |

Rules that keep the render deterministic: use the paused GSAP timeline at `window.__timelines.main`, and never use `Math.random`, `Date.now`, `requestAnimationFrame` or `fetch` in the scene. [`PLAN.md`](PLAN.md) has the full data contracts, and [`skill/SKILL.md`](skill/SKILL.md) has the quality checklist.

<details>
<summary><b>Optional: blind critic check</b></summary>

<br>

`pipeline/blind.py` builds frame grids and loudness stats of your video next to a reference video, so a reviewer (or a Claude subagent) can try to tell which is the real one without being told. The reference path is hard-coded inside the script, so edit `ref` and the `/tmp` paths before using it.

```bash
python pipeline/blind.py <your-video>.mp4 <round-number> <A|B>
```

</details>

## 🗂️ Project structure

```text
animated-explainer-short/
├── skill/SKILL.md      # the Claude skill: workflow, rules and lessons
├── pipeline/           # Python: tts, emote, align, lipsync, build_data, music, sfx, mix, blind
├── video/              # HyperFrames project
│   ├── index.html      # composition entry
│   └── assets/         # Three.js scene (js/), styles, fonts, vendored three + gsap
├── models/             # Kokoro files (you add, git-ignored)
├── tools/rhubarb/      # Rhubarb binary (you add, git-ignored)
└── PLAN.md             # production plan and data contracts for the sample film
```

Generated folders (`video/data`, `video/assets/audio`, `video/assets/data`, `out`) are git-ignored.

## ⚠️ Honest limits

- Rendering is slow without a GPU (see above).
- The Rhubarb path in `lipsync.py` is not Windows-friendly out of the box.
- Voices are synthetic. The blind-critic loop judges stills and loudness numbers, so nobody has verified the audio by ear.
