<div align="center">

# animated-explainer-short

**A Claude skill that turns any topic into a 55-second animated explainer video.**

Describe a topic. Claude writes the script, you approve it,<br>
and you get a vertical MP4 with characters, voices, music and captions.

<br>

![Claude Code skill](https://img.shields.io/badge/Claude_Code-skill-D97757?style=flat-square)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![HyperFrames](https://img.shields.io/badge/HyperFrames-111111?style=flat-square)
![Kokoro TTS](https://img.shields.io/badge/Kokoro--82M-555555?style=flat-square)
![Free](https://img.shields.io/badge/Free_tools-no_GPU_needed-2EAD33?style=flat-square)

[**Install**](#install) · [**How it works**](#how-it-works) · [**Examples**](#examples)

<br>

<img src=".github/assets/cover.jpg" alt="Frames from a generated video: a title card, the robot Pip, a fix card and a recap checklist" width="100%">

</div>

<br>

<a id="install"></a>

## 🚀 Install

```bash
npx skills add DevloperHS/animated-explainer-short
```

Then ask Claude Code:

```text
make an explainer short about why Docker fills up my memory
```

That's it. Claude does the rest, including setting up the tools the first time.

<a id="how-it-works"></a>

## ⚙️ How it works

```mermaid
flowchart LR
    A["💬 You give<br/>a topic"] --> B["📝 Claude writes<br/>the script"] --> C["✅ You approve<br/>or edit it"] --> D["🎬 Claude builds<br/>and renders"] --> E["📦 MP4"]
```

1. **Script:** Claude drafts about 16 lines of dialogue between two characters, plus the on-screen cards.
2. **Approval:** you read the script and ask for changes. Nothing is generated before you say yes.
3. **Video:** Claude makes the voices, music and scene and renders the MP4. A 55 s film takes about 1.5 minutes with a GPU, and 25-35 minutes without.

| You get | |
|:---|:---|
| 🎬 **Video** | 720x1280 MP4, two animated 3D characters, ~25 shots |
| 🎙️ **Voices** | Emotional text-to-speech with lip sync |
| 🎵 **Audio** | Generated music and sound effects, mixed to -15 LUFS |
| 🅰️ **Text** | Word-highlight captions and one card per beat |

Needs Claude Code, Node.js and Chrome. Claude checks the rest (Python, ffmpeg) and tells you if anything is missing.

<a id="examples"></a>

## 🎞️ Examples

Ready-made topics you can ask Claude to build or adapt:

- [`examples/docker-memory`](examples/docker-memory/topic.json): why Docker fills up your memory
- [`examples/dns`](examples/dns/topic.json): how DNS finds websites

> [!NOTE]
> Videos use the built-in characters, set, cameras and card types. Voices are synthetic, and the script is Claude's draft, so read it before you approve.
