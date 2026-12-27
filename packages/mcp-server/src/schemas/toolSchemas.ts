import { z } from 'zod';

export const MotionProfileSchema = z
  .enum(['classic', 'smooth', 'cinematic'])
  .describe("空间运镜档位: classic(2D正交)、smooth(W-Curve+演播室底框，新建默认)、cinematic(叠加2.5D云台微倾角/视差/景深)");

export const BackdropPresetSchema = z
  .enum(['none', 'obsidian', 'frosted', 'blueprint-dark', 'light-studio'])
  .describe("演播室舞台底框预设: none、obsidian(黑曜石，smooth/cinematic默认)、frosted(磨砂亚克力)、blueprint-dark(暗色工程蓝图)、light-studio(浅色极简画廊底框)");

export const Cinematic3DConfigSchema = z.object({
  enabled: z.boolean().optional().describe("是否显式启用 2.5D 云台倾斜与 Z 轴视差"),
  maxTiltAngle: z.number().min(0).max(6).optional().describe("最大云台倾斜角度 (度, 0 ~ 6, 默认 4.5)"),
  parallaxStrength: z.number().min(0).max(1.5).optional().describe("Z 轴三层视差强度 (0.0 ~ 1.5, 默认 1.0)"),
  enableDoF: z.boolean().optional().describe("是否开启转场中段动态景深虚化"),
  enableSpecularSheen: z.boolean().optional().describe("是否开启随镜头联动的微弱高光扫描")
});

export const MultiFocusRectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive()
});

export const MultiFocusTargetSchema = z.object({
  boxId: z.string().min(1).optional().describe("关联的图元框 ID"),
  rect: MultiFocusRectSchema.optional().describe("自定义像素矩形区域 (未传 boxId 时使用)"),
  label: z.string().optional().describe("视口标签")
});

export const MultiFocusViewportSchema = z.object({
  enabled: z.boolean().describe("是否启用多焦点双视口协同展示"),
  layout: z.enum(['pip-corner', 'split-vertical']).default('pip-corner').describe("双视口布局: pip-corner(画中画，默认) 或 split-vertical(左右分屏)"),
  primaryFocus: MultiFocusTargetSchema.optional().describe("主焦点目标"),
  secondaryFocus: MultiFocusTargetSchema.extend({
    glassBackdropBlurPx: z.number().min(0).max(32).optional().describe("次视口毛玻璃模糊半径 (0 ~ 32px, 默认 12)")
  }).optional().describe("次焦点目标"),
  bridgePathIds: z.array(z.string().min(1)).optional().describe("跨视口联动高亮的连线 ID 列表")
});

export const CreateProjectSchema = z.object({
  title: z.string().min(1).describe("项目工程标题，如 '微服务架构调用链路演播'"),
  imageUrl: z.string().describe("底图资产路径。优先推荐本地相对路径 (如 './assets/arch.png')，或公网 HTTPS 链接"),
  viewportWidth: z.number().int().positive().default(1920).describe("底图固有设计宽度 (原生像素)，默认 1920"),
  viewportHeight: z.number().int().positive().default(1080).describe("底图固有设计高度 (原生像素)，默认 1080"),
  description: z.string().optional().describe("演播项目简短描述"),
  theme: z.enum(['dark', 'light', 'auto']).default('dark').describe("播放器与画布主题风格"),
  motionProfile: MotionProfileSchema.default('smooth'),
  backdrop: BackdropPresetSchema.optional(),
  cinematic3D: z.union([z.boolean(), Cinematic3DConfigSchema]).optional().describe("全局 2.5D/3D 电影质感云台配置")
});

export const AddSceneSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  title: z.string().describe("分镜标题，如 '02 订单服务分布式事务拆解'"),
  focusBoxId: z.string().optional().describe("【推荐】要聚焦的目标框元 ID。传入后将自动计算镜头居中坐标，无需手动填写 camera.x/y"),
  camera: z.object({
    x: z.number().min(-50).max(50).optional().describe("相对底图中心的水平偏移百分比 (-50 ~ 50)。若传 focusBoxId 则自动计算"),
    y: z.number().min(-50).max(50).optional().describe("相对底图中心的垂直偏移百分比 (-50 ~ 50)。若传 focusBoxId 则自动计算"),
    zoom: z.number().min(0.5).max(5.0).default(1.5).describe("特写放大倍率。特写推荐 1.3 ~ 1.8，全景推荐 1.0"),
    duration: z.number().positive().default(1.2).describe("镜头飞行过渡时长 (秒)，推荐 1.2 ~ 1.5"),
    transitionCurve: z.enum(['parabolic', 'linear']).optional().describe("运镜轨迹曲线: parabolic(W-Curve抛物线变焦) 或 linear")
  }).default({ zoom: 1.5, duration: 1.2 }),
  transition: z.enum(['smooth', 'instant', 'linear']).default('smooth').describe("运镜插值缓动曲线"),
  cinematic3D: z.union([z.boolean(), Cinematic3DConfigSchema]).optional().describe("当前幕覆盖全局的 2.5D/3D 配置"),
  maxTiltAngle: z.number().min(0).max(6).optional().describe("当前幕云台最大倾角覆盖 (0 ~ 6 度)"),
  parallaxStrength: z.number().min(0).max(1.5).optional().describe("当前幕 Z 轴视差强度覆盖 (0 ~ 1.5)"),
  multiFocus: MultiFocusViewportSchema.optional().describe("当前幕多焦点协同双视口配置"),
  variantId: z.string().min(1).max(64).optional().describe("当前幕绑定的推演态 ID (如 'failover-drill' 或 'baseline')")
});

