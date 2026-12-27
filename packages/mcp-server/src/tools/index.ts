import { ProjectStore } from '../state/projectStore.js';
import {
  CreateProjectSchema,
  AddSceneSchema,
  InheritSceneSchema,
  AddBoxSchema,
  AddCalloutSchema,
  AddRouteSchema,
  ExportHtmlSchema,
  ExportVideoSchema,
  SetVariantSchema,
  InspectProjectSchema,
  THEME_COLOR_VALUES
} from '../schemas/toolSchemas.js';
import {
  handleCreateProject,
  handleInspectProject,
  handleSetVariant
} from './projectTools.js';
import { handleAddScene, handleInheritScene } from './sceneTools.js';
import { handleAddBox, handleAddCallout, handleAddRoute } from './elementTools.js';
import { handleExportHtml, handleExportVideo } from './exportTools.js';

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
}

export const TOOLS_LIST: ToolDefinition[] = [
  {
    name: 'focusflow_create_project',
    description: '创建一个全新的 FocusFlow 演播工程。初始化画布标称视口、绑定底图绝对分辨率，并自动创建默认的第 0 幕（全局总览场景，Camera x=0, y=0, zoom=1.0）。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: "项目工程标题，如 '微服务架构调用链路演播'" },
        imageUrl: { type: 'string', description: "底图资产路径。优先推荐本地相对路径 (如 './assets/arch.png')，或公网 HTTPS 链接" },
        viewportWidth: { type: 'number', description: '底图固有设计宽度 (原生像素)，默认 1920', default: 1920 },
        viewportHeight: { type: 'number', description: '底图固有设计高度 (原生像素)，默认 1080', default: 1080 },
        description: { type: 'string', description: '演播项目简短描述' },
        theme: { type: 'string', enum: ['dark', 'light', 'auto'], description: '播放器与画布主题风格', default: 'dark' },
        motionProfile: {
          type: 'string',
          enum: ['classic', 'smooth', 'cinematic'],
          description: '空间运镜档位: classic / smooth(推荐默认) / cinematic(2.5D/3D电影运镜)',
          default: 'smooth'
        },
        backdrop: {
          type: 'string',
          enum: ['none', 'obsidian', 'frosted', 'blueprint-dark', 'light-studio'],
          description: '演播室舞台底框预设'
        },
        cinematic3D: {
          description: '全局 2.5D/3D 云台与视差配置 (boolean 或对象 { enabled, maxTiltAngle, parallaxStrength, enableDoF, enableSpecularSheen })'
        }
      },
      required: ['title', 'imageUrl']
    }
  },
  {
    name: 'focusflow_add_scene',
    description: '在项目中追加一幕新的运镜分镜。支持直接输入镜头百分比坐标；或更推荐直接传入 focusBoxId，由系统自动基于目标框元的几何中心推导 camera.x 与 camera.y。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        title: { type: 'string', description: "分镜标题，如 '02 订单服务分布式事务拆解'" },
        focusBoxId: { type: 'string', description: '【推荐】要聚焦的目标框元 ID。传入后将自动计算镜头居中坐标，无需手动填写 camera.x/y' },
        camera: {
          type: 'object',
          properties: {
            x: { type: 'number', description: '相对底图中心的水平偏移百分比 (-50 ~ 50)' },
            y: { type: 'number', description: '相对底图中心的垂直偏移百分比 (-50 ~ 50)' },
            zoom: { type: 'number', description: '特写放大倍率。特写推荐 1.3 ~ 1.8，全景推荐 1.0', default: 1.5 },
            duration: { type: 'number', description: '镜头飞行过渡时长 (秒)，推荐 1.2 ~ 1.5', default: 1.2 },
            transitionCurve: { type: 'string', enum: ['parabolic', 'linear'], description: '运镜轨迹曲线 (parabolic W-Curve 或 linear)' }
          }
        },
        transition: { type: 'string', enum: ['smooth', 'instant', 'linear'], description: '运镜插值缓动曲线', default: 'smooth' },
        cinematic3D: { description: '当前幕 2.5D/3D 配置覆盖 (boolean 或对象)' },
        maxTiltAngle: { type: 'number', description: '当前幕最大云台倾角覆盖 (0 ~ 6 度)' },
        parallaxStrength: { type: 'number', description: '当前幕 Z 轴视差强度覆盖 (0 ~ 1.5)' },
        multiFocus: {
          type: 'object',
          description: '多焦点协同双视口配置 ({ enabled, layout: "pip-corner" | "split-vertical", primaryFocus, secondaryFocus, bridgePathIds })'
        },
        variantId: { type: 'string', description: '当前幕绑定的推演态 ID (如 failover-drill 或 baseline)' }
      },
      required: ['projectId', 'title']
    }
  },
  {
    name: 'focusflow_inherit_scene',
    description: '使指定的目标场景一键继承来源场景（默认上一场景）的所有激活图元（框元、连线、引导气泡等），实现电影分镜的“渐进式累加点亮”。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        targetSceneIndex: { type: 'number', description: '需要继承图元的目标场景索引 (从 0 开始)' },
        sourceSceneIndex: { type: 'number', description: '被继承的来源场景索引。若不传，默认继承 targetSceneIndex - 1' }
      },
      required: ['projectId', 'targetSceneIndex']
    }
  },
  {
    name: 'focusflow_add_box',
    description: '向全局演员库注册一个高亮框元（Box），并将其绑定到指定的一幕或多幕分镜的登场列表中。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        id: { type: 'string', description: "框元唯一 ID，如 'box-gateway'" },
        x: { type: 'number', description: '框元左上角绝对 X 坐标 (基于底图原生像素尺寸)' },
        y: { type: 'number', description: '框元左上角绝对 Y 坐标 (基于底图原生像素尺寸)' },
        width: { type: 'number', description: '框元绝对物理宽度 (像素)' },
        height: { type: 'number', description: '框元绝对物理高度 (像素)' },
        label: { type: 'string', description: '框元标签文本，在未挂载气泡时悬浮显示' },
        sceneIndices: { type: 'array', items: { type: 'number' }, description: '该框元在哪些场景索引中激活登场，如 [1, 2, 3]', default: [0] },
        theme: { type: 'string', enum: [...THEME_COLOR_VALUES], description: '框元高亮边框与微光色调', default: 'accent' }
      },
      required: ['projectId', 'id', 'x', 'y', 'width', 'height']
    }
  },
  {
    name: 'focusflow_add_callout',
    description: '在指定的目标框元旁挂载结构化解说气泡卡片。气泡与框元通过流光虚线强力吸附跟随，充当分镜的讲解员。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        id: { type: 'string', description: '气泡唯一 ID，默认自动生成' },
        targetBoxId: { type: 'string', description: '强绑定的目标框元 ID。必须已在 elements.boxes 中存在' },
        title: { type: 'string', description: "气泡卡片主标题，如 '动态网关与鉴权'" },
        description: { type: 'string', description: '气泡正文详细描述，支持 \\n 换行' },
        direction: {
          type: 'string',
          enum: ['top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
          description: "气泡相对目标框元的悬浮挂载方位，推荐 'right' 或 'bottom'",
          default: 'right'
        },
        sceneIndex: { type: 'number', description: '该气泡在哪一幕场景中激活展示' },
        theme: { type: 'string', enum: [...THEME_COLOR_VALUES], description: '气泡卡片视觉风格' }
      },
      required: ['projectId', 'targetBoxId', 'title', 'description', 'sceneIndex']
    }
  },
  {
    name: 'focusflow_add_route',
    description: '在两个服务框元之间建立平滑三次贝塞尔流动连线，并支持流动粒子动效与 8 向物理锚点后缀。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        id: { type: 'string', description: '连线唯一 ID，默认自动生成' },
        fromBoxId: { type: 'string', description: "起始框元 ID。支持携带 8 向物理锚点后缀，如 'box-gateway.right'" },
        toBoxId: { type: 'string', description: "目标框元 ID。支持携带 8 向物理锚点后缀，如 'box-order.left'" },
        label: { type: 'string', description: '连线中间文字标注' },
        style: { type: 'string', enum: ['solid', 'dashed', 'pulse'], description: '线条线型风格', default: 'solid' },
        animated: { type: 'boolean', description: '是否开启流动光斑粒子动效', default: true },
        sceneIndex: { type: 'number', description: '该连线在哪一幕场景中激活显示' }
      },
      required: ['projectId', 'fromBoxId', 'toBoxId', 'sceneIndex']
    }
  },
  {
    name: 'focusflow_export_html',
    description: '调用 FocusFlow 单文件打包引擎，在执行极速静态语法与引用校验后，输出 100% 离线自包含的单文件 .html（内嵌 28KB IIFE 播放器与 Base64 资产，双击即播）。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        outputPath: { type: 'string', description: '输出的目标 HTML 文件绝对或相对路径。若不提供，默认输出至工程 dist/index.html' }
      },
      required: ['projectId']
    }
  },
  {
    name: 'focusflow_export_video',
    description: '调用无头渲染管线，启动 Playwright 无头浏览器与 FFmpeg 硬件编码，将演播项目逐帧录制为专业级 60FPS MP4 视频。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        outputPath: { type: 'string', description: '输出的 MP4 视频路径。若不提供，默认输出至工程 dist/showcase.mp4' },
        fps: { type: 'number', enum: [30, 60], description: '视频帧率，默认 60FPS', default: 60 },
        resolution: { type: 'string', enum: ['720p', '1080p', '4k'], description: '导出视频画质分辨率', default: '1080p' },
        timeoutSeconds: { type: 'number', description: '渲染最大超时等待时间 (秒)，默认 180 秒', default: 180 }
      },
      required: ['projectId']
    }
  },
  {
    name: 'focusflow_set_variant',
    description: '配置或更新项目的双态/多情景动态推演态（variants），可覆盖指定图元的高亮色调/动效/角标及连线流态（stream/boost/cut/stalled），并绑定到全局或指定分镜。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' },
        id: { type: 'string', description: "推演态唯一 ID，如 'failover-drill' 或 'after-optimization'" },
        name: { type: 'string', description: "推演态显示名称，如 '容灾故障演练态'" },
        preset: {
          type: 'string',
          enum: ['failover-drill', 'before-after', 'peak-load', 'custom'],
          description: '推演语义预设'
        },
        elementOverrides: {
          type: 'array',
          description: '图元覆盖列表 ({ elementId, tone, effect, badge })'
        },
        pathOverrides: {
          type: 'array',
          description: '连线覆盖列表 ({ pathId, flowMode, tone })'
        },
        activateGlobally: { type: 'boolean', description: '是否设为默认 activeVariantId' },
        sceneIndices: {
          type: 'array',
          items: { type: 'number' },
          description: '将该推演态绑定到指定分镜索引'
        }
      },
      required: ['projectId', 'id', 'name']
    }
  },
  {
    name: 'focusflow_inspect_project',
    description: '读取既有工程的结构化轻量摘要（meta、底图尺寸、所有 box/path/dot/image 的 ID 与坐标、分镜列表及推演态 variants），避免连续编辑时 ID 幻觉。',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '目标工程 ID 或目录路径' }
      },
      required: ['projectId']
    }
  }
];

