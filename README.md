# animated-explainer-short

Free pipeline that turns a topic into a ~58 s vertical (720x1280, 30 fps) 3D animated explainer: original characters and set, emotional TTS voices, generated music and SFX, word-highlight captions, on-screen cards.

Stack: HyperFrames · Three.js + GSAP · Kokoro-82M · pocketsphinx · Rhubarb · Praat (parselmouth) · numpy · ffmpeg

- `skill/SKILL.md` – Claude skill (workflow + lessons). Copy `skill/` into your skills directory as `animated-explainer-short/`.
- `pipeline/` – tts, emote, align, lipsync, build_data, music, sfx, mix, blind.
- `video/` – HyperFrames project and Three.js scene.
- `PLAN.md` – production plan and data contracts.

Run: install deps, put Kokoro models in `models/` and Rhubarb in `tools/rhubarb/`, then run `pipeline/tts.py`, `align.py`, `lipsync.py`, `build_data.py`, `sfx.py`, `mix.py`, then `cd video && npx hyperframes render` (~25-35 min).
