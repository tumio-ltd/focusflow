# FocusFlow 开源核心技术文档与算法白皮书索引

> 🌐 **多语言导航**: [English](./README.md) • [简体中文](./README.zh-CN.md)  
> 📖 **目录定位**: 面向开源社区的公开系统架构指南、计算机视觉算法白皮书、音视频管线与开发者参考手册。  
> 🛡️ **开源同步标准**: 随 `scripts/sync-oss.js` 同步分发至公开 GitHub 仓库，严格经过合规审查，仅收录无商业敏感信息的开源核心资产。

---

## 📑 技术文档全景索引

### 一、 0x 核心上手与标准协议 (Getting Started & Core Protocols)

| 文档与规范 | 核心定位与设计范畴 |
| :--- | :--- |
| [**`00_PNPM_SCRIPTS.zh-CN.md`**](./00_PNPM_SCRIPTS.zh-CN.md) | Turborepo 单体多包任务编排指令速查、本地开发服务器启动与 CI 构建脚本。 |
| [**`01_USAGE_GUIDE.zh-CN.md`**](./01_USAGE_GUIDE.zh-CN.md) | Studio 创作工作台实战指南：时间轴时钟控制、镜头视锥调控与分幕演示全流程。 |
| [**`02_ARCHITECTURE_AND_DSL_GUIDE.zh-CN.md`**](./02_ARCHITECTURE_AND_DSL_GUIDE.zh-CN.md) | FocusFlow DSL 核心数据结构、分幕拓扑、相机运动学模型与 JSON Schema 校验。 |
| [**`03_AI_AGENT_AND_MCP_GUIDE.zh-CN.md`**](./03_AI_AGENT_AND_MCP_GUIDE.zh-CN.md) | AI Agent 导演心智模型、Phase 4 MCP V2（10 工具 / `npx` 接入）与无头 CLI 实战指南。 |

---

### 二、 1x 计算机视觉与运动算法 (Computer Vision & Kinematics)

| 文档与规范 | 核心定位与设计范畴 |
| :--- | :--- |
| [**`10_EDGE_SNAPPER_ALGORITHM.zh-CN.md`**](./10_EDGE_SNAPPER_ALGORITHM.zh-CN.md) | Sobel 算子卷积边缘提取、微观像素级智能吸附算法与几何对齐推导。 |
| [**`11_JITTER_ANALYSIS_AND_SOLUTIONS.zh-CN.md`**](./11_JITTER_ANALYSIS_AND_SOLUTIONS.zh-CN.md) | 微小抖动抑制算法、三次贝塞尔运动曲线与仿射变换连续性防掉帧分析。 |
| [**`12_VIEWPORT_AND_ASPECT_RATIO_QNA.zh-CN.md`**](./12_VIEWPORT_AND_ASPECT_RATIO_QNA.zh-CN.md) | 视口几何投影映射、多画幅屏幕比例（16:9 / 4:3 / 21:9）自适应居中与深度答疑。 |

---

### 三、 2x 音频合成、TTS 与 60fps 视频录制 (Audio, TTS & Recording)

| 文档与规范 | 核心定位与设计范畴 |
| :--- | :--- |
| [**`20_AUDIO_PLAYBACK_AND_EXPORT_MATRIX.zh-CN.md`**](./20_AUDIO_PLAYBACK_AND_EXPORT_MATRIX.zh-CN.md) | 双引擎音频仲裁机制（Web Audio API vs HTML5 Audio）与跨平台导出兼容性矩阵。 |
| [**`21_TTS_ARCHITECTURE_AND_TROUBLESHOOTING.zh-CN.md`**](./21_TTS_ARCHITECTURE_AND_TROUBLESHOOTING.zh-CN.md) | 纯前端 Web Speech API 合成器、云端大模型解说连接器与音频故障树排障手册。 |
| [**`22_LOCAL_60FPS_WEBM_RECORDING_PLAN.zh-CN.md`**](./22_LOCAL_60FPS_WEBM_RECORDING_PLAN.zh-CN.md) | 纯前端基于 MediaRecorder 与虚拟时钟的 60fps 零抖动高清 WebM 录制方案。 |
| [**`23_SCENE_VOICEOVER_AND_AUDIO_TRACK_MODELS.zh-CN.md`**](./23_SCENE_VOICEOVER_AND_AUDIO_TRACK_MODELS.zh-CN.md) | 分幕解说旁白、多轨时钟对齐与波形时间轴数据模型规范。 |
| [**`24_AI_VOICEOVER_AND_AUDIO_SYNC_WALKTHROUGH.zh-CN.md`**](./24_AI_VOICEOVER_AND_AUDIO_SYNC_WALKTHROUGH.zh-CN.md) | 旁白生成、波形对齐校准与镜头停留时长自动计算演练教程。 |

---

### 四、 3x 工具栏交互、官方模板与宣发展示管线 (Toolbars & Showcase)

| 文档与规范 | 核心定位与设计范畴 |
| :--- | :--- |
| [**`30_PATH_TOOLBAR_AND_HANDLES_ISSUES.zh-CN.md`**](./30_PATH_TOOLBAR_AND_HANDLES_ISSUES.zh-CN.md) | 动态贝塞尔连线工具栏、控制手柄微交互设计与手势歧义消除策略。 |
| [**`31_TEMPLATE_OPTIMIZATION_SPEC.zh-CN.md`**](./31_TEMPLATE_OPTIMIZATION_SPEC.zh-CN.md) | 内置官方微服务标杆模板调优、图元视觉层次与暗黑设计系统规范。 |
| [**`32_FOCUSFLOW_45S_FEATURE_SHOWCASE_STORYBOARD.zh-CN.md`**](./32_FOCUSFLOW_45S_FEATURE_SHOWCASE_STORYBOARD.zh-CN.md) | 45 秒高能产品特性宣传视频分镜脚本与镜头演播指导。 |
| [**`33_HIGH_QUALITY_CINEMATIC_LOOP_GIF_PLAN.zh-CN.md`**](./33_HIGH_QUALITY_CINEMATIC_LOOP_GIF_PLAN.zh-CN.md) | 电影级连续运镜与贝塞尔流光高质量循环 GIF 动图工程方案（双通道调色板差量算法）。 |
| [**`34_CINEMATIC_LOOP_RECORDING_AND_EXPORT_PIPELINE.zh-CN.md`**](./34_CINEMATIC_LOOP_RECORDING_AND_EXPORT_PIPELINE.zh-CN.md) | 基于 Playwright 无头捕获与 FFmpeg 多通道压制交付的自动化宣传视频录制流水线。 |
