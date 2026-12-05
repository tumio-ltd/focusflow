# FocusFlow Plan A: High-Quality Cinematic Kinematics & Bezier Flow Loop GIF Engineering Spec

> **Document ID**: `docs/33_HIGH_QUALITY_CINEMATIC_LOOP_GIF_PLAN.md`  
> **Date**: 2026-09-22  
> **Target Scenarios**: High-impact traffic showcase on open-source communities like Reddit `r/coolgithubprojects`, GitHub `README.md`, and official showcase galleries.  
> **Asset Boundary Spec**: In alignment with [37_CLOUDFLARE_R2_MEDIA_ASSETS_ARCHITECTURE.md](../design/37_CLOUDFLARE_R2_MEDIA_ASSETS_ARCHITECTURE.md), local media is stored in `media/docs/`, protected by `.gitignore`, and synchronized to Cloudflare R2 via `pnpm sync:r2` for Anycast global distribution.

---

## 1. Background and Objectives

According to community research for high-traction developer platforms:
- **Core Insight**: Developers and engineers browse feeds in 2–3 seconds. **High-quality, autoplaying, zero-click looping GIFs** are essential for first-tier showcase traction.
- **Problem Statement**: Legacy demo GIFs had low resolution (560x315) and frame rates (10fps), diluted with static dialogues.
- **Objectives of Plan A**:
  1. Produce a **7–9 second high-density, seamless 60fps viewport kinematics and glowing Bezier flow loop**;
  2. Adopt a **high-contrast dark engineering theme (Microservices Dark E-Commerce Topology)**;
  3. Increase canvas resolution to **800x450 (or 848x476)** with crystal-clear code typography;
  4. Use industrial two-pass dynamic palette generation (`palettegen=stats_mode=diff` + Bayer dithering) to keep file size within **5MB–8MB**;
  5. Align strictly with the unified media asset pipeline `media/docs/` with Cloudflare R2 CDN distribution.

---

## 2. Asset Pipeline & Dynamic Storage Boundary

| Dimension | Specification |
| :--- | :--- |
| **Local Physical Path** | `media/docs/focusflow-cinematic-loop.gif` |
| **Git Tracking** | **Strictly Untracked** (ignored by root `.gitignore` to prevent repository bloat). |
| **Cloud Bucket** | `tumio-assets` |
| **R2 Remote Key** | `focusflow/docs/focusflow-cinematic-loop.gif` |
| **Global CDN URL** | `https://assets.tumio.site/focusflow/docs/focusflow-cinematic-loop.gif` |
| **Sync Tool** | `pnpm sync:r2` |

---

## 3. Storyboard & Visual Rhythm (7–9 Seconds)

```mermaid
flowchart LR
    A["0.0s–2.0s<br>🌌 Overview Topology<br>(120k QPS / APISIX / Seata)"] --> B["2.0s–4.5s<br>🎬 Smooth Camera Zoom<br>(Cubic Bezier Traversal)"]
    B --> C["4.5s–7.0s<br>⚡️ Microservice Close-Up<br>(Glowing Pulses & Latency)"]
    C --> D["7.0s–8.5s<br>🔄 Smooth Reversion<br>(Seamless Infinite Loop)"]
```

### Shot Timeline:
1. **0.0s – 2.0s [Global Topology Overview]**: High-availability microservice architecture with colored glowing nodes and Bezier links.
2. **2.0s – 4.5s [60fps Kinematics Zoom]**: Camera smoothly dives from 1.0x overview to 3.2x core service cluster via continuous affine transforms.
3. **4.5s – 7.0s [Glowing Pulses & Node Metadata]**: High-luminance pulses travel along Bezier curves, displaying QPS, P99 latency, and locks.
4. **7.0s – 8.5s [Smooth Return / Loop Closure]**: Damped easing returns to initial vantage point for seamless infinite loop playback.

---

## 4. Technical Pipeline & FFmpeg Encoding

### Step 1: Extract Source Segment
```bash
ffmpeg -y -ss 00:00:10.5 -i media/docs/focusflow-feature-cn-1080p-60fps.mp4 \
  -t 8.0 -vf "fps=24,scale=800:-1:flags=lanczos" \
  scratch/cinematic_raw.mp4
```

### Step 2: Pass 1 - Generate Dynamic Color Palette (`stats_mode=diff`)
```bash
ffmpeg -y -i scratch/cinematic_raw.mp4 \
  -vf "fps=24,scale=800:-1:flags=lanczos,palettegen=max_colors=192:stats_mode=diff:reserve_transparent=0" \
  scratch/palette.png
```

### Step 3: Pass 2 - Color Quantization with Bayer Dithering
```bash
ffmpeg -y -i scratch/cinematic_raw.mp4 -i scratch/palette.png \
  -filter_complex "[0:v][1:v]paletteuse=dither=bayer:bayer_scale=3" \
  media/docs/focusflow-cinematic-loop.gif
```

### Step 4: Verification
- Verify file size is within **5MB – 8MB**;
- Inspect loop continuity and 800x450 text legibility.

---

## 5. Deployment and CDN Distribution

1. Run incremental R2 sync:
   ```bash
   pnpm sync:r2
   ```
2. Embed into `README.md` and public showcases.
