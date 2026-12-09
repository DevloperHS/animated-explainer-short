---
name: animated-explainer-short
description: "Build a 45-60s vertical 3D animated explainer video (script, voices, music, captions, MP4) with free tools (HyperFrames, Three.js, Kokoro). Use for 'make an explainer short about X'."
---

# Animated explainer short

Turns a topic into a 9:16, 720x1280, 30 fps, ~58 s animated MP4 with two original characters, a 3D set, emotional voices, music, SFX, captions and on-screen cards. Everything is free and runs in a sandbox with no GPU.

## Stack

- **Render:** HyperFrames (`npx skills add heygen-com/hyperframes`, CLI `npx hyperframes render`). HTML to deterministic MP4.
- **3D:** Three.js + GSAP, vendored locally (no CDN, no fetch).
- **Voices:** Kokoro-82M via `kokoro-onnx` (female `af_heart`, male `am_puck`).
- **Word timing:** pocketsphinx forced alignment (fallback: proportional).
- **Lip sync:** Rhubarb (visemes A-H, X).
- **Voice emotion:** `praat-parselmouth` (pitch/duration edits).
- **Music + SFX:** generated in numpy; mix to -15 LUFS with ffmpeg ebur128.
- **Check:** blind critic subagent (see Loop).

Software WebGL is slow: ~0.8 s/frame, a 58 s render takes ~25-35 min. Run it in the background and poll with `sleep`. Never render to check small changes; screenshot single frames with puppeteer-core and system Chrome.

## Steps

1. **Script.** 14-18 short lines, two speakers (human explainer + cute agent/robot who is the problem). Structure: problem, why, 3 fixes, recap, payoff. One idea per line. Mark emphasis words per line.
2. **Shot list.** ~25 shots, 1.2-4.5 s each, mean <= 3 s. Vary cameras: close-ups, over-shoulder, top-down, wide, dolly. A visual metaphor for the core concept (e.g. cards = tokens). One overlay card per beat, in the upper third.
3. **Audio first.** TTS each line, trim, level-match, place with gaps (0.18 same speaker, 0.28 change). Fit total to 57-61 s by adjusting global speed (floor ~0.9). Align words, run Rhubarb, write data to one `film-data.js` (`window.FILM`).
4. **Emotion in voices.** Kokoro alone is flat (~3 semitone pitch SD). Per line, post-process with Praat Manipulation: expand pitch about the median (x1.5-2.1), shift by mood, lift emphasised words (+3-4.5 st, stretch 1.1-1.3x, +2-3 dB), rise on questions, fall on statements, small slow wobble. Per-line gain and a speed tweak per mood (excited faster, deadpan slower). Target pitch SD 4.5-5.5 st. Use light compression (<= 1.7:1) so dynamics survive. After this, re-run align, lip sync and data build, and update any hard-coded cue times (SFX hits, card feeds) by the timing shift.
5. **Scene.** Build in `index.html` + JS modules: set, characters, stage (DoF, glow, grade, vignette, FXAA), director, cameras, fx, overlays, captions. Bottom captions with the active word highlighted; keep them off faces.
6. **Determinism rules (HyperFrames).** Paused GSAP timeline at `window.__timelines.main`. Seek via the `hf-seek` event and `window.__hf.buildReady`. No `Math.random`, `Date.now`, rAF or fetch. Set `data-duration` everywhere to the real duration.
7. **Render and deliver.** Render, ffprobe the duration, check loudness, send the MP4 and a source zip.

## Character and look rules (learned the hard way)

- Skin must be a **separate smooth material**: high-res sphere (40x28), position-welded smooth normals, no flat shading, skin-coloured eyelids/neck/hands, self-light ~0.55 so cool lights cannot make grey/green patches. No dark nose cone, no blush discs.
- Palette: avoid orange-on-orange. Use cool dark set with warm rim light and one hot accent.
- Low 3/4 camera, not top-down, for readable acting. Characters should face camera on key lines.
- Cards must be readable at phone size.

## Loop (quality)

Max 6 rounds. Planner (Opus-class, medium effort) writes the plan. Atomic builders (Sonnet-class), max 3 in parallel, each owning separate files. After each render, a **blind critic** (Opus-class) gets frames plus audio stats of two videos (ours and a reference) in random slots and must say which is real and list harsh defects. Swap slots every round; critics show position bias. Fix the defects, repeat. Stop when the critic cannot pick the generated one. Be honest in the hand-off: the critic sees stills only, nobody has heard the audio.

## Hand-off

State what is wrong and what was skipped. Do not oversell. The video is original (own script, characters, set), not a clone of any reference.
