# FocusFlow Open-Core Technical Documentation & Algorithm Whitepapers

> 🌐 **Language**: [English](./README.md) • [简体中文](./README.zh-CN.md)  
> 📖 **Scope**: Public architectural guides, algorithm whitepapers, audio-visual pipelines, and developer references.  
> 🛡️ **Open Source Standard**: Synchronized with the public GitHub repository. Strictly contains non-confidential, open-core developer assets.

---

## 📑 Documentation Index

### 1. 0x Getting Started & Core Protocols

| Document | Description |
| :--- | :--- |
| [**`00_PNPM_SCRIPTS.md`**](./00_PNPM_SCRIPTS.md) | Monorepo task orchestration reference, dev servers, build targets, and CI scripts. |
| [**`01_USAGE_GUIDE.md`**](./01_USAGE_GUIDE.md) | Core Studio workbench walkthrough: timeline controls, scene directing, and presentations. |
| [**`02_ARCHITECTURE_AND_DSL_GUIDE.md`**](./02_ARCHITECTURE_AND_DSL_GUIDE.md) | FocusFlow DSL schema, scene topology, camera kinematics model, and JSON schema guide. |
| [**`03_AI_AGENT_AND_MCP_GUIDE.md`**](./03_AI_AGENT_AND_MCP_GUIDE.md) | Unified AI Agent directing guide, Phase 4 MCP V2 10 tools (`npx`), and headless CLI workflow. |

---

### 2. 1x Computer Vision & Kinematics Algorithms

| Document | Description |
| :--- | :--- |
| [**`10_EDGE_SNAPPER_ALGORITHM.md`**](./10_EDGE_SNAPPER_ALGORITHM.md) | Sobel operator convolutional gradient bounding box extraction and smart snapping algorithms. |
| [**`11_JITTER_ANALYSIS_AND_SOLUTIONS.md`**](./11_JITTER_ANALYSIS_AND_SOLUTIONS.md) | Micro-jitter suppression, cubic Bezier motion curves, and continuous affine transform stability. |
| [**`12_VIEWPORT_AND_ASPECT_RATIO_QNA.md`**](./12_VIEWPORT_AND_ASPECT_RATIO_QNA.md) | Viewport geometry mapping, multi-aspect ratio (16:9, 4:3, 21:9) adaptive centering, and Q&A. |

---

### 3. 2x Audio Synthesis, TTS & 60fps Video Pipelines

| Document | Description |
| :--- | :--- |
| [**`20_AUDIO_PLAYBACK_AND_EXPORT_MATRIX.md`**](./20_AUDIO_PLAYBACK_AND_EXPORT_MATRIX.md) | Dual-engine audio arbitration (Web Audio API vs HTML5 Audio) and export compatibility matrix. |
| [**`21_TTS_ARCHITECTURE_AND_TROUBLESHOOTING.md`**](./21_TTS_ARCHITECTURE_AND_TROUBLESHOOTING.md) | Offline Web Speech API synthesizer, cloud LLM voiceover connector, and audio troubleshooting. |
| [**`22_LOCAL_60FPS_WEBM_RECORDING_PLAN.md`**](./22_LOCAL_60FPS_WEBM_RECORDING_PLAN.md) | Pure client-side 60fps virtual clock recording pipeline using MediaRecorder API. |
| [**`23_SCENE_VOICEOVER_AND_AUDIO_TRACK_MODELS.md`**](./23_SCENE_VOICEOVER_AND_AUDIO_TRACK_MODELS.md) | Scene-by-scene audio narration, multi-track alignment, and waveform timeline data models. |
| [**`24_AI_VOICEOVER_AND_AUDIO_SYNC_WALKTHROUGH.md`**](./24_AI_VOICEOVER_AND_AUDIO_SYNC_WALKTHROUGH.md) | Step-by-step walkthrough for voiceover generation, waveform alignment, and camera synchronization. |

---

### 4. 3x Toolbars, Templates & Showcase Pipelines

| Document | Description |
| :--- | :--- |
| [**`30_PATH_TOOLBAR_AND_HANDLES_ISSUES.md`**](./30_PATH_TOOLBAR_AND_HANDLES_ISSUES.md) | Dynamic Bezier path toolbar, control handles interaction, and gesture disambiguation. |
| [**`31_TEMPLATE_OPTIMIZATION_SPEC.md`**](./31_TEMPLATE_OPTIMIZATION_SPEC.md) | Built-in official templates optimization, microservices topology, and design tokens. |
| [**`32_FOCUSFLOW_45S_FEATURE_SHOWCASE_STORYBOARD.md`**](./32_FOCUSFLOW_45S_FEATURE_SHOWCASE_STORYBOARD.md) | 45-second high-impact promotional video storyboard and scene directing script. |
| [**`33_HIGH_QUALITY_CINEMATIC_LOOP_GIF_PLAN.md`**](./33_HIGH_QUALITY_CINEMATIC_LOOP_GIF_PLAN.md) | High-resolution 60fps looping GIF generation spec with two-pass differential palette encoding. |
| [**`34_CINEMATIC_LOOP_RECORDING_AND_EXPORT_PIPELINE.md`**](./34_CINEMATIC_LOOP_RECORDING_AND_EXPORT_PIPELINE.md) | Automated headless Playwright recording and FFmpeg multi-channel video/GIF encoding pipeline. |
