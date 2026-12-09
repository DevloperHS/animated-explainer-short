---
name: animated-explainer-short
description: "Build a 45-60s vertical 3D animated explainer video (script, voices, music, captions, MP4) with free tools (HyperFrames, Three.js, Kokoro). Use for 'make an explainer short about X'."
---

# Animated explainer short

Turns a topic into a 9:16, 720x1280, 30 fps, ~55 s animated MP4: two original characters (Noor the developer, Pip the robot), a 3D set, emotional voices, music, SFX, captions and on-screen cards. All free tools. The code lives in the repo below; this file is the workflow.

## 1. Setup (once per machine)

Work in a fresh folder. The repo is the toolkit; do not rebuild it from memory.

```bash
git clone https://github.com/DevloperHS/animated-explainer-short.git film && cd film
pip install kokoro-onnx numpy scipy soundfile pocketsphinx praat-parselmouth pillow
mkdir -p models tools/rhubarb video/data video/assets/audio/lines video/assets/data out
curl -L -o models/kokoro-v1.0.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx   # ~310 MB
curl -L -o models/voices-v1.0.bin  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin    # ~27 MB
```

Rhubarb Lip Sync: download the zip for the OS from https://github.com/DanielSWolf/rhubarb-lip-sync/releases (e.g. `gh release download --repo DanielSWolf/rhubarb-lip-sync -p "*Windows.zip"`), unzip it and copy its contents (the executable **and** the `res/` folder) into `tools/rhubarb/`. `lipsync.py` finds `rhubarb` or `rhubarb.exe` there.

Needs Python 3.10+, Node 20+, ffmpeg/ffprobe on PATH, and Chrome (HyperFrames drives it). Verify: `ffmpeg -version`, `node --version`, `tools/rhubarb/rhubarb --version`.

## 2. Write the topic

Everything about a film lives in **one file**: `topics/<slug>/topic.json`. Copy `examples/dns/topic.json` (generic profile) and rewrite it. Read `topics/SCHEMA.md` for every field. Never edit the Python for content, and do not copy the `agent-loops` topic (its picture work is hand-fitted to that film).

Content rules:
- **Script:** 15-17 short lines, two speakers (human explainer + cute robot who is the problem or asks the naive question). Structure: hook, why, 3 steps or fixes, recap, payoff. One idea per line. ~140-170 words total. Mark 2-4 emphasis words per line (`emph`, 0-based word indices) and give every line a `mood`.
- **Shots:** ~24, each 1-4.5 s, mean <= 3 s. Vary cameras (close-ups, OTS, top-down, wide, dolly). Cut on word anchors (`"L05.10"`).
- **Cards:** one per beat, short text, upper third. A visual metaphor for the core idea.
- **Words the speech aligner does not know** (acronyms, jargon) need `pronunciations` (ARPABET). The pipeline names any that are missing.
- **Music:** `lift` is where the mood turns positive, `impact` a recap line 14-32 s later.

**Approval gate:** before any build step, show the user the script (speaker and text per line, plus the title and the 3 key points) and ask for approval or edits. If the description was vague, ask about audience and tone in the same message. Do not run `tts.py` or render until they approve; a rewrite after audio exists means redoing every step.

## 3. Build

From the repo root, in order. Each step takes the topic path where shown.

```bash
T=topics/<slug>/topic.json
python pipeline/tts.py $T          # voices + emotion + timing        (~1-2 min on CPU)
python pipeline/align.py $T        # word timings
python pipeline/lipsync.py         # Rhubarb mouth shapes
python pipeline/build_data.py $T   # shots, cards, path, film-data.js, acceptance checks
python pipeline/mix.py             # music + SFX + voice -> mix.wav, -15 LUFS
cd video
npx --yes hyperframes@0.10.25 check
npx --yes hyperframes@0.10.25 render --start 10 --end 13 --quality draft -o ../out/probe.mp4   # cheap probe
npx --yes hyperframes@0.10.25 render --quality standard -o ../out/<slug>.mp4                   # full render
```

Common failures and fixes:
- `D=... out of range`: the script is too short or long. Edit the text, or set `"duration": [min, max]`.
- `no pronunciation for 'x'`: add it to `pronunciations`.
- `music: impact-lift must be 14-32 s` or `final chord ... leaves < 1 s`: move `lift`/`impact`.
- `shot lengths`: split long shots, merge sub-0.8 s ones.
- If a render looks wrong, screenshot **one frame** (probe render, then `ffmpeg -ss 1 -i probe.mp4 -frames:v 1 f.png`) rather than re-rendering everything. With no GPU, rendering is slow (~0.8 s per frame, ~25-35 min); run it in the background.

## 4. Verify and hand off

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 out/<slug>.mp4      # matches the topic duration
ffmpeg -i out/<slug>.mp4 -af ebur128=peak=true -f null - 2>&1 | tail -n 12     # about -15 LUFS, peak <= -1 dBTP
```

Look at a few frames from the finished MP4: faces visible and not covered by cards, captions off faces, card text readable at phone size. Be honest in the hand-off: say what is wrong and what was skipped; nobody has heard the audio unless the user did. The film is original (own script, characters, set).

## Rules that keep it working

- **Determinism (HyperFrames):** paused GSAP timeline at `window.__timelines.main`, seek via the `hf-seek` event, no `Math.random`, `Date.now`, rAF or fetch in the scene, `data-duration` = real duration (`build_data.py` stamps it into `video/index.html`).
- **Characters:** skin is a separate smooth material, high-res sphere, welded normals, no flat shading; faces turn to camera on key lines; cool dark set with warm rim light. Don't change the cast unless asked.
- **Generic profile limits:** cameras `NOOR_CU NOOR_ECU PIP_CU OTS_PIP OTS_NOOR TWO_SHOT WIDE TOPDOWN DOLLY`; no coins/tickets/gate props; avoid `holding`. Adding a new prop means new code in `director_generic.js`, `fx.js` and `set.js`.

## Optional quality loop

Planner writes the topic, atomic builders own separate files, then a **blind critic** compares frames plus audio stats of the generated film against a reference (`pipeline/blind.py`, edit its `ref` path). Swap which slot holds ours each round (critics show position bias). Max 6 rounds; stop when the critic cannot pick the generated one.
