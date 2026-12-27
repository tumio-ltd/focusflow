# FocusFlow AI Agent & MCP Server Guide (V2)

> 🌐 **Language**: [English](./03_AI_AGENT_AND_MCP_GUIDE.md) • [简体中文](./03_AI_AGENT_AND_MCP_GUIDE.zh-CN.md)  
> **Audience**: AI Coding Agents (Claude Code, Cursor, Antigravity, Codex) and developers automating FocusFlow Phase 4 spatial presentations via `@focusflow/mcp-server` or raw FocusFlow JSON DSL.

---

## Table of Contents

- [1. Presentation Director Mental Model](#1-presentation-director-mental-model)
- [2. Phase 4 DSL Capabilities & Visual Tokens](#2-phase-4-dsl-capabilities--visual-tokens)
- [3. Quick Start: `@focusflow/mcp-server` (`npx`)](#3-quick-start-focusflowmcp-server-npx)
- [4. Complete Reference: 10 MCP Tools](#4-complete-reference-10-mcp-tools)
- [5. Phase 4 Few-Shot Workflow & DSL Example](#5-phase-4-few-shot-workflow--dsl-example)
- [6. Headless CLI Self-Healing Loop](#6-headless-cli-self-healing-loop)

---

## 1. Presentation Director Mental Model

When authoring FocusFlow projects, operate as a **Presentation Director** rather than a static diagrammer:

1. **Progressive Disclosure**: Never light up the entire diagram in Scene 0. Begin with an overview shot (`zoom: 1.0`), then fly sequentially through subsystems (`Scene 1 -> Scene 2 -> Scene N`).
2. **Actor Pool vs. Scene Cast Decoupling**:
   - `dsl.elements`: Global registry of all `boxes`, `paths`, `dots`, and `images` in native pixel coordinates.
   - `dsl.scenes[i].activeElements`: Per-scene cast list controlling what appears in scene `i`. Use `focusflow_inherit_scene` to accumulate context smoothly.
3. **Percentage Camera Offsets (`-50` to `+50`)**:
   - `camera.x` and `camera.y` are percentage offsets from the asset center `(0, 0)`.
   - For a box centered at $(X_{mid}, Y_{mid})$ on an asset of $(W, H)$:
     - `camera.x = ((X_mid - W / 2) / W) * 100`
     - `camera.y = ((Y_mid - H / 2) / H) * 100`
   - Prefer passing `focusBoxId` in `focusflow_add_scene` so `@focusflow/mcp-server` computes exact coordinates automatically. Recommended `zoom`: `1.3 ~ 1.8` (`duration`: `1.2 ~ 1.5s`).
4. **Explicit 8-Way Anchors**: Connect boxes using anchor suffixes (`.left`, `.right`, `.top`, `.bottom`, `.left-top`, etc.), e.g. `"box-gateway.right"` -> `"box-order.left"`.
5. **Asset URL 3-Tier Priority**:
   - **Tier 1 (Preferred for CLI/MCP)**: Local relative path (`./assets/arch.png`), automatically Base64-inlined during `focusflow_export_html`.
   - **Tier 2**: Public `https://` URL.
   - **Tier 3**: Data URI only for small icons/SVGs (`< 300 KB`). Never embed multi-megabyte Base64 strings in prompts.

---

## 2. Phase 4 DSL Capabilities & Visual Tokens

Align all new presentations with FocusFlow Phase 4 contracts (see [02_ARCHITECTURE_AND_DSL_GUIDE.md](./02_ARCHITECTURE_AND_DSL_GUIDE.md#5-phase-4-spatial-motion-studio-backdrop--collaborative-playback-extensions)):

### 2.1 Global Kinematics & Backdrop (`meta`)

| Field | Values | Default (MCP V2) | Purpose |
| :--- | :--- | :--- | :--- |
| **`motionProfile`** | `'classic' \| 'smooth' \| 'cinematic'` | `'smooth'` | `'classic'` (2D linear), `'smooth'` (anti-dizzy W-Curve + backdrop), `'cinematic'` (adds 2.5D gimbal tilt, Z-parallax & DoF) |
| **`backdrop`** | `'none' \| 'obsidian' \| 'frosted' \| 'blueprint-dark'` | `'obsidian'` (for `smooth`/`cinematic`) | Layer -1 studio stage frame (`'blueprint-dark'` inverts light-mode diagrams into dark blueprint grids) |
| **`cinematic3D`** | `boolean \| { enabled?, maxTiltAngle?, parallaxStrength?, enableDoF?, enableSpecularSheen? }` | Active in `'cinematic'` | `maxTiltAngle` in `0..6` deg (default `4.5`), `parallaxStrength` in `0..1.5` |
| **`variants` / `activeVariantId`** | `StateVariant[]` | `undefined` (baseline) | Multi-state simulation variants (`failover-drill`, `before-after`, `peak-load`, `custom`) |

### 2.2 Scene-Level Phase 4 Extensions (`scenes[i]`)

- **`camera.transitionCurve`**: `'parabolic' | 'linear'` (forces or overrides W-Curve).
- **`multiFocus`**: Dual-viewport focus (`layout`: `'pip-corner'` default or `'split-vertical'`, `primaryFocus`, `secondaryFocus`, `bridgePathIds`, `glassBackdropBlurPx` `0..32`).
- **`variantId`**: Bind a simulation variant (`'failover-drill'`, `'baseline'`, etc.) to a specific scene.

### 2.3 Aligned Theme Color Palette Tokens

Every token below is accepted identically by `focusflow_add_box`, `focusflow_add_callout`, and `ThemeColorSchema`:

| Token | HEX | Semantic Role |
| :--- | :--- | :--- |
| `accent` | `#38bdf8` | Primary ingress, BFF, core highlight |
| `cyan` | `#06b6d4` | API Gateway, network routing |
| `emerald` / `green` | `#34d399` | Healthy microservices, Redis cache |
| `amber` | `#fbbf24` | Queues (Kafka/RocketMQ), async buffers |
| `rose` / `warn` | `#f43f5e` | Circuit breakers, security, alerts |
| `purple` | `#a855f7` | Databases, distributed transactions |
| `pink` | `#ec4899` | AI inference, observability, analytics |

---

## 3. Quick Start: `@focusflow/mcp-server` (`npx`)

`@focusflow/mcp-server` communicates exclusively over stdio JSON-RPC 2.0 (all diagnostics go to `stderr`) and runs standalone HTML export in-process from any working directory.

### Claude Desktop / Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "focusflow": {
      "command": "npx",
      "args": ["-y", "@focusflow/mcp-server"]
    }
  }
}
```

### Antigravity CLI / Gemini

```json
{
  "name": "focusflow",
  "command": "npx",
  "args": ["-y", "@focusflow/mcp-server"],
  "transport": "stdio"
}
```

> Inside a cloned FocusFlow monorepo, you can also run `node ./packages/mcp-server/bin/focusflow-mcp.js` directly after building. Set `FOCUSFLOW_PROJECTS_DIR` to customize workspace output or `FOCUSFLOW_REPO_ROOT` if calling `focusflow_export_video` from outside the repo.

---

## 4. Complete Reference: 10 MCP Tools

1. **`focusflow_create_project`**: Creates workspace + Scene 0. Accepts `title`, `imageUrl`, `viewportWidth`, `viewportHeight`, `description`, `theme`, `motionProfile`, `backdrop`, `cinematic3D`.
2. **`focusflow_add_box`**: Upserts a `rect` highlight box in native pixels (`id`, `x`, `y`, `width`, `height`, `label`, `sceneIndices`, `theme`).
3. **`focusflow_add_callout`**: Attaches an explanatory callout card to `targetBoxId` with auto-computed relative docking (`direction`, `sceneIndex`, `theme`).
4. **`focusflow_add_scene`**: Appends a camera scene (`focusBoxId` auto-centering, `camera.{zoom,duration,transitionCurve}`, `cinematic3D`, `maxTiltAngle`, `parallaxStrength`, `multiFocus`, `variantId`).
5. **`focusflow_inherit_scene`**: Copies active elements from `sourceSceneIndex` (defaults to `targetSceneIndex - 1`) into `targetSceneIndex`.
6. **`focusflow_add_route`**: Connects `fromBoxId[.anchor]` -> `toBoxId[.anchor]` with animated Bezier flow (`solid` | `dashed` | `pulse`).
7. **`focusflow_set_variant`**: Upserts a simulation variant (`id`, `name`, `preset`, `elementOverrides`, `pathOverrides`, `activateGlobally`, `sceneIndices`).
8. **`focusflow_inspect_project`**: Returns a compact summary of `meta`, `asset`, element IDs/bounds, `scenes`, and `variants` to prevent ID hallucinations when editing existing projects.
9. **`focusflow_export_html`**: Validates DSL in-process via `@focusflow/dsl` (`validateDSL`) + referential checks and outputs a 0-dependency standalone `.html` bundle with `@focusflow/player`.
10. **`focusflow_export_video`**: Invokes headless Playwright + FFmpeg video rendering (`60fps`, `720p`/`1080p`/`4k`) when `scripts/render-video.mjs` is available via repo checkout or `FOCUSFLOW_RENDER_SCRIPT`.

---

## 5. Phase 4 Few-Shot Workflow & DSL Example

### Recommended MCP Sequence

1. `focusflow_create_project` (`motionProfile: "smooth"`, `backdrop: "obsidian"`)
2. `focusflow_add_box` for each key node (or call `focusflow_inspect_project` if editing an existing project)
3. `focusflow_add_scene` using `focusBoxId` (and `multiFocus` where comparing two nodes simultaneously)
4. `focusflow_inherit_scene` + `focusflow_add_route` + `focusflow_add_callout`
5. `focusflow_set_variant` to add a `failover-drill` or `before-after` scene state
6. `focusflow_export_html` (and optionally `focusflow_export_video`)

### Canonical Phase 4 DSL Snapshot

```json
{
  "meta": {
    "title": "Payment Resilience & Failover Architecture",
    "viewport": { "width": 1920, "height": 1080 },
    "theme": { "mode": "dark", "primaryColor": "#38bdf8", "bg": "#0a0e17" },
    "motionProfile": "cinematic",
    "backdrop": "obsidian",
    "variants": [
      {
        "id": "failover-drill",
        "name": "Primary Region Failover",
        "preset": "failover-drill",
        "elementOverrides": [
          { "elementId": "box-primary-db", "tone": "danger", "effect": "alert-flash", "badge": "OUTAGE" }
        ],
        "pathOverrides": [
          { "pathId": "path-api-primary", "flowMode": "cut", "tone": "danger" }
        ]
      }
    ]
  },
  "asset": { "url": "./assets/arch.png", "width": 1920, "height": 1080 },
  "elements": {
    "boxes": [
      { "id": "box-gateway", "type": "rect", "x": 220, "y": 420, "width": 260, "height": 160, "rx": 14, "ry": 14, "style": { "stroke": "#38bdf8", "strokeWidth": 2, "glow": true } },
      { "id": "box-primary-db", "type": "rect", "x": 980, "y": 420, "width": 260, "height": 160, "rx": 14, "ry": 14, "style": { "stroke": "#a855f7", "strokeWidth": 2, "glow": true } }
    ],
    "paths": [
      { "id": "path-api-primary", "from": "box-gateway.right", "to": "box-primary-db.left", "style": { "stroke": "#38bdf8", "strokeWidth": 2, "mode": "stream", "glow": true } }
    ]
  },
  "scenes": [
    {
      "id": "scene-0",
      "title": "System Overview",
      "camera": { "x": 0, "y": 0, "zoom": 1.0, "duration": 1.2 },
      "activeElements": { "boxes": ["box-gateway", "box-primary-db"], "paths": ["path-api-primary"], "callouts": [] }
    },
    {
      "id": "scene-1",
      "title": "Dual-Viewport Failover Drill",
      "camera": { "x": 0, "y": -3.7, "zoom": 1.5, "duration": 1.4, "transitionCurve": "parabolic" },
      "multiFocus": {
        "enabled": true,
        "layout": "pip-corner",
        "primaryFocus": { "boxId": "box-primary-db", "label": "Primary DB" },
        "secondaryFocus": { "boxId": "box-gateway", "label": "Ingress", "glassBackdropBlurPx": 12 },
        "bridgePathIds": ["path-api-primary"]
      },
      "variantId": "failover-drill",
      "activeElements": { "boxes": ["box-gateway", "box-primary-db"], "paths": ["path-api-primary"], "callouts": [] }
    }
  ]
}
```

---

## 6. Headless CLI Self-Healing Loop

Inside the FocusFlow repository, Agents without MCP access can run the deterministic CLI loop:

```bash
# 1. Static schema + referential check (< 50ms)
node scripts/validate-dsl.mjs path/to/config.json --json

# 2. Bundle offline single-file HTML
node scripts/build-standalone.js path/to/project dist/presentation.html

# 3. Headless 60fps MP4 render
node scripts/render-video.mjs path/to/project -o dist/presentation.mp4 --resolution 1080p --fps 60
```
