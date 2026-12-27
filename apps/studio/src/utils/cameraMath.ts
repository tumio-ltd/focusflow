import { CameraKinematics } from '@focusflow/player';
import type { DslScene } from '@focusflow/dsl';

export interface CameraConfig {
  zoom: number;
  x: number; // 相对底图中心点的百分比偏移 (-100 ~ 100)
  y: number; // 相对底图中心点的百分比偏移 (-100 ~ 100)
  duration?: number;
}

export interface CursorBoxBounds {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CursorSample {
  timeMs: number;
  canvasX: number;
  canvasY: number;
  velocityPxPerSec: number;
  dwellMs: number;
  isPointerDown?: boolean;
  targetBoxId?: string;
  isOutside?: boolean;
}

export interface CursorTrajectoryCondenseOptions {
  baseWidth: number;
  baseHeight: number;
  boxes?: CursorBoxBounds[];
  minSceneDurationMs?: number;
  titlePrefix?: string;
  /**
   * Keyframe extraction strategy:
   * - 'clicks-only' (default): Only explicit left-clicks become scenes (zero hover/dwell noise).
   * - 'dwell-and-clicks': Clicks plus sustained dwell segments (>= 1000ms).
   */
  mode?: 'clicks-only' | 'dwell-and-clicks';
}

export interface FrustumRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_ASPECT_RATIO = 16 / 9;

/**
 * 解析画幅字符串比例 (如 '16:9' -> 1.777)
 */
export function parseAspectRatio(aspectStr?: string): number {
  if (!aspectStr) return DEFAULT_ASPECT_RATIO;
  switch (aspectStr) {
    case '16:10':
      return 16 / 10;
    case '4:3':
      return 4 / 3;
    case '9:16':
      return 9 / 16;
    case '16:9':
    default:
      return DEFAULT_ASPECT_RATIO;
  }
}

/**
 * 将摄像机参数 (zoom, x, y) 计算转换为在底图物理坐标系中的取景框矩形 (Frustum)
 * 采用 16:9 目标画幅推导，确保设计态虚线安全框与播放态成片视口 100% 几何对齐
 */
export function cameraToFrustumRect(
  camera: CameraConfig,
  naturalWidth: number,
  naturalHeight: number,
  aspectRatio: number = DEFAULT_ASPECT_RATIO,
): FrustumRect {
  const zoom = Math.max(camera.zoom, 0.1);
  const imgAspect = naturalWidth / Math.max(naturalHeight, 1);

  let frameWidth: number;
  let frameHeight: number;

  if (imgAspect >= aspectRatio) {
    // 底图相对目标画幅更宽（或同为 16:9）：以宽度为主维度推导
    frameWidth = naturalWidth / zoom;
    frameHeight = frameWidth / aspectRatio;
  } else {
    // 底图相对目标画幅更高（如 4:3 底图在 16:9 屏幕演播）：以高度为主维度推导
    frameHeight = naturalHeight / zoom;
    frameWidth = frameHeight * aspectRatio;
  }

  // 镜头中心点：与 clampCameraBounds 安全钳位严格对齐
  const clamped = clampCameraBounds(zoom, camera.x || 0, camera.y || 0);
  const centerX = naturalWidth / 2 + (clamped.x / 100) * naturalWidth;
  const centerY = naturalHeight / 2 + (clamped.y / 100) * naturalHeight;

  return {
    x: Math.round(centerX - frameWidth / 2),
    y: Math.round(centerY - frameHeight / 2),
    width: Math.round(frameWidth),
    height: Math.round(frameHeight),
  };
}

/**
 * 将底图物理坐标系中的取景框矩形反解转换为摄像机参数 (zoom, x, y)
 */
export function frustumRectToCamera(
  rect: FrustumRect,
  naturalWidth: number,
  naturalHeight: number,
  aspectRatio: number = DEFAULT_ASPECT_RATIO,
  duration = 1.2,
): CameraConfig {
  const imgAspect = naturalWidth / Math.max(naturalHeight, 1);
  let zoom: number;
  if (imgAspect >= aspectRatio) {
    zoom = Math.max(naturalWidth / Math.max(rect.width, 10), 0.1);
  } else {
    zoom = Math.max(naturalHeight / Math.max(rect.height, 10), 0.1);
  }

  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;

  const x = Math.round(((centerX - naturalWidth / 2) / naturalWidth) * 100 * 10) / 10;
  const y = Math.round(((centerY - naturalHeight / 2) / naturalHeight) * 100 * 10) / 10;
  const clamped = clampCameraBounds(zoom, x, y);

  return {
    zoom: Math.round(zoom * 10) / 10,
    x: clamped.x,
    y: clamped.y,
    duration,
  };
}

/**
 * 依据安全视口约束 |Tx|, |Ty| <= ((Z - 1) / (2 * Z)) * 100% 校验与钳位镜头偏移
 */
export function clampCameraBounds(zoom: number, x: number, y: number): { x: number; y: number } {
  if (zoom <= 1.0) {
    return { x: 0, y: 0 };
  }
  const maxOffset = ((zoom - 1.0) / (2.0 * zoom)) * 100;
  // 留出 15% 视觉缓冲余量提升创作者取景自由度
  const safeLimit = maxOffset * 1.15;
  const clampedX = Math.max(-safeLimit, Math.min(safeLimit, x));
  const clampedY = Math.max(-safeLimit, Math.min(safeLimit, y));
  return {
    x: Math.round(clampedX * 10) / 10,
    y: Math.round(clampedY * 10) / 10,
  };
}

/**
 * 根据当前 InfiniteCanvas 的缩放与平移变换，一键反推捕获当前摄像机视角参数
 */
export function captureCanvasToCamera(
  transform: { scale: number; x: number; y: number },
  containerRect: { width: number; height: number },
  naturalWidth: number,
  naturalHeight: number,
  duration = 1.2,
): CameraConfig {
  // 当前工作台容器中心点在底图物理坐标系中的绝对坐标
  const viewportCenterX = (containerRect.width / 2 - transform.x) / transform.scale;
  const viewportCenterY = (containerRect.height / 2 - transform.y) / transform.scale;

  // 计算基准自适应铺满缩放倍率 (Fit-to-Screen)
  const baseScale = Math.min(
    containerRect.width / naturalWidth,
    containerRect.height / naturalHeight,
  );

  const zoom = Math.max(transform.scale / (baseScale || 1), 1.0);

  // 计算镜头相对于底图中心点的偏移百分比 (x > 0 偏右, y > 0 偏下)
  const x = Math.round(((viewportCenterX - naturalWidth / 2) / naturalWidth) * 100 * 10) / 10;
  const y = Math.round(((viewportCenterY - naturalHeight / 2) / naturalHeight) * 100 * 10) / 10;
  const clamped = clampCameraBounds(zoom, x, y);

  return {
    zoom: Math.round(zoom * 10) / 10,
    x: clamped.x,
    y: clamped.y,
    duration,
  };
}

/**
 * 复用 @focusflow/player CameraKinematics 计算光标自适应缩放 LookAt 目标 ([1.0, 1.5])
 */
export function resolveCursorLookAtCamera(
  sample: Omit<CursorSample, 'timeMs'>,
  boxes: CursorBoxBounds[] = [],
  naturalWidth = 1920,
  naturalHeight = 1080,
): CameraConfig & { targetBoxId?: string } {
  return CameraKinematics.resolveCursorLookAtTarget(sample, boxes, naturalWidth, naturalHeight);
}

/**
 * 将高采样光标轨迹压缩抽稀并反推为符合 @focusflow/dsl 校验规范的离散 DslScene[] 关键帧序列
 */
export function condenseCursorTrajectoryToScenes(
  samples: CursorSample[],
  options: CursorTrajectoryCondenseOptions,
): DslScene[] {
  const baseW = options.baseWidth > 0 ? options.baseWidth : 1920;
  const baseH = options.baseHeight > 0 ? options.baseHeight : 1080;
  const boxes = options.boxes || [];
  const validBoxIds = new Set(boxes.map((b) => b.id));
  const minDurMs = Math.max(800, options.minSceneDurationMs ?? 1500);
  const titlePrefix = (options.titlePrefix || 'Cursor Focus').trim();
  const mode = options.mode ?? 'clicks-only';

  const fallbackOverview = (): DslScene[] => [
    {
      id: 'scene-cursor-01',
      title: `01 Overview`,
      duration: 3000,
      camera: { zoom: 1.0, x: 0, y: 0, duration: 1.2, transitionCurve: 'linear' },
      activeElements: { boxes: [], paths: [], callouts: [] },
    },
  ];

  if (!Array.isArray(samples) || samples.length === 0) {
    return fallbackOverview();
  }

  const sourceSamples =
    mode === 'clicks-only'
      ? samples.filter((s) => !!s.isPointerDown && !s.isOutside)
      : samples.filter((s) => !s.isOutside);

  if (sourceSamples.length === 0) {
    return fallbackOverview();
  }

  interface CandidateSegment {
    startMs: number;
    endMs: number;
    zoom: number;
    x: number;
    y: number;
    targetBoxId?: string;
    hasClick: boolean;
  }

  const segments: CandidateSegment[] = [];

  for (const s of sourceSamples) {
    const cam = resolveCursorLookAtCamera(s, boxes, baseW, baseH);
    const boundedZoom = Math.max(1.0, Math.min(3.0, Math.round(cam.zoom * 100) / 100));
    const boundedX = Math.max(-50, Math.min(50, cam.x));
    const boundedY = Math.max(-50, Math.min(50, cam.y));
    const boxId = cam.targetBoxId && validBoxIds.has(cam.targetBoxId) ? cam.targetBoxId : undefined;
    const hasClick = !!s.isPointerDown;

    const last = segments[segments.length - 1];
    if (!last) {
      segments.push({
        startMs: s.timeMs,
        endMs: s.timeMs + minDurMs,
        zoom: boundedZoom,
        x: boundedX,
        y: boundedY,
        targetBoxId: boxId,
        hasClick,
      });
      continue;
    }

    const sameBox = !!(last.targetBoxId && boxId && last.targetBoxId === boxId);
    const nearFocus =
      !last.targetBoxId &&
      !boxId &&
      Math.hypot(last.x - boundedX, last.y - boundedY) < 6.0;

    if (sameBox || nearFocus) {
      last.endMs = Math.max(last.endMs, s.timeMs + 350);
      last.hasClick = last.hasClick || hasClick;
      if (boundedZoom > last.zoom) {
        last.zoom = boundedZoom;
        last.x = boundedX;
        last.y = boundedY;
      }
      if (!last.targetBoxId && boxId) {
        last.targetBoxId = boxId;
      }
    } else {
      segments.push({
        startMs: s.timeMs,
        endMs: s.timeMs + minDurMs,
        zoom: boundedZoom,
        x: boundedX,
        y: boundedY,
        targetBoxId: boxId,
        hasClick,
      });
    }
  }

  // Strict intent filtering in dwell-and-clicks mode (never keep transient zoom spikes!)
  const filtered =
    mode === 'clicks-only'
      ? segments
      : segments.filter((seg) => seg.hasClick || (!!seg.targetBoxId && seg.endMs - seg.startMs >= 1000));

  const finalSegments = filtered.length > 0 ? filtered : fallbackSegmentsFromFirst(segments);

  function fallbackSegmentsFromFirst(list: CandidateSegment[]): CandidateSegment[] {
    return list.length > 0
      ? [{ ...list[0], zoom: 1.0, x: 0, y: 0, targetBoxId: undefined }]
      : [];
  }

  if (finalSegments.length === 0) {
    return fallbackOverview();
  }

  return finalSegments.map((seg, idx) => {
    const seq = String(idx + 1).padStart(2, '0');
    const prev = idx > 0 ? finalSegments[idx - 1] : null;
    const distNorm = prev ? Math.hypot((seg.x - prev.x) / 100, (seg.y - prev.y) / 100) : 0;
    const next = idx < finalSegments.length - 1 ? finalSegments[idx + 1] : null;
    const spanMs = next ? Math.max(minDurMs, next.startMs - seg.startMs) : Math.max(minDurMs, seg.endMs - seg.startMs);
    const durationMs = Math.max(minDurMs, Math.min(8000, Math.round(spanMs)));
    const label = seg.targetBoxId ? `${seq} ${seg.targetBoxId}` : seg.zoom <= 1.05 ? `${seq} Overview` : `${seq} ${titlePrefix}`;

    return {
      id: `scene-cursor-${seq}`.slice(0, 64),
      title: label.slice(0, 128),
      duration: durationMs,
      camera: {
        zoom: seg.zoom,
        x: seg.x,
        y: seg.y,
        duration: distNorm > 0.35 ? 1.4 : 1.0,
        transitionCurve: distNorm > 0.35 ? 'parabolic' : 'linear',
      },
      activeElements: {
        boxes: seg.targetBoxId ? [seg.targetBoxId] : [],
        paths: [],
        callouts: [],
      },
    };
  });
}
