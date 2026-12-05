# FocusFlow Cinematic Loop Recording and Video/GIF Compression Pipeline Specification

> **Document ID**: `docs/34_CINEMATIC_LOOP_RECORDING_AND_EXPORT_PIPELINE.md`  
> **Date**: 2026-09-22  
> **Execution Script**: `scripts/export-cinematic-loop.mjs` (`pnpm export:cinematic`)  
> **Asset Directory**: `media/docs/cinematic-showcase/` (protected by `.gitignore`, synchronized via `pnpm sync:r2`)

---

## 1. Background & Technical Breakthroughs

When preparing dynamic presentation materials for global developer communities (e.g., Reddit `r/coolgithubprojects`, Hacker News, Twitter/X, and GitHub `README.md`), traditional approaches encounter two critical bottlenecks:

1. **Stuttering and Frame Drops**:
   - *Legacy Issue*: Calling `page.screenshot()` repeatedly inside loops severely throttles Chromium's main thread I/O and `requestAnimationFrame` scheduling, causing CSS `matrix3d` affine transforms to jitter.
   - *Breakthrough*: Leverages Playwright's native non-blocking video capture (`recordVideo` streaming), allowing Chromium to render camera animations at a native 60fps with zero I/O stutter.

2. **Downsampling Blur & Typography Illegibility**:
   - *Legacy Issue*: Compressing 4K/2K architecture diagrams below 800px width destroys 12px label fonts, making text unreadable.
   - *Breakthrough*:
     - Base resolution standardized to **1280x720 (720P)**;
     - Applies a **Lanczos downsampling + Unsharp mask** filter chain to maintain crisp typography and connection glow;
     - Two-pass differential palette generation (`stats_mode=diff`) with Sierra-2-4A error diffusion prevents color banding.

---

## 2. Automated Pipeline Architecture

```mermaid
flowchart TD
    subgraph S1["1. Scenario Orchestration & Recording (Playwright)"]
        A1["Launch Headless Chromium<br>(1920x1080 @ 60fps Native Stream)"] --> A2["Load FocusFlow Studio<br>(Force Dark Mode + EN Locale)"]
        A2 --> A3["Inject Microservices Topology<br>(tpl-microservices)"]
        A3 --> A4["Enter Audience Player Mode<br>(Mount window.__AUDIENCE_PLAYER__)"]
        A4 --> A5["Execute Seamless Loop Flight Path<br>(Scene 0 ➡️ 1 ➡️ 2 ➡️ 3 ➡️ 0)"]
    end

    subgraph S2["2. Video Slicing & Resampling (FFmpeg)"]
        B1["Raw 1080P WebM"] --> B2["Trim Golden Window (8.8s Strict Loop)"]
        B2 --> B3["Lanczos Downsample to 1280x720<br>+ Unsharp Sharpening Filter"]
    end

    subgraph S3["3. Multi-Channel Encoding & Delivery"]
        B3 --> C1["Channel A: 60fps True-Color MP4<br>(CRF 18 / H.264 / 3.2MB)"]
        B3 --> C2["Channel B: High-Detail GIF (HQ)<br>(16fps / Sierra2 Dither / 26MB)"]
        B3 --> C3["Channel C: Lightweight GIF (Lite)<br>(12fps / 192 Colors / 20MB)"]
    end

    A5 --> B1
```

---

## 3. Seamless Loop Flight Path & Timeline

| Step | Camera Target | Kinematics | Duration | Visual Anchor |
| :--- | :--- | :--- | :--- | :--- |
| **Step 0** | **Scene 0 (Overview)** | Static Initial Anchor | 1.8s Hold | Global dark microservices topology, 120k QPS HUD |
| **Step 1** | **Scene 1 (Gateway Cluster)** | Smooth Dive In | 2.2s Ease | APISIX / Kong gateway, rate limiting badges |
| **Step 2** | **Scene 2 (Order Core)** | Lateral Pan on Bezier | 2.2s Ease | Snowflake 64-bit ID, Seata 2PC, gRPC pulse flow |
| **Step 3** | **Scene 3 (Inventory Engine)** | Downward Tracking | 2.2s Ease | Redis Lua script deduction, Redisson distributed lock |
| **Step 4** | **Scene 0 (Return Overview)** | Smooth Zoom Out | 2.4s Ease | Returns precisely to Step 0 coordinates & viewport scale |

---

## 4. FFmpeg Encoding Recipes

### 1. Channel A: 60fps Retina MP4
```bash
ffmpeg -y -ss 00:00:01.5 -t 8.8 -i "$RAW_WEBM" \
  -vf "scale=1280:720:flags=lanczos,unsharp=3:3:0.5:3:3:0.0" \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -movflags +faststart \
  media/docs/cinematic-showcase/focusflow-cinematic-loop-1280x720.mp4
```

### 2. Channel B: High-Detail GIF (Two-Pass Diff Palette)
```bash
# Pass 1: Generate 256-color differential palette
ffmpeg -y -ss 00:00:01.5 -t 8.8 -i "$RAW_WEBM" \
  -vf "fps=16,scale=1280:720:flags=lanczos,unsharp=3:3:0.5:3:3:0.0,palettegen=max_colors=256:stats_mode=diff" \
  scratch/palette_hq.png

# Pass 2: Render with Sierra2-4A dithering
ffmpeg -y -ss 00:00:01.5 -t 8.8 -i "$RAW_WEBM" -i scratch/palette_hq.png \
  -filter_complex "[0:v]fps=16,scale=1280:720:flags=lanczos,unsharp=3:3:0.5:3:3:0.0[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle" \
  media/docs/cinematic-showcase/focusflow-cinematic-loop-1280x720.gif
```

---

## 5. Execution Guide

```bash
# 1. Start local studio (if not running)
pnpm dev:studio

# 2. Run automated pipeline
pnpm export:cinematic

# 3. Synchronize assets to Cloudflare R2
pnpm sync:r2
```
