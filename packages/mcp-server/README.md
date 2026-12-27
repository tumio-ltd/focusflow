# @focusflow/mcp-server

Official Model Context Protocol (MCP) server (`v2.0.0`) for FocusFlow Phase 4 spatial presentations, dual-state simulation authoring, and standalone offline HTML / video export.

## Overview

`@focusflow/mcp-server` lets AI Agents (Claude Desktop, Cursor, Antigravity CLI, etc.) author, inspect, and export FocusFlow spatial diagram presentations over stdio JSON-RPC 2.0. Standalone HTML export runs completely in-process with `@focusflow/dsl` and `@focusflow/player` — no FocusFlow monorepo checkout required.

---

## Quick Start (`npx`)

### 1. Claude Desktop

Add to `claude_desktop_config.json`:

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

### 2. Cursor IDE

Create `.cursor/mcp.json` in your workspace root:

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

### 3. Antigravity CLI / Gemini

```json
{
  "name": "focusflow",
  "command": "npx",
  "args": ["-y", "@focusflow/mcp-server"],
  "transport": "stdio"
}
```

> **Local Monorepo Source Usage**: Inside a cloned FocusFlow repository, you can also invoke `node ./packages/mcp-server/bin/focusflow-mcp.js` after running `pnpm --filter @focusflow/mcp-server build`.

---

## 10 Supported MCP Tools

1. **`focusflow_create_project`**: Initialize a project workspace, viewport, and Scene 0 with optional Phase 4 `motionProfile` (`classic` | `smooth` | `cinematic`), `backdrop` (`none` | `obsidian` | `frosted` | `blueprint-dark`), and `cinematic3D`.
2. **`focusflow_add_scene`**: Append a scene with `focusBoxId` auto-centering, optional `camera.transitionCurve` (`parabolic` | `linear`), `cinematic3D` overrides, `multiFocus` dual-viewport (`pip-corner` | `split-vertical`), and `variantId`.
3. **`focusflow_inherit_scene`**: Copy active elements from a prior scene for progressive disclosure.
4. **`focusflow_add_box`**: Register a highlighted box and bind it to scene indices using aligned theme tokens (`accent`, `warn`, `green`, `emerald`, `rose`, `pink`, `amber`, `cyan`, `purple`).
5. **`focusflow_add_callout`**: Mount an adaptive leader-line callout card to an existing box.
6. **`focusflow_add_route`**: Connect two boxes (`fromBoxId.anchor` -> `toBoxId.anchor`) with animated Bezier flow paths.
7. **`focusflow_set_variant`**: Upsert a dual-state simulation variant (`failover-drill`, `before-after`, `peak-load`, `custom`) with element and path overrides.
8. **`focusflow_inspect_project`**: Return a compact structural summary of project metadata, elements, scenes, and variants.
9. **`focusflow_export_html`**: Validate DSL in-process and emit a 100% self-contained offline `.html` file (works outside the FocusFlow repo).
10. **`focusflow_export_video`**: Invoke headless Playwright + FFmpeg video rendering (`scripts/render-video.mjs` inside a FocusFlow workspace or via `FOCUSFLOW_RENDER_SCRIPT`).

---

## Environment Variables

- `FOCUSFLOW_PROJECTS_DIR`: Override default project storage root (`<cwd>/.focusflow/projects`).
- `FOCUSFLOW_REPO_ROOT`: Optional path to a FocusFlow monorepo checkout when calling `focusflow_export_video` from an external workspace.
- `FOCUSFLOW_RENDER_SCRIPT`: Optional direct path to `render-video.mjs`.
- `FOCUSFLOW_LOG_LEVEL`: `debug` | `info` | `warn` | `error` (always written to `stderr`).
