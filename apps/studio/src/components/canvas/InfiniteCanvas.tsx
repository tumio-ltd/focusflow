import React, { ReactNode, useEffect, useRef, createContext, useContext } from 'react';
import { Hand, Compass, MousePointerClick, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useCanvasGesture } from '@/hooks/useCanvasGesture';
import { ZoomControls } from './ZoomControls';
import { LaserCrosshairOverlay } from './LaserCrosshairOverlay';
import { cameraToFrustumRect, parseAspectRatio, type CameraConfig } from '@/utils/cameraMath';
import { CursorTrackingManager } from '@/utils/cursorTrackingManager';
import { resolveBackdropAccent, resolveBackdropPreset } from '@focusflow/player';
import { useEditorStore, useProjectStore } from '@/stores';

export interface CanvasContextValue {
  scale: number;
  x: number;
  y: number;
  containerWidth?: number;
  containerHeight?: number;
}

export const CanvasContext = createContext<CanvasContextValue>({
  scale: 1.0,
  x: 0,
  y: 0,
  containerWidth: 1920,
  containerHeight: 1080,
});
export const useCanvasTransform = () => useContext(CanvasContext);
export const useCanvasScale = () => useContext(CanvasContext).scale;

export interface InfiniteCanvasProps {
  children?: ReactNode;
  contentWidth?: number;
  contentHeight?: number;
  className?: string;
  camera?: CameraConfig;
  isPlaying?: boolean;
  onTransformChange?: (
    transform: { scale: number; x: number; y: number },
    containerRect: { width: number; height: number },
  ) => void;
}

