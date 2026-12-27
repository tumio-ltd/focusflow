/**
 * FocusFlow Standard JSON DSL (Domain Specific Language) Type Definitions
 * Phase 1 (MVP) Specification
 */

export interface FocusFlowDSL {
  $schema?: string;
  meta: {
    title: string;
    viewport: {
      width: number;
      height: number;
      aspectRatio?: '16:9' | '16:10' | '4:3' | '9:16';
    };
    theme?: {
      bg?: string;
      accent?: string;
      warn?: string;
      green?: string;
      amber?: string;
      [key: string]: string | undefined;
    };
    controls?: {
      autoplay?: boolean; // 页面加载后是否默认自动循环播放 (默认 false)
      interval?: number; // 自动轮播每屏停留时长 (毫秒，默认 3800ms)
      showPlayBtn?: boolean; // 是否展示播放/暂停按钮 (默认 true)
      showCounter?: boolean; // 是否展示场景序号指示器如 01/05 (默认 true)
      showProgress?: boolean; // 是否展示顶部进度条 (默认 true)
      showHUDButton?: boolean; // 是否在控制栏展示标定助手按钮 (默认 true)
    };
    branding?: {
      mode: 'OFFICIAL' | 'NONE' | 'CUSTOM';
      custom?: {
        logoUrl?: string;
        brandName?: string;
        websiteUrl?: string;
      };
    };
    motionProfile?: 'classic' | 'smooth' | 'cinematic';
    backdrop?: 'none' | 'obsidian' | 'frosted' | 'blueprint-dark' | 'light-studio';
    cinematic3D?: boolean | {
      enabled?: boolean;
      maxTiltAngle?: number;
      parallaxStrength?: number;
      enableDoF?: boolean;
      enableSpecularSheen?: boolean;
    };
  };
  asset: {
    url: string; // 图像相对路径、绝对路径或 Base64
  };
  elements: {
    boxes: ElementBox[];
    paths: ElementPath[];
    dots?: ElementDot[];
    images?: ElementImage[];
  };
  scenes: SceneStep[];
}

export interface ElementBox {
  id: string;
  type: 'rect' | 'circle' | 'polygon';
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  ry?: number;
  style?: {
    stroke?: string;
    strokeWidth?: number;
    glow?: boolean;
    fill?: string;
    dashLength?: number;
    delay?: number; // explicit draw-in delay (s)
  };
}

export interface ElementPath {
  id: string;
  from?: string; // 格式: "boxId.anchorName", 例如 "box-folio.right"
  to?: string; // 格式: "boxId.anchorName", 例如 "box-postgres.left-top"
  d?: string; // 手动指定的 SVG 路径 (若省略则由引擎自动推导三次贝塞尔)
  style?: {
    stroke?: string;
    strokeWidth?: number;
    mode?: 'draw' | 'stream' | 'pulse'; // 动画模式
    speed?: number;
    flowSpeed?: number;
    glow?: boolean;
    delay?: number; // explicit entrance delay (s)
  };
}

export interface ElementDot {
  id: string;
  cx: number;
  cy: number;
  r?: number;
  style?: {
    fill?: string;
    glow?: boolean;
    pulse?: boolean;
    delay?: number; // explicit entrance delay (s)
  };
}

export interface ElementImage {
  id: string;
  url: string; // 覆盖图片相对路径、绝对路径或 Base64
  x: number; // 在画布绝对逻辑坐标系下的 X
  y: number; // 在画布绝对逻辑坐标系下的 Y
  width: number; // 宽度
  height: number; // 高度
  style?: {
    borderRadius?: number; // 圆角大小 (像素)
    boxShadow?: boolean | string; // 是否启用悬浮立体投影或自定义投影
    animation?:
      | 'fade'
      | 'zoom-fade'
      | 'slide-up'
      | 'cross-fade'
      | 'radial-reveal' // 以 origin 为圆心的径向扩散揭示 (泛洪/扩散)
      | 'wipe-right' // 自左向右擦除揭示 (扫描/滑窗)
      | 'wipe-down' // 自上而下擦除揭示
      | 'shrink-fade' // 由 1.12 倍收缩归位 (腐蚀/吸附咬合)
      | 'grow-fade'; // 由 0.86 倍膨胀归位 (膨胀/扩张)
    origin?: string; // radial-reveal / 缩放变换原点，如 "50% 55%"
    border?: string; // 发光边框
    opacity?: number; // 目标不透明度 (默认 1.0)
    zIndex?: number; // 显式图层层级 (默认由数组索引推导 baseZ = 10 + index)
    delay?: number; // 显式出场延迟 (秒)
    duration?: number; // 显式过渡时长 (秒)
  };
}

export interface CalloutItem {
  id: string;
  targetBoxId?: string;
  position: { left: string; top: string };
  docking?: {
    mode: 'absolute' | 'relative';
    anchor?: 'top' | 'bottom' | 'left' | 'right';
    offset?: { x: number; y: number };
  };
  theme?: 'blue' | 'pink' | 'green' | 'amber' | string;
  title: string;
  desc: string;
  style?: {
    fontSize?: number;
    titleFontSize?: number;
    maxWidth?: number;
    padding?: number | string;
    transformOrigin?: string;
  };
}

export interface SceneStep {
  id: string;
  title: string;
  camera: {
    zoom: number; // 缩放倍率 (1.0 ~ 3.0)
    x: number; // 水平偏移百分比 (-50 ~ 50)
    y: number; // 垂直偏移百分比 (-50 ~ 50)
    duration?: number; // 运镜过渡时长 (秒，默认 1.2s)
    transitionCurve?: 'parabolic' | 'linear';
  };
  cinematic3D?: boolean | {
    enabled?: boolean;
    maxTiltAngle?: number;
    parallaxStrength?: number;
    enableDoF?: boolean;
    enableSpecularSheen?: boolean;
  };
  maxTiltAngle?: number;
  parallaxStrength?: number;
  activeElements: {
    boxes?: string[];
    paths?: string[];
    dots?: string[];
    images?: string[]; // 当前场景激活的覆盖图片 ID 列表
    callouts?: CalloutItem[];
  };
}

export interface PlayerOptions {
  container: string | HTMLElement;
  dsl: FocusFlowDSL;
  initialSceneIndex?: number;
  debug?: boolean;
  autoPlayInterval?: number;
  lang?: 'zh' | 'en' | string;
  onSceneChange?: (sceneIndex: number, scene: SceneStep) => void;
}
