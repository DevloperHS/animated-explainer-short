<div align="center">

# animated-explainer-short

**A Claude skill that turns a topic into a 58-second vertical 3D animated explainer.**<br>
Free tools. No GPU. Script, voices, music, captions and MP4 included.

![Claude skill](https://img.shields.io/badge/Claude_Code-skill-D97757?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![HyperFrames](https://img.shields.io/badge/HyperFrames-111111?style=flat-square)
![Kokoro](https://img.shields.io/badge/Kokoro--82M-TTS-555555?style=flat-square)

</div>

## 🚀 Install

```bash
npx skills add DevloperHS/animated-explainer-short
```

Then ask Claude Code:

```text
make an explainer short about how DNS works
```

Or run `/animated-explainer-short`.

<details>
<summary>Install manually instead</summary>

<br>

```bash
git clone https://github.com/DevloperHS/animated-explainer-short.git
mkdir -p ~/.claude/skills
cp -r animated-explainer-short/skill ~/.claude/skills/animated-explainer-short
```

On Windows PowerShell, copy `skill\` to `$HOME\.claude\skills\animated-explainer-short`.

</details>

## ✨ What you get

| | |
|:---|:---|
| 🎬 **Video** | 720x1280, 30 fps MP4, two original 3D characters, ~25 shots |
| 🎙️ **Voices** | Kokoro TTS with per-line emotion (Praat) and lip sync (Rhubarb) |
| 🎵 **Audio** | Generated music and SFX, mixed to -15 LUFS |
| 🅰️ **Text** | Word-highlight captions and one on-screen card per beat |

The sample film is *"Why your AI agent runs in circles"*, all original.

## ⚙️ How it works

```mermaid
flowchart LR
    A["📝 Script"] --> B["🎙️ Voices"] --> C["👄 Lip sync<br/>+ timings"] --> D["🎵 Mix"] --> E["🎬 Render MP4"]
```

Audio comes first. Cuts, cards and sound effects are anchored to the spoken timings, then HyperFrames renders the Three.js scene to video.

> [!NOTE]
> Without a GPU a render takes **25-35 minutes** (~0.8 s per frame). Claude runs it in the background.

## 🧰 Requirements

Python 3.10+, Node.js 20+, ffmpeg, and Chrome. Claude installs the rest; the details are in the manual section below.

<details>
<summary><b>Run the pipeline by hand</b></summary>

<br>

From the repo root:

```bash
pip install kokoro-onnx numpy scipy soundfile pocketsphinx praat-parselmouth pillow
mkdir -p models tools/rhubarb video/data video/assets/audio/lines video/assets/data

# Kokoro models (~340 MB)
curl -L -o models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o models/voices-v1.0.bin  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

Get [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync/releases) and put the executable at `tools/rhubarb/rhubarb` (on Windows, edit the path in `pipeline/lipsync.py`).

```bash
python pipeline/tts.py          # voices + timing
python pipeline/align.py        # word timings
python pipeline/lipsync.py      # mouth shapes
python pipeline/build_data.py   # shots, cards, film-data.js
python pipeline/mix.py          # music + SFX + voice -> mix.wav

cd video
npm run dev      # live preview
npm run check    # validate
npm run render   # MP4 (25-35 min)
```

</details>

<details>
<summary><b>Make your own topic by hand</b></summary>

<br>

The pipeline is wired to the sample film. To change it, edit:

| File | Change |
|:---|:---|
| `pipeline/tts.py` | `SCRIPT`, `VOICES` (keep total 57-61 s) |
| `pipeline/emote.py` | `SPEC`: per-line mood |
| `pipeline/build_data.py` | `SHOTS`, cards, acting, events |
| `video/assets/js/` | set, characters, cameras, overlays |

Or let the skill do it. See [`PLAN.md`](PLAN.md) for data contracts and [`skill/SKILL.md`](skill/SKILL.md) for the workflow.

</details>

## 🗂️ Structure

```text
skill/      # the Claude skill (SKILL.md)
pipeline/   # Python: tts, emote, align, lipsync, build_data, music, sfx, mix
video/      # HyperFrames project + Three.js scene
PLAN.md     # plan and data contracts for the sample film
```

## ⚠️ Limits

Slow CPU render. Synthetic voices. The quality check judges stills and loudness stats only; nobody has verified the audio by ear.