export function InfiniteCanvas({
  children,
  contentWidth = 1920,
  contentHeight = 1080,
  className = '',
  camera,
  isPlaying = false,
  onTransformChange,
}: InfiniteCanvasProps) {
  const {
    containerRef,
    transform,
    zoomTo,
    fitToScreen,
    resetZoom100,
    flyToCamera,
    isPanning,
    isSpacePressed,
    isTransforming,
    pointerHandlers,
  } = useCanvasGesture({
    contentWidth,
    contentHeight,
    onTransformChange,
  });

  const [containerSize, setContainerSize] = React.useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      setContainerSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { t } = useTranslation();
  const focusCameraVersion = useEditorStore((s) => s.focusCameraVersion);
  const isCursorAutoZoomActive = useEditorStore((s) => s.isCursorAutoZoomActive);
  const cursorLiveCamera = useEditorStore((s) => s.cursorLiveCamera);
  const setCursorAutoZoomActive = useEditorStore((s) => s.setCursorAutoZoomActive);
  const setCursorLiveCamera = useEditorStore((s) => s.setCursorLiveCamera);
  const setActiveSceneIndex = useEditorStore((s) => s.setActiveSceneIndex);

  const cursorTrackerRef = useRef<CursorTrackingManager | null>(null);
  const [cursorClickCount, setCursorClickCount] = React.useState(0);
  const transformRef = useRef(transform);
  transformRef.current = transform;
  const flyToCameraRef = useRef(flyToCamera);
  flyToCameraRef.current = flyToCamera;

  // Switching to manual scene playback cleanly disables Cursor Auto-Zoom
  useEffect(() => {
    if (isPlaying && isCursorAutoZoomActive) {
      setCursorAutoZoomActive(false);
    }
  }, [isPlaying, isCursorAutoZoomActive, setCursorAutoZoomActive]);

  // 当处于播放态时，随着场景切换自动协同平滑运镜飞向当前场景摄像机
  useEffect(() => {
    if (isPlaying && camera) {
      flyToCamera(camera);
    }
  }, [isPlaying, camera?.zoom, camera?.x, camera?.y, camera?.duration, flyToCamera]);

  // 当外部双击场景或触发“镜头对齐”命令时，平滑运镜飞向当前场景摄像机
  useEffect(() => {
    if (focusCameraVersion > 0 && camera) {
      flyToCamera(camera);
    }
  }, [focusCameraVersion, camera, flyToCamera]);

  const dsl = useProjectStore((s) => s.dsl);
  const batchSetScenes = useProjectStore((s) => s.batchSetScenes);

  // Cursor-Driven Auto-Zoom live capture & spring LookAt loop (ISSUE-16 Pillar 6)
  useEffect(() => {
    if (!isCursorAutoZoomActive || isPlaying) {
      cursorTrackerRef.current?.stop();
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const tracker = cursorTrackerRef.current || new CursorTrackingManager();
    cursorTrackerRef.current = tracker;
    tracker.start(contentWidth, contentHeight, dsl.elements?.boxes || []);
    setCursorClickCount(0);

    let lastClientX = -1;
    let lastClientY = -1;

    const toCanvasPoint = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      const curT = transformRef.current;
      const safeScale = curT.scale > 0 ? curT.scale : 1;
      const canvasX = (clientX - rect.left - curT.x) / safeScale;
      const canvasY = (clientY - rect.top - curT.y) / safeScale;
      const isOutside =
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom;
      return { canvasX, canvasY, isOutside };
    };

    const handleMove = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest?.('[data-testid="cursor-auto-zoom-hud"], [data-testid="zoom-controls-capsule"]')) {
        return;
      }
      // Block transform-induced coordinate drift feedback loop when pointer is stationary on screen
      if (lastClientX >= 0 && Math.hypot(e.clientX - lastClientX, e.clientY - lastClientY) < 2) {
        return;
      }
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      const pt = toCanvasPoint(e.clientX, e.clientY);
      tracker.recordPointerMove(pt.canvasX, pt.canvasY, performance.now(), pt.isOutside);
    };

    const handleDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement)?.closest?.('[data-testid="cursor-auto-zoom-hud"], [data-testid="zoom-controls-capsule"]')) {
        return;
      }
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      const pt = toCanvasPoint(e.clientX, e.clientY);
      if (!pt.isOutside) {
        tracker.recordPointerDown(pt.canvasX, pt.canvasY, performance.now());
        setCursorClickCount(tracker.getCapturedSceneCount());
      }
    };

    const handleLeave = () => {
      tracker.recordPointerMove(-1, -1, performance.now(), true);
    };

    container.addEventListener('pointermove', handleMove);
    container.addEventListener('pointerdown', handleDown);
    container.addEventListener('pointerleave', handleLeave);

    let rafId: number | null = null;
    let lastTime = performance.now();
    let lastUiSync = 0;
    let wasOffRest = false;

    const tick = (now: number) => {
      const dtSec = Math.max(0.001, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;

      const springCam = tracker.stepSpring(dtSec, now);
      const isOffRest =
        Math.abs(springCam.zoom - 1.0) > 0.002 ||
        Math.abs(springCam.x) > 0.05 ||
        Math.abs(springCam.y) > 0.05;
      if (isOffRest) {
        wasOffRest = true;
        flyToCameraRef.current({ zoom: springCam.zoom, x: springCam.x, y: springCam.y });
      } else if (wasOffRest) {
        wasOffRest = false;
        flyToCameraRef.current({ zoom: 1.0, x: 0, y: 0 });
      }
      if (now - lastUiSync >= 90) {
        lastUiSync = now;
        setCursorLiveCamera({ zoom: springCam.zoom, x: springCam.x, y: springCam.y });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      container.removeEventListener('pointermove', handleMove);
      container.removeEventListener('pointerdown', handleDown);
      container.removeEventListener('pointerleave', handleLeave);
      tracker.stop();
    };
  }, [isCursorAutoZoomActive, isPlaying, contentWidth, contentHeight, dsl.elements?.boxes, setCursorLiveCamera]);

  const handleExtractCursorScenes = React.useCallback(() => {
    const tracker = cursorTrackerRef.current;
    const condensed = tracker
      ? tracker.condenseToScenes()
      : new CursorTrackingManager().condenseToScenes();
    batchSetScenes(condensed);
    setActiveSceneIndex(0);
    setCursorAutoZoomActive(false);
    fitToScreen();
    toast.success(
      t('cursorAutoZoomExtractedToast', {
        count: condensed.length,
        defaultValue: `Extracted ${condensed.length} scenes from cursor trajectory`,
      }),
    );
  }, [batchSetScenes, setActiveSceneIndex, setCursorAutoZoomActive, fitToScreen, t]);
  const targetAspect = parseAspectRatio(dsl.meta?.viewport?.aspectRatio);
  const backdropPreset = resolveBackdropPreset(dsl.meta);
  const backdropAccent = resolveBackdropAccent(dsl);

  const stageSurfaceStyle: React.CSSProperties =
    backdropPreset === 'obsidian'
      ? {
          background:
            'radial-gradient(120% 100% at 50% 45%, #0f172a 0%, #050811 72%, #020307 100%)',
        }
      : backdropPreset === 'frosted'
        ? {
            background:
              'radial-gradient(120% 105% at 50% 0%, #1e293b 0%, #0b1120 64%, #04070f 100%)',
          }
        : backdropPreset === 'blueprint-dark'
          ? {
              background:
                'radial-gradient(circle at 50% 45%, #0c1f38 0%, #071324 72%, #030914 100%)',
            }
          : backdropPreset === 'light-studio'
            ? {
                background:
                  'radial-gradient(125% 110% at 50% 0%, #f8fafc 0%, #eef1f5 62%, #e5e9f0 100%)',
              }
            : {};

  // 视口边缘吸附雷达几何运算：检测取景框是否脱离当前屏幕视口窗口
  const radarInfo = React.useMemo(() => {
    if (!camera || isPlaying || containerSize.width <= 0 || containerSize.height <= 0) {
      return null;
    }

    const rect = cameraToFrustumRect(camera, contentWidth, contentHeight, targetAspect);
    const sLeft = transform.x + rect.x * transform.scale;
    const sTop = transform.y + rect.y * transform.scale;
    const sWidth = rect.width * transform.scale;
    const sHeight = rect.height * transform.scale;
    const sRight = sLeft + sWidth;
    const sBottom = sTop + sHeight;

    // 视口相交区域检测
    const visibleLeft = Math.max(0, sLeft);
    const visibleTop = Math.max(0, sTop);
    const visibleRight = Math.min(containerSize.width, sRight);
    const visibleBottom = Math.min(containerSize.height, sBottom);

    const visibleWidth = Math.max(0, visibleRight - visibleLeft);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);

    // 取景框绝大部分脱离视口 (可见尺寸 < 30px) 时唤起雷达导引胶囊
    const isOffScreen = visibleWidth < 30 || visibleHeight < 30;
    if (!isOffScreen) return null;

    // 取景框屏幕中心点
    const frustumCenterX = sLeft + sWidth / 2;
    const frustumCenterY = sTop + sHeight / 2;

    // 视口容器中心点
    const vpCenterX = containerSize.width / 2;
    const vpCenterY = containerSize.height / 2;

    const dx = frustumCenterX - vpCenterX;
    const dy = frustumCenterY - vpCenterY;
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = (angleRad * 180) / Math.PI;

    // 沿视线射线求交视口边缘安全矩形
    const marginX = 110;
    const marginY = 36;
    const halfW = Math.max(20, vpCenterX - marginX);
    const halfH = Math.max(20, vpCenterY - marginY);

    const scaleX = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : 10000;
    const scaleY = Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : 10000;
    const rayScale = Math.min(scaleX, scaleY);

    const radarX = Math.max(
      marginX,
      Math.min(containerSize.width - marginX, vpCenterX + dx * rayScale),
    );
    const radarY = Math.max(
      marginY,
      Math.min(containerSize.height - marginY, vpCenterY + dy * rayScale),
    );

    return {
      x: radarX,
      y: radarY,
      angleDeg,
      zoom: camera.zoom,
    };
  }, [camera, isPlaying, containerSize, contentWidth, contentHeight, transform, targetAspect]);

  return (
    <CanvasContext.Provider
      value={{
        ...transform,
        containerWidth: containerSize.width,
        containerHeight: containerSize.height,
      }}
    >
      <div
        ref={containerRef}
        data-testid="infinite-canvas-container"
        data-backdrop={backdropPreset}
        style={stageSurfaceStyle}
        className={`relative w-full h-full overflow-hidden select-none bg-canvas touch-none transition-colors duration-300 ${
          isPanning || isSpacePressed ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        } ${className}`}
        {...pointerHandlers}
      >
        {/* 0. Layer -1: Studio Backdrop Ambient Glow & Vignette (Behind Z=0 Canvas) */}
        {backdropPreset !== 'none' && (
          <div
            data-testid="studio-backdrop-layer"
            data-backdrop={backdropPreset}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                backdropPreset === 'obsidian'
                  ? `radial-gradient(ellipse 68% 58% at 50% 50%, color-mix(in srgb, ${backdropAccent} 16%, transparent), transparent 72%)`
                  : backdropPreset === 'frosted'
                    ? `radial-gradient(ellipse 62% 54% at 50% 46%, color-mix(in srgb, ${backdropAccent} 14%, transparent), transparent 70%)`
                    : backdropPreset === 'light-studio'
                      ? 'radial-gradient(ellipse 72% 62% at 50% 42%, rgba(255, 255, 255, 0.72), transparent 72%)'
                      : 'radial-gradient(ellipse 70% 60% at 50% 50%, rgba(56, 189, 248, 0.12), transparent 72%)',
            }}
          />
        )}

        {/* 1. 科技点阵背景网格 (Grid Matrix) */}
        <div
          className="absolute inset-0 pointer-events-none opacity-25"
          style={{
            backgroundImage:
              backdropPreset === 'blueprint-dark'
                ? 'linear-gradient(rgba(56, 189, 248, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.08) 1px, transparent 1px)'
                : 'radial-gradient(var(--primary) 1px, transparent 1px)',
            backgroundSize: backdropPreset === 'blueprint-dark' ? '32px 32px' : '24px 24px',
            backgroundPosition:
              backdropPreset === 'blueprint-dark'
                ? `${((transform.x % 32) + 32) % 32}px ${((transform.y % 32) + 32) % 32}px`
                : `${((transform.x % 24) + 24) % 24}px ${((transform.y % 24) + 24) % 24}px`,
          }}
        />

        {/* 2. 核心 GPU 几何变换视口层 (Transform Content Layer - 亚像素高精浮点变换，杜绝整数化量化阶跃抖动) */}
        <div
          data-testid="canvas-content-layer"
          className={`absolute origin-top-left ring-1 ${
            backdropPreset === 'frosted'
              ? 'rounded-2xl ring-white/15'
              : backdropPreset === 'light-studio'
                ? 'rounded-2xl ring-slate-900/5'
                : 'ring-border/40'
          }`}
          style={{
            width: `${contentWidth}px`,
            height: `${contentHeight}px`,
            transform: `translate3d(${transform.x.toFixed(2)}px, ${transform.y.toFixed(2)}px, 0) scale(${transform.scale})`,
            boxShadow:
              backdropPreset === 'obsidian'
                ? `0 0 64px color-mix(in srgb, ${backdropAccent} 20%, transparent), 0 24px 60px rgba(0, 0, 0, 0.68)`
                : backdropPreset === 'frosted'
                  ? `0 24px 64px rgba(2, 6, 23, 0.7), 0 0 36px color-mix(in srgb, ${backdropAccent} 14%, transparent)`
                  : backdropPreset === 'blueprint-dark'
                    ? '0 0 48px rgba(56, 189, 248, 0.16), 0 20px 54px rgba(2, 6, 23, 0.68)'
                    : backdropPreset === 'light-studio'
                      ? '0 20px 56px rgba(15, 23, 42, 0.08), 0 4px 16px rgba(15, 23, 42, 0.05)'
                      : undefined,
            transition: isPlaying
              ? `transform ${camera?.duration !== undefined ? camera.duration : 1.2}s cubic-bezier(0.4, 0.0, 0.2, 1.0)`
              : 'none',
            willChange: isTransforming ? 'transform' : 'auto',
            contain: isTransforming ? 'layout style' : 'none',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transformStyle: 'preserve-3d',
            imageRendering: 'auto',
            WebkitFontSmoothing: 'antialiased',
          }}
        >
          {children}
        </div>

        {/* 2.1 屏幕坐标系绝对画布外轮廓 (Screen-Space Canvas Border - 恒定 1px 屏幕绝对像素，彻底杜绝缩放闪烁) */}
        <div
          className={`absolute pointer-events-none border shadow-lg z-10 ${
            backdropPreset === 'frosted'
              ? 'rounded-2xl border-white/15'
              : backdropPreset === 'light-studio'
                ? 'rounded-2xl border-slate-900/10'
                : backdropPreset === 'blueprint-dark'
                  ? 'border-sky-400/30'
                  : 'border-border/60'
          }`}
          style={{
            left: `${transform.x}px`,
            top: `${transform.y}px`,
            width: `${contentWidth * transform.scale}px`,
            height: `${contentHeight * transform.scale}px`,
          }}
        />

        {/* 2.2 屏幕坐标系绝对激光十字准星 (Screen-Space Laser Crosshair - 恒定 1px 细线与防缩放物理尺寸坐标徽章) */}
        <LaserCrosshairOverlay
          transform={transform}
          contentWidth={contentWidth}
          contentHeight={contentHeight}
        />

        {/* 3. 左下角抓手模式提示指示器 */}
        {isSpacePressed && (
          <div className="absolute bottom-6 left-6 flex items-center gap-2 bg-panel/90 border border-primary/40 px-3 py-1.5 rounded-lg text-xs text-primary shadow-xl pointer-events-none animate-in fade-in duration-100">
            <Hand className="w-3.5 h-3.5" />
            <span>抓手平移模式 (拖拽移动画布)</span>
          </div>
        )}

        {/* 4. 视口边缘吸附导引雷达 (Off-screen Frustum Radar Indicator - 镜头移出视口时提供方位吸附与点击一键回正) */}
        {radarInfo && (
          <button
            type="button"
            data-testid="frustum-radar-pill"
            onClick={() => camera && flyToCamera(camera)}
            style={{
              left: `${radarInfo.x}px`,
              top: `${radarInfo.y}px`,
            }}
            className="absolute z-20 flex items-center gap-2 -translate-x-1/2 -translate-y-1/2 bg-cyan-950/95 border border-cyan-500/70 text-cyan-300 text-xs font-mono rounded-full px-3.5 py-1.5 shadow-2xl hover:bg-cyan-900 hover:border-cyan-400 hover:scale-105 active:scale-95 transition-all cursor-pointer group"
            title="点击导航至摄像机镜头视锥"
          >
            <Compass
              className="w-4 h-4 text-cyan-400 group-hover:text-cyan-300 transition-transform duration-300"
              style={{ transform: `rotate(${radarInfo.angleDeg + 45}deg)` }}
            />
            <span className="whitespace-nowrap font-medium">
              镜头视锥 ({radarInfo.zoom.toFixed(1)}x) · 点击导向
            </span>
          </button>
        )}

        {/* 4.5 光标轨迹驱动自适应运镜 HUD 控制胶囊 (ISS-16 Pillar 6) */}
        {isCursorAutoZoomActive && (
          <div
            data-testid="cursor-auto-zoom-hud"
            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 bg-panel/95 border border-primary/40 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-xl"
          >
            <MousePointerClick className="w-3.5 h-3.5 text-primary animate-pulse" />
            <span className="text-xs font-medium text-foreground whitespace-nowrap">
              {t('cursorAutoZoomLabel', 'Cursor Auto-Zoom Active')}
            </span>
            <span className="text-[11px] font-mono text-primary font-semibold px-1.5 py-0.5 rounded bg-primary/10">
              {(cursorLiveCamera?.zoom ?? 1.0).toFixed(2)}x
            </span>
            <button
              type="button"
              data-testid="cursor-auto-zoom-extract-btn"
              onClick={handleExtractCursorScenes}
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-primary text-primary-foreground hover:opacity-90 transition cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {t('cursorAutoZoomExtractBtn', 'Extract Scenes')}
                {cursorClickCount > 0 ? ` (${cursorClickCount})` : ''}
              </span>
            </button>
          </div>
        )}

        {/* 5. 独立可拖拽移动的快捷缩放与视口控制浮动胶囊 */}
        <ZoomControls
          scale={transform.scale}
          onZoomTo={zoomTo}
          onFitToScreen={fitToScreen}
          onResetZoom100={resetZoom100}
          isCursorAutoZoomActive={isCursorAutoZoomActive}
          onToggleCursorAutoZoom={() => setCursorAutoZoomActive(!isCursorAutoZoomActive)}
        />
      </div>
    </CanvasContext.Provider>
  );
}
