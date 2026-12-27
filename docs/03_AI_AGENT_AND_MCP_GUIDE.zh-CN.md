# FocusFlow AI Agent 与 MCP Server 实战指南 (V2)

> 🌐 **多语言导航**: [English](./03_AI_AGENT_AND_MCP_GUIDE.md) • [简体中文](./03_AI_AGENT_AND_MCP_GUIDE.zh-CN.md)  
> **适用对象**：通过 `@focusflow/mcp-server` 或 FocusFlow JSON DSL 自动编排 Phase 4 空间运镜演示的 AI 智能体（Claude Code、Cursor、Antigravity 等）与开发者。

---

## 目录 (Table of Contents)

- [1. 演播架构导演心智模型](#1-演播架构导演心智模型)
- [2. Phase 4 DSL 扩展能力与配色代币](#2-phase-4-dsl-扩展能力与配色代币)
- [3. `@focusflow/mcp-server` 快速接入 (`npx`)](#3-focusflowmcp-server-快速接入-npx)
- [4. 10 大 MCP Tools 全量参考](#4-10-大-mcp-tools-全量参考)
- [5. Phase 4 编排工作流与标准 DSL 示例](#5-phase-4-编排工作流与标准-dsl-示例)
- [6. 无头 CLI 自愈闭环](#6-无头-cli-自愈闭环)

---

## 1. 演播架构导演心智模型

使用 FocusFlow 时，请将自己定位为 **演播架构导演 (Presentation Director)**，而非静态绘图工具：

1. **渐进式披露 (Progressive Disclosure)**：禁止在开场一次性点亮全图。先展示全景总览（Scene 0，`zoom: 1.0`），再按业务链路分幕聚焦特写（Scene 1 ➔ Scene 2 ➔ Scene N）。
2. **全局演员库与分镜登场表解耦**：
   - `dsl.elements`：定义所有 `boxes`、`paths`、`dots`、`images` 的全局资产池（原生像素坐标）。
   - `dsl.scenes[i].activeElements`：控制第 `i` 幕点亮的实体；配合 `focusflow_inherit_scene` 实现逐幕累加揭示。
3. **相对中心百分比摄像机坐标 (`-50 ~ +50`)**：
   - `camera.x`、`camera.y` 是相对底图中心 `(0, 0)` 的百分比偏移量。
   - 若目标框中心为 $(X_{mid}, Y_{mid})$、底图宽高为 $(W, H)$：
     - `camera.x = ((X_mid - W / 2) / W) * 100`
     - `camera.y = ((Y_mid - H / 2) / H) * 100`
   - 推荐在 `focusflow_add_scene` 中直接传 `focusBoxId` 自动推导居中坐标；特写 `zoom` 建议 `1.3 ~ 1.8`，过渡 `duration` 建议 `1.2 ~ 1.5` 秒。
4. **显式 8 向物理锚点**：连线支持 `.left`、`.right`、`.top`、`.bottom`、`.left-top` 等后缀，如 `"box-gateway.right"` ➔ `"box-order.left"`。
5. **底图资产三级优先级**：
   - **Tier 1（CLI/MCP 首选）**：相对路径（`./assets/arch.png`），在 `focusflow_export_html` 时自动内嵌为 Base64。
   - **Tier 2**：公网 `https://` URL。
   - **Tier 3**：仅对 `< 300 KB` 小图标使用 Base64 Data URI，严禁在 JSON 中直接输出大图 Base64。

---

## 2. Phase 4 DSL 扩展能力与配色代币

所有新创作工程建议遵循 [02_ARCHITECTURE_AND_DSL_GUIDE.zh-CN.md](./02_ARCHITECTURE_AND_DSL_GUIDE.zh-CN.md) 第 5 节 Phase 4 契约：

### 2.1 全局运镜与演播室底框 (`meta`)

| 字段 | 可选值 | MCP V2 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| **`motionProfile`** | `'classic' \| 'smooth' \| 'cinematic'` | `'smooth'` | `classic`（2D 直线）、`smooth`（防眩晕 W-Curve + 演播室底框）、`cinematic`（叠加 2.5D 云台倾斜、Z 轴视差与景深） |
| **`backdrop`** | `'none' \| 'obsidian' \| 'frosted' \| 'blueprint-dark'` | `smooth`/`cinematic` 默认 `'obsidian'` | Layer -1 舞台底框（`blueprint-dark` 可将白底架构图反色为深蓝工程蓝图） |
| **`cinematic3D`** | `boolean \| { enabled?, maxTiltAngle?, parallaxStrength?, enableDoF?, enableSpecularSheen? }` | `cinematic` 模式自动启用 | `maxTiltAngle` 范围 `0..6` 度（默认 `4.5`），`parallaxStrength` 范围 `0..1.5` |
| **`variants` / `activeVariantId`** | `StateVariant[]` | 基准态 | 多情景/双态动态推演配置（`failover-drill`、`before-after`、`peak-load`、`custom`） |

### 2.2 单幕 Phase 4 扩展 (`scenes[i]`)

- **`camera.transitionCurve`**：`'parabolic' | 'linear'`（显式指定或覆盖 W-Curve 轨迹）。
- **`multiFocus`**：液态双焦点协同视口（`layout` 默认 `'pip-corner'` 或 `'split-vertical'`、`primaryFocus`、`secondaryFocus`、`bridgePathIds`、`glassBackdropBlurPx` `0..32`）。
- **`variantId`**：为该分镜绑定推演态（如 `'failover-drill'` 或 `'baseline'`）。

### 2.3 对齐的调色板代币 (`ThemeColorSchema`)

以下代币已在文档、Skill 与 MCP Server Zod 校验器中完全对齐：

| 代币 | HEX | 推荐语义 |
| :--- | :--- | :--- |
| `accent` | `#38bdf8` | 核心高亮、主流量入口 |
| `cyan` | `#06b6d4` | API 网关、路由层 |
| `emerald` / `green` | `#34d399` | 健康微服务、缓存 Redis |
| `amber` | `#fbbf24` | Kafka / RocketMQ 消息队列、异步缓冲 |
| `rose` / `warn` | `#f43f5e` | 熔断器、安全校验、异常告警 |
| `purple` | `#a855f7` | 数据库、分布式事务 |
| `pink` | `#ec4899` | AI 推理节点、可观测监控 |

---

## 3. `@focusflow/mcp-server` 快速接入 (`npx`)

`@focusflow/mcp-server` 严格遵循 stdio JSON-RPC 2.0（所有日志均输出到 `stderr`），且可在任意外部工作目录脱离 FocusFlow 仓库直接完成单文件 HTML 导出。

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

> 若在 FocusFlow 源码仓库内本地开发调试，也可运行 `node ./packages/mcp-server/bin/focusflow-mcp.js`。可选环境变量：`FOCUSFLOW_PROJECTS_DIR`（自定义工程输出根目录）、`FOCUSFLOW_REPO_ROOT`（在外部目录调用视频渲染时指向仓库根目录）。

---

## 4. 10 大 MCP Tools 全量参考

1. **`focusflow_create_project`**：初始化工程与第 0 幕；支持 `motionProfile`、`backdrop`、`cinematic3D`。
2. **`focusflow_add_box`**：按原生像素坐标注册高亮框并绑定 `sceneIndices` 与对齐后的 `theme`。
3. **`focusflow_add_callout`**：在指定 `targetBoxId` 上挂载解说气泡，自动计算百分比相对锚定位置。
4. **`focusflow_add_scene`**：追加分镜；支持 `focusBoxId` 自动居中、`camera.transitionCurve`、`cinematic3D` 覆盖、`multiFocus` 双视口与 `variantId`。
5. **`focusflow_inherit_scene`**：继承上一幕（或指定幕）的激活图元，实现渐进叠加揭示。
6. **`focusflow_add_route`**：建立支持 8 向锚点与粒子动效的贝塞尔连线（`solid` | `dashed` | `pulse`）。
7. **`focusflow_set_variant`**：配置/更新双态推演 `variants`（图元色调/动效/角标覆盖及连线 `stream`/`boost`/`cut`/`stalled` 覆盖）并绑定到全局或分镜。
8. **`focusflow_inspect_project`**：返回工程轻量结构摘要（`meta`、图元 ID/坐标、分镜、`variants`），消除连续编辑时的 ID 幻觉。
9. **`focusflow_export_html`**：进程内调用 `@focusflow/dsl` (`validateDSL`) 与引用校验，基于 `@focusflow/player` 直接封装零依赖离线 `.html`（不依赖仓库根目录）。
10. **`focusflow_export_video`**：在仓库内或配置 `FOCUSFLOW_RENDER_SCRIPT` 时触发 Playwright + FFmpeg 无头 60FPS MP4 渲染。

---

## 5. Phase 4 编排工作流与标准 DSL 示例

### 推荐 Tool 调用序列

1. `focusflow_create_project`（`motionProfile: "smooth"`, `backdrop: "obsidian"`）
2. `focusflow_add_box` 注册各核心节点（续编已有工程先调 `focusflow_inspect_project`）
3. `focusflow_add_scene` 编排分镜（传 `focusBoxId`，必要时配 `multiFocus`）
4. `focusflow_inherit_scene` + `focusflow_add_route` + `focusflow_add_callout`
5. `focusflow_set_variant` 声明 `failover-drill` 或 `before-after` 推演态
6. `focusflow_export_html`（及按需 `focusflow_export_video`）

### Phase 4 DSL 最小合法样例

```json
{
  "meta": {
    "title": "支付系统容灾切换演练",
    "viewport": { "width": 1920, "height": 1080 },
    "theme": { "mode": "dark", "primaryColor": "#38bdf8", "bg": "#0a0e17" },
    "motionProfile": "cinematic",
    "backdrop": "obsidian",
    "variants": [
      {
        "id": "failover-drill",
        "name": "主库熔断演练态",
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
      "title": "系统全局总览",
      "camera": { "x": 0, "y": 0, "zoom": 1.0, "duration": 1.2 },
      "activeElements": { "boxes": ["box-gateway", "box-primary-db"], "paths": ["path-api-primary"], "callouts": [] }
    },
    {
      "id": "scene-1",
      "title": "双视口主库熔断推演",
      "camera": { "x": 0, "y": -3.7, "zoom": 1.5, "duration": 1.4, "transitionCurve": "parabolic" },
      "multiFocus": {
        "enabled": true,
        "layout": "pip-corner",
        "primaryFocus": { "boxId": "box-primary-db", "label": "主库节点" },
        "secondaryFocus": { "boxId": "box-gateway", "label": "入口网关", "glassBackdropBlurPx": 12 },
        "bridgePathIds": ["path-api-primary"]
      },
      "variantId": "failover-drill",
      "activeElements": { "boxes": ["box-gateway", "box-primary-db"], "paths": ["path-api-primary"], "callouts": [] }
    }
  ]
}
```

---

## 6. 无头 CLI 自愈闭环

在仓库本地且未接入 MCP 时，Agent 可直接调用无头脚本流水线：

```bash
# 1. 静态语法与引用校验 (< 50ms)
node scripts/validate-dsl.mjs path/to/config.json --json

# 2. 打包零依赖离线单文件 HTML
node scripts/build-standalone.js path/to/project dist/presentation.html

# 3. 无头录制 60fps MP4 视频
node scripts/render-video.mjs path/to/project -o dist/presentation.mp4 --resolution 1080p --fps 60
```
