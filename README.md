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
    A["📝 topic.json<br/>script, shots, cards"] --> B["🎙️ Voices"] --> C["👄 Lip sync<br/>+ timings"] --> D["🎵 Mix"] --> E["🎬 Render MP4"]
```

One file, `topics/<slug>/topic.json`, describes a whole film. Audio comes first; cuts, cards and sound effects are anchored to the spoken timings (`"L10.5"` = word 5 of line 10), then HyperFrames renders the Three.js scene to video.

Three ready topics ship with the repo:

| Topic | Profile | Use it for |
|:---|:---|:---|
| [`examples/dns`](examples/dns/topic.json) | `generic` | **The template.** Copy it for a new film. |
| [`examples/docker-memory`](examples/docker-memory/topic.json) | `generic` | A second example: why Docker fills up your memory. |
| [`topics/agent-loops`](topics/agent-loops/topic.json) | `agent-loops` | The original sample, with hand-fitted props (coins, tickets, gate). |

> [!NOTE]
> Render speed depends on your machine: ~1.5 min for a 53 s film with a GPU, ~25-35 min with software WebGL (~0.8 s per frame).

## 🧰 Requirements

Python 3.10+, Node.js 20+, ffmpeg, and Chrome. The skill installs the rest; the commands are below.

<details>
<summary><b>Run the pipeline by hand</b></summary>

<br>

From the repo root:

```bash
pip install kokoro-onnx numpy scipy soundfile pocketsphinx praat-parselmouth pillow
mkdir -p models tools/rhubarb video/data video/assets/audio/lines video/assets/data out

# Kokoro models (~340 MB)
curl -L -o models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -L -o models/voices-v1.0.bin  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

Get [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync/releases) and copy the whole unzipped folder (executable and `res/`) into `tools/rhubarb/`. Linux, macOS and Windows (`rhubarb.exe`) are found automatically.

```bash
T=examples/dns/topic.json
python pipeline/tts.py $T          # voices + timing
python pipeline/align.py $T        # word timings
python pipeline/lipsync.py         # mouth shapes
python pipeline/build_data.py $T   # shots, cards, film-data.js
python pipeline/mix.py             # music + SFX + voice -> mix.wav

cd video
npx --yes hyperframes@0.10.25 render --quality standard -o ../out/film.mp4
```

Cheap preview of a few seconds: add `--start 10 --end 13 --quality draft`.

</details>

<details>
<summary><b>Make your own topic by hand</b></summary>

<br>

```bash
cp -r examples/dns topics/my-topic    # then edit topics/my-topic/topic.json
```

Edit the script, moods, shots, cards, acting and music anchors, then run the commands above with `T=topics/my-topic/topic.json`. Every field is documented in [`topics/SCHEMA.md`](topics/SCHEMA.md). The pipeline checks your numbers and tells you what to fix (script length, missing pronunciations, shot lengths, music timing).

New topics use the `generic` profile: nine built-in camera angles, eight card types, the same two characters and set. New props (coins, gates, tickets) need scene code; see `director_generic.js`.

</details>

## 🗂️ Structure

```text
skill/      # the Claude skill (SKILL.md)
examples/   # two ready generic topics: dns (the template) and docker-memory
topics/     # your films (topics/<slug>/topic.json), the original agent-loops sample, and SCHEMA.md
pipeline/   # Python: tts, emote, align, lipsync, build_data, music, sfx, mix
video/      # HyperFrames project + Three.js scene
PLAN.md     # original plan for the agent-loops sample film
```

## ⚠️ Limits

Slow without a GPU. Synthetic voices. Generic topics have no custom props. The quality check judges stills and loudness stats only; nobody has verified the audio by ear.