export const InheritSceneSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  targetSceneIndex: z.number().int().nonnegative().describe("需要继承图元的目标场景索引 (从 0 开始)"),
  sourceSceneIndex: z.number().int().nonnegative().optional().describe("被继承的来源场景索引。若不传，默认继承 targetSceneIndex - 1")
});

export const THEME_COLOR_VALUES = [
  'accent',
  'warn',
  'green',
  'emerald',
  'rose',
  'pink',
  'amber',
  'cyan',
  'purple'
] as const;

export const ThemeColorSchema = z
  .enum(THEME_COLOR_VALUES)
  .describe("视觉主题高亮风格色调");

export const AddBoxSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  id: z.string().min(1).describe("框元唯一 ID，如 'box-gateway' 或 'box-auth-service'"),
  x: z.number().describe("框元左上角绝对 X 坐标 (基于底图原生像素尺寸)"),
  y: z.number().describe("框元左上角绝对 Y 坐标 (基于底图原生像素尺寸)"),
  width: z.number().positive().describe("框元绝对物理宽度 (像素)"),
  height: z.number().positive().describe("框元绝对物理高度 (像素)"),
  label: z.string().optional().describe("框元标签文本，在未挂载气泡时悬浮显示"),
  sceneIndices: z.array(z.number().int().nonnegative()).default([0]).describe("该框元在哪些场景索引中激活登场，如 [1, 2, 3]"),
  theme: ThemeColorSchema.default('accent').describe("框元高亮边框与微光色调")
});

export const AddCalloutSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  id: z.string().optional().describe("气泡唯一 ID，默认自动生成"),
  targetBoxId: z.string().describe("强绑定的目标框元 ID。必须已在 elements.boxes 中存在"),
  title: z.string().describe("气泡卡片主标题，如 '动态网关与鉴权'"),
  description: z.string().describe("气泡正文详细描述，支持 \\n 换行，如 '全局统一拦截，颁发 JWT Token 并限流熔断'"),
  direction: z.enum([
    'top', 'bottom', 'left', 'right',
    'top-left', 'top-right', 'bottom-left', 'bottom-right'
  ]).default('right').describe("气泡相对目标框元的悬浮挂载方位，推荐 'right' 或 'bottom'"),
  sceneIndex: z.number().int().nonnegative().describe("该气泡在哪一幕场景中激活展示"),
  theme: ThemeColorSchema.optional().describe("气泡卡片视觉风格，默认跟随目标框元")
});

export const AddRouteSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  id: z.string().optional().describe("连线唯一 ID，默认自动生成"),
  fromBoxId: z.string().describe("起始框元 ID。支持携带 8 向物理锚点后缀，如 'box-gateway.right' 或 'box-gateway'"),
  toBoxId: z.string().describe("目标框元 ID。支持携带 8 向物理锚点后缀，如 'box-order.left' 或 'box-order'"),
  label: z.string().optional().describe("连线中间文字标注，如 'gRPC 调用 (10k QPS)'"),
  style: z.enum(['solid', 'dashed', 'pulse']).default('solid').describe("线条线型风格"),
  animated: z.boolean().default(true).describe("是否开启流动光斑粒子动效"),
  sceneIndex: z.number().int().nonnegative().describe("该连线在哪一幕场景中激活显示")
});

export const ExportHtmlSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  outputPath: z.string().optional().describe("输出的目标 HTML 文件绝对或相对路径。若不提供，默认输出至工程 dist/index.html")
});

export const ExportVideoSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  outputPath: z.string().optional().describe("输出的 MP4 视频路径。若不提供，默认输出至工程 dist/showcase.mp4"),
  fps: z.union([z.literal(30), z.literal(60)]).default(60).describe("视频帧率，默认 60FPS"),
  resolution: z.enum(['720p', '1080p', '4k']).default('1080p').describe("导出视频画质分辨率"),
  timeoutSeconds: z.number().int().positive().default(180).describe("渲染最大超时等待时间 (秒)，默认 180 秒")
});

export const SimulationToneSchema = z.enum([
  'neutral',
  'positive',
  'warning',
  'danger',
  'accent',
  'muted'
]);

export const SetVariantSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径"),
  id: z
    .string()
    .min(1)
    .max(64)
    .refine((v) => v !== 'baseline', { message: 'Variant id cannot be reserved "baseline".' })
    .describe("推演态唯一 ID，如 'failover-drill' 或 'after-optimization'"),
  name: z.string().min(1).max(80).describe("推演态显示名称，如 '主节点故障容灾演练态'"),
  preset: z
    .enum(['failover-drill', 'before-after', 'peak-load', 'custom'])
    .optional()
    .describe("推演语义预设"),
  elementOverrides: z
    .array(
      z.object({
        elementId: z.string().min(1).describe("目标图元 ID (box/dot/image)"),
        tone: SimulationToneSchema.optional().describe("语义状态色调"),
        effect: z.enum(['none', 'pulse', 'alert-flash', 'dim']).optional().describe("动画效果"),
        badge: z.string().max(48).optional().describe("角落状态徽章文本 (<= 48 字符)")
      })
    )
    .default([])
    .describe("图元状态覆盖列表"),
  pathOverrides: z
    .array(
      z.object({
        pathId: z.string().min(1).describe("目标连线 ID (elements.paths 中的 id)"),
        flowMode: z.enum(['stream', 'boost', 'cut', 'stalled']).describe("流向动态模式"),
        tone: SimulationToneSchema.optional().describe("连线状态色调")
      })
    )
    .default([])
    .describe("连线状态覆盖列表"),
  activateGlobally: z.boolean().optional().describe("是否同时设为工程级默认 activeVariantId"),
  sceneIndices: z.array(z.number().int().nonnegative()).optional().describe("将该推演态绑定到指定分镜场景索引")
});

export const InspectProjectSchema = z.object({
  projectId: z.string().describe("目标工程 ID 或目录路径")
});