export async function dispatchToolCall(
  store: ProjectStore,
  name: string,
  args: Record<string, any>
): Promise<any> {
  switch (name) {
    case 'focusflow_create_project': {
      const parsed = CreateProjectSchema.parse(args);
      return handleCreateProject(store, parsed);
    }
    case 'focusflow_add_scene': {
      const parsed = AddSceneSchema.parse(args);
      return handleAddScene(store, parsed);
    }
    case 'focusflow_inherit_scene': {
      const parsed = InheritSceneSchema.parse(args);
      return handleInheritScene(store, parsed);
    }
    case 'focusflow_add_box': {
      const parsed = AddBoxSchema.parse(args);
      return handleAddBox(store, parsed);
    }
    case 'focusflow_add_callout': {
      const parsed = AddCalloutSchema.parse(args);
      return handleAddCallout(store, parsed);
    }
    case 'focusflow_add_route': {
      const parsed = AddRouteSchema.parse(args);
      return handleAddRoute(store, parsed);
    }
    case 'focusflow_export_html': {
      const parsed = ExportHtmlSchema.parse(args);
      return await handleExportHtml(store, parsed);
    }
    case 'focusflow_export_video': {
      const parsed = ExportVideoSchema.parse(args);
      return await handleExportVideo(store, parsed);
    }
    case 'focusflow_set_variant': {
      const parsed = SetVariantSchema.parse(args);
      return handleSetVariant(store, parsed);
    }
    case 'focusflow_inspect_project': {
      const parsed = InspectProjectSchema.parse(args);
      return handleInspectProject(store, parsed);
    }
    default:
      throw new Error(`Unknown tool name: "${name}"`);
  }
}
