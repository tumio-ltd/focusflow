import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import type { ElementBox, CalloutItem } from '@focusflow/dsl';
import {
  resolveCalloutPosition,
  resolveCalloutTransformOrigin,
  resolveScaledCalloutAnchorPoint,
  estimateCalloutDimensions,
  type CalloutDimensions,
} from '@focusflow/player';
import { Trash2, X, Move, Link as LinkIcon } from 'lucide-react';
import { CopyableIdBadge } from '@/components/ui';
import { useEditorStore, useProjectStore } from '@/stores';
import { useCanvasTransform } from './InfiniteCanvas';

export interface CalloutTransformOverlayProps {
  contentWidth: number;
  contentHeight: number;
  active: boolean;
  boxes?: ElementBox[];
}

const THEME_COLORS: Record<
  string,
  { border: string; glow: string; text: string; bg: string; dot: string }
> = {
  blue: {
    border: 'border-sky-400',
    glow: 'shadow-[0_0_20px_rgba(56,189,248,0.7)]',
    text: 'text-sky-300',
    bg: 'bg-sky-500/20',
    dot: '#38bdf8',
  },
  green: {
    border: 'border-emerald-400',
    glow: 'shadow-[0_0_20px_rgba(52,211,153,0.7)]',
    text: 'text-emerald-300',
    bg: 'bg-emerald-500/20',
    dot: '#34d399',
  },
  amber: {
    border: 'border-amber-400',
    glow: 'shadow-[0_0_20px_rgba(251,191,36,0.7)]',
    text: 'text-amber-300',
    bg: 'bg-amber-500/20',
    dot: '#fbbf24',
  },
  pink: {
    border: 'border-pink-400',
    glow: 'shadow-[0_0_20px_rgba(244,114,182,0.7)]',
    text: 'text-pink-300',
    bg: 'bg-pink-500/20',
    dot: '#f472b6',
  },
  purple: {
    border: 'border-purple-400',
    glow: 'shadow-[0_0_20px_rgba(168,85,247,0.7)]',
    text: 'text-purple-300',
    bg: 'bg-purple-500/20',
    dot: '#a855f7',
  },
};

const THEME_OPTIONS = [
  { id: 'blue', color: '#38bdf8', name: '蓝' },
  { id: 'green', color: '#34d399', name: '绿' },
  { id: 'amber', color: '#fbbf24', name: '黄' },
  { id: 'pink', color: '#f472b6', name: '粉' },
  { id: 'purple', color: '#a855f7', name: '紫' },
];

export function CalloutTransformOverlay({
  contentWidth,
  contentHeight,
  active,
  boxes = [],
}: CalloutTransformOverlayProps) {
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const setSelectedElementId = useEditorStore((s) => s.setSelectedElementId);
  const activeSceneIndex = useEditorStore((s) => s.activeSceneIndex);
  const { scale: contextScale, containerWidth } = useCanvasTransform();
  const canvasScale = useEditorStore((s) => s.canvasScale) || contextScale || 1;
  const isStageMatchActive = useEditorStore((s) => s.isStageMatchActive);

  // 基础反缩放比例
  const baseAntiScale = Math.max(0.6, Math.min(4.0, 1 / (canvasScale || 1)));

  // Option 1 落地：双击 Stage Match 激活真实舞台监视比例（以 1080P/1920 物理画幅为锚定标尺）
  // 兼顾人机工学安全保底（最低不低于 0.72x，确保小屏下字号不低于 9.5px）
  const stageScaleFactor = isStageMatchActive
    ? Math.min(1.0, Math.max(0.72, (containerWidth || 1150) / 1920))
    : 1.0;

  const effectiveAntiScale = baseAntiScale * stageScaleFactor;
  const [hoveredCalloutId, setHoveredCalloutId] = useState<string | null>(null);
  const dsl = useProjectStore((s) => s.dsl);
  const updateCallout = useProjectStore((s) => s.updateCallout);
  const deleteElement = useProjectStore((s) => s.deleteElement);

  const containerRef = useRef<HTMLDivElement>(null);

  const currentScene = dsl.scenes[activeSceneIndex];
  const activeCallouts = currentScene?.activeElements?.callouts || [];

  // 聚合所有场景可能选中的 Callout (响应式计算，删除后立即同步更新)
  const allCalloutsMap = useMemo(() => {
    const map = new Map<string, CalloutItem>();
    dsl.scenes.forEach((s) => {
      (s.activeElements?.callouts || []).forEach((c) => {
        map.set(c.id, c);
      });
    });
    return map;
  }, [dsl.scenes]);

  const selectedCallout =
    activeCallouts.find((c) => c.id === selectedElementId) ||
    allCalloutsMap.get(selectedElementId || '');

  const handleDelete = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      e?.preventDefault();
      if (!selectedCallout) return;
      deleteElement('callouts', selectedCallout.id);
      setSelectedElementId(null);
    },
    [selectedCallout, deleteElement, setSelectedElementId],
  );

  const handleClose = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      e?.preventDefault();
      setSelectedElementId(null);
    },
    [setSelectedElementId],
  );

  const [dragState, setDragState] = useState<{
    startPointerX: number;
    startPointerY: number;
    startCalloutX: number;
    startCalloutY: number;
    currentCalloutX: number;
    currentCalloutY: number;
  } | null>(null);

  const getCanvasCoords = useCallback(
    (e: React.PointerEvent) => {
      if (!containerRef.current) return { x: 0, y: 0 };
      const rect = containerRef.current.getBoundingClientRect();
      const scaleX = contentWidth / rect.width;
      const scaleY = contentHeight / rect.height;

      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      return {
        x: Math.max(0, Math.min(x, contentWidth)),
        y: Math.max(0, Math.min(y, contentHeight)),
      };
    },
    [contentWidth, contentHeight],
  );

  // Keyboard Delete / Escape shortcuts
  useEffect(() => {
    if (!selectedCallout || !active) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        handleDelete();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCallout, active, handleDelete, handleClose]);

  const cardElementRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [measuredDims, setMeasuredDims] = useState<Record<string, CalloutDimensions>>({});
  const [windowViewport, setWindowViewport] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : contentWidth,
    height: typeof window !== 'undefined' ? window.innerHeight : contentHeight,
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setWindowViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const nextUpdates: Record<string, CalloutDimensions> = {};
    let changed = false;
    cardElementRefs.current.forEach((el, id) => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) {
        const prev = measuredDims[id];
        if (!prev || Math.abs(prev.width - w) > 1 || Math.abs(prev.height - h) > 1) {
          nextUpdates[id] = { width: w, height: h };
          changed = true;
        }
      }
    });
    if (changed) {
      setMeasuredDims((prev) => ({ ...prev, ...nextUpdates }));
    }
  }, [
    activeCallouts,
    selectedCallout?.id,
    selectedCallout?.title,
    selectedCallout?.desc,
    selectedCallout?.style,
    measuredDims,
  ]);

  const targetBox = selectedCallout?.targetBoxId
    ? boxes.find((b) => b.id === selectedCallout.targetBoxId) || null
    : null;

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!selectedCallout) return;
    e.stopPropagation();
    e.preventDefault();

    const coords = getCanvasCoords(e);
    const dims = measuredDims[selectedCallout.id] || estimateCalloutDimensions(selectedCallout);
    const resolved = resolveCalloutPosition(
      selectedCallout,
      boxes,
      dims,
      contentWidth,
      contentHeight,
    );
    const initialX = resolved.x;
    const initialY = resolved.y;

    setDragState({
      startPointerX: coords.x,
      startPointerY: coords.y,
      startCalloutX: initialX,
      startCalloutY: initialY,
      currentCalloutX: initialX,
      currentCalloutY: initialY,
    });

    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;

    const coords = getCanvasCoords(e);
    const dx = coords.x - dragState.startPointerX;
    const dy = coords.y - dragState.startPointerY;

    const nextX = Math.max(0, Math.min(contentWidth - 60, dragState.startCalloutX + dx));
    const nextY = Math.max(0, Math.min(contentHeight - 40, dragState.startCalloutY + dy));

    setDragState((prev) =>
      prev
        ? {
            ...prev,
            currentCalloutX: Math.round(nextX),
            currentCalloutY: Math.round(nextY),
          }
        : null,
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragState || !selectedCallout) return;

    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    const updates: Partial<CalloutItem> = {
      position: {
        left: `${dragState.currentCalloutX}px`,
        top: `${dragState.currentCalloutY}px`,
      },
    };

    if (selectedCallout.docking?.mode === 'relative' && targetBox) {
      const dims = measuredDims[selectedCallout.id] || estimateCalloutDimensions(selectedCallout);
      const anchor = selectedCallout.docking.anchor || 'top';
      let offsetX = dragState.currentCalloutX - targetBox.x;
      let offsetY = dragState.currentCalloutY - targetBox.y;
      if (anchor === 'top') {
        offsetY = dragState.currentCalloutY - targetBox.y + dims.height;
      } else if (anchor === 'bottom') {
        offsetY = dragState.currentCalloutY - (targetBox.y + targetBox.height);
      } else if (anchor === 'left') {
        offsetX = dragState.currentCalloutX - targetBox.x + dims.width;
      } else if (anchor === 'right') {
        offsetX = dragState.currentCalloutX - (targetBox.x + targetBox.width);
      }
      updates.docking = {
        mode: 'relative',
        anchor,
        offset: { x: Math.round(offsetX), y: Math.round(offsetY) },
      };
    }

    updateCallout(selectedCallout.id, updates);
    setDragState(null);
  };

  if (!active) return null;

  const selectedDims = selectedCallout
    ? measuredDims[selectedCallout.id] || estimateCalloutDimensions(selectedCallout)
    : { width: 280, height: 96 };

  const selectedResolved = selectedCallout
    ? resolveCalloutPosition(selectedCallout, boxes, selectedDims, contentWidth, contentHeight)
    : { x: 0, y: 0 };

  const currentX = dragState ? dragState.currentCalloutX : selectedResolved.x;
  const currentY = dragState ? dragState.currentCalloutY : selectedResolved.y;
  const selectedOrigin = selectedCallout
    ? resolveCalloutTransformOrigin(selectedCallout, contentWidth)
    : 'top left';
  const targetAspect = contentHeight > 0 ? contentWidth / contentHeight : 16 / 9;
  const previewFitW = Math.min(windowViewport.width, windowViewport.height * targetAspect);
  const stageScaleFactorFromDsl =
    previewFitW > 0 && contentWidth > 0 ? contentWidth / previewFitW : 1;

  const sceneCameraZoom = currentScene?.camera?.zoom || 1;
  const playbackScale =
    (1 / (sceneCameraZoom > 0 ? sceneCameraZoom : 1)) * stageScaleFactorFromDsl;
  const showPlaybackGhost =
    Boolean(selectedCallout) && Math.abs(effectiveAntiScale - playbackScale) > 0.08;

  const currentTheme = selectedCallout
    ? THEME_COLORS[selectedCallout.theme || 'blue'] || THEME_COLORS.blue
    : THEME_COLORS.blue;

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-20 pointer-events-none"
      data-testid="callout-transform-overlay"
    >
      {/* 1. 若选中气泡且绑定了目标 Box，绘制连接指示流光虚线 */}
      {selectedCallout && targetBox && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible">
          <defs>
            <linearGradient id="callout-leader-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={currentTheme.dot} stopOpacity="0.8" />
              <stop offset="100%" stopColor={currentTheme.dot} stopOpacity="0.3" />
            </linearGradient>
          </defs>
          {/* 连接线：基于真实缩放尺寸与统一变换原点计算最近边缘中心点 */}
          {(() => {
            const boxCenterX = targetBox.x + targetBox.width / 2;
            const boxCenterY = targetBox.y + targetBox.height / 2;
            const endpoint = resolveScaledCalloutAnchorPoint(
              currentX,
              currentY,
              selectedDims,
              selectedOrigin,
              effectiveAntiScale,
              { x: boxCenterX, y: boxCenterY },
            );

            return (
              <line
                x1={boxCenterX}
                y1={boxCenterY}
                x2={endpoint.x}
                y2={endpoint.y}
                stroke="url(#callout-leader-grad)"
                strokeWidth="2"
                strokeDasharray="4 4"
                className="animate-pulse"
              />
            );
          })()}
          {/* 框元中心锚定圆环：采用纯 SVG 原生几何半径与透明度扩散，绝对锁定圆心，彻底消除向右下方暴射漂移 */}
          <circle
            cx={targetBox.x + targetBox.width / 2}
            cy={targetBox.y + targetBox.height / 2}
            r="4"
            fill="none"
            stroke={currentTheme.dot}
            strokeWidth="2"
            data-testid="callout-target-anchor-radar"
          >
            <animate
              attributeName="r"
              from="4"
              to="16"
              dur="1.2s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              from="0.8"
              to="0"
              dur="1.2s"
              repeatCount="indefinite"
            />
          </circle>
          <circle
            cx={targetBox.x + targetBox.width / 2}
            cy={targetBox.y + targetBox.height / 2}
            r="4"
            fill={currentTheme.dot}
          />
        </svg>
      )}

      {/* 2. 当前场景未被选中的 Callout：可悬停点击选中热区，WYSIWYG 完整卡片预览 */}
      {activeCallouts.map((c) => {
        const isSelected = c.id === selectedElementId;
        if (isSelected) return null;

        const dims = measuredDims[c.id] || estimateCalloutDimensions(c);
        const resolved = resolveCalloutPosition(c, boxes, dims, contentWidth, contentHeight);
        const leftPx = resolved.x;
        const topPx = resolved.y;
        const theme = THEME_COLORS[c.theme || 'blue'] || THEME_COLORS.blue;

        const customMaxWidth = c.style?.maxWidth ? `${c.style.maxWidth}px` : '320px';
        const isHovered = hoveredCalloutId === c.id;
        // 智能折叠策略：极小缩放 (scale < 0.15) 且未悬停时展示轻量胶囊，缩放适中或悬停时展示完整卡片
        const isCompact = canvasScale < 0.15 && !isHovered;

        // 与 Player 播放动效内核保持 100% 对称一致的原点规则
        const leftPercent = (leftPx / contentWidth) * 100;
        const calloutOrigin = resolveCalloutTransformOrigin(c, contentWidth);

        return (
          <div
            key={c.id}
            ref={(el) => {
              if (el) cardElementRefs.current.set(c.id, el);
              else cardElementRefs.current.delete(c.id);
            }}
            style={{
              left: `${leftPercent}%`,
              top: `${(topPx / contentHeight) * 100}%`,
              transform: `scale(${effectiveAntiScale})`,
              transformOrigin: calloutOrigin,
              minWidth: isCompact ? 'auto' : '200px',
              maxWidth: isCompact ? '240px' : customMaxWidth,
              width: 'max-content',
              transition: 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedElementId(c.id);
              useEditorStore.getState().setStageMatchActive(false);
            }}
            onMouseEnter={() => setHoveredCalloutId(c.id)}
            onMouseLeave={() => setHoveredCalloutId(null)}
            className="absolute cursor-pointer pointer-events-auto select-none transition-transform duration-100 z-10"
            title={`点击选中并调节解说气泡: ${c.title || c.id}`}
          >
            {isCompact ? (
              <div className="flex items-center gap-1.5 py-1 px-2.5 bg-slate-900/85 backdrop-blur-md rounded-full border border-white/20 hover:border-sky-400/90 hover:bg-sky-400/15 transition-all shadow-md">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: theme.dot }}
                />
                <span
                  style={{
                    fontSize: c.style?.titleFontSize ? `${c.style.titleFontSize}px` : undefined,
                  }}
                  className="text-[10px] font-mono text-white/90 font-bold truncate"
                >
                  {c.title || c.id}
                </span>
              </div>
            ) : (
              <div
                className={`relative rounded-xl border border-white/20 hover:border-opacity-100 hover:${theme.border} ${theme.glow} bg-slate-900/88 backdrop-blur-md px-4 py-2.5 transition-all duration-150 shadow-xl group`}
              >
                {/* 徽章标题 */}
                <div className="mb-1.5 flex items-center gap-1.5">
                  <span
                    style={{
                      fontSize: c.style?.titleFontSize ? `${c.style.titleFontSize}px` : undefined,
                    }}
                    className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${theme.bg} ${theme.text} border border-current`}
                  >
                    {c.title || c.id}
                  </span>
                </div>

                {/* 正文描述预览 (无人工截断，严格对齐 Player 真实渲染高度) */}
                <div
                  style={{
                    fontSize: c.style?.fontSize ? `${c.style.fontSize}px` : undefined,
                  }}
                  className="text-[12px] text-slate-300 leading-[1.45]"
                >
                  {c.desc || '（暂无描述，点击编辑）'}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* 2.5 Playback Perspective 1:1 Ghost Outline (rendered above opaque zoomed card with non-scaling SVG dashed border and screen-constant label) */}
      {selectedCallout && showPlaybackGhost && (
        <div
          data-testid="callout-playback-ghost-outline"
          style={{
            left: `${(currentX / contentWidth) * 100}%`,
            top: `${(currentY / contentHeight) * 100}%`,
            width: `${selectedDims.width}px`,
            height: `${selectedDims.height}px`,
            transform: `scale(${playbackScale})`,
            transformOrigin: selectedOrigin,
          }}
          className="absolute pointer-events-none select-none z-[35]"
        >
          <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              rx="12"
              fill="rgba(56, 189, 248, 0.14)"
              stroke="#38bdf8"
              strokeWidth="2"
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            style={{
              transform: `scale(${effectiveAntiScale / playbackScale})`,
              transformOrigin: 'top left',
            }}
            className="inline-block px-1.5 py-0.5 rounded bg-sky-950/95 text-[10px] font-mono font-semibold text-sky-300 border border-sky-400/70 whitespace-nowrap shadow-md"
          >
            1:1 Playback ({Math.round(playbackScale * 100)}%)
          </span>
        </div>
      )}

      {/* 3. 选中的 Callout：发光边框、移动手柄与悬浮操作栏 */}
      {selectedCallout &&
        (() => {
          const selectedLeftPercent = (currentX / contentWidth) * 100;
          const selectedMaxWidth = selectedCallout.style?.maxWidth
            ? `${selectedCallout.style.maxWidth}px`
            : '320px';

          return (
            <div
              data-testid="callout-selected-wrapper"
              data-callout-id={selectedCallout.id}
              ref={(el) => {
                if (el) cardElementRefs.current.set(selectedCallout.id, el);
                else cardElementRefs.current.delete(selectedCallout.id);
              }}
              style={{
                left: `${selectedLeftPercent}%`,
                top: `${(currentY / contentHeight) * 100}%`,
                transform: `scale(${effectiveAntiScale})`,
                transformOrigin: selectedOrigin,
                minWidth: '200px',
                maxWidth: selectedMaxWidth,
                width: 'max-content',
                transition: 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="absolute pointer-events-auto select-none z-30"
            >
              {/* 顶部微型悬浮工具栏 */}
              <div
                className="absolute -top-10 left-0 flex items-center gap-1.5 bg-slate-900/95 border border-slate-700/80 rounded-lg px-2 py-1 shadow-2xl backdrop-blur-md pointer-events-auto z-30 animate-in fade-in duration-100 select-none"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-1 pr-1 border-r border-slate-700">
                  <CopyableIdBadge
                    id={selectedCallout.id}
                    maxTextWidth="max-w-[100px]"
                    className="bg-sky-950/60 border-sky-500/30 text-sky-300"
                  />
                </div>

                {/* 快速调色 */}
                <div className="flex items-center gap-1 px-1">
                  {THEME_OPTIONS.map((opt) => {
                    const isActive = (selectedCallout.theme || 'blue') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        style={{ backgroundColor: opt.color }}
                        onClick={() => updateCallout(selectedCallout.id, { theme: opt.id })}
                        className={`w-3.5 h-3.5 rounded-full border transition cursor-pointer ${
                          isActive
                            ? 'ring-2 ring-white scale-125 border-white'
                            : 'border-white/30 hover:scale-125'
                        }`}
                        title={`切换配色: ${opt.name}`}
                      />
                    );
                  })}
                </div>

                {targetBox && (
                  <div
                    className="flex items-center gap-0.5 px-1 bg-slate-800 rounded text-[9px] text-sky-300 font-mono border border-slate-700/60"
                    title={`已关联框元: ${targetBox.id}`}
                  >
                    <LinkIcon className="w-2.5 h-2.5" />
                    <span className="truncate max-w-[60px]">{targetBox.id}</span>
                  </div>
                )}

                <div className="w-px h-3 bg-slate-700 mx-0.5" />

                {/* 快捷删除 */}
                <button
                  type="button"
                  onClick={handleDelete}
                  className="p-1 rounded text-rose-400 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
                  title="删除气泡 (Delete)"
                >
                  <Trash2 className="w-3 h-3" />
                </button>

                {/* 取消选中 / 关闭 */}
                <button
                  type="button"
                  onClick={handleClose}
                  className="p-1 rounded text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
                  title="取消选择 (Esc)"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              {/* 气泡卡片主体 (支持拖拽移动) */}
              <div
                data-testid="callout-selected-card"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{
                  maxWidth: selectedCallout.style?.maxWidth
                    ? `${selectedCallout.style.maxWidth}px`
                    : undefined,
                }}
                className={`relative rounded-xl border-2 ${currentTheme.border} ${currentTheme.glow} bg-slate-900/95 px-4 py-2.5 cursor-move active:cursor-grabbing group hover:border-opacity-100 transition shadow-2xl`}
                title="按住拖拽移动解说气泡位置"
              >
                {/* 拖拽指示器角标与快捷关闭按钮 */}
                <div className="absolute top-2 right-2 flex items-center gap-1.5 text-slate-400 group-hover:text-white transition">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={handleClose}
                    className="p-0.5 hover:bg-white/20 text-slate-400 hover:text-white rounded transition cursor-pointer"
                    title="取消选中 / 关闭 (Esc)"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <Move className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
                </div>

                {/* 徽章标题 */}
                <div className="mb-1.5 flex items-center gap-1.5">
                  <span
                    style={{
                      fontSize: selectedCallout.style?.titleFontSize
                        ? `${selectedCallout.style.titleFontSize}px`
                        : undefined,
                    }}
                    className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${currentTheme.bg} ${currentTheme.text} border border-current`}
                  >
                    {selectedCallout.title || '解说气泡'}
                  </span>
                </div>

                {/* 正文描述预览 (自然撑开，严格对齐 Player 真实渲染高度) */}
                <div
                  style={{
                    fontSize: selectedCallout.style?.fontSize
                      ? `${selectedCallout.style.fontSize}px`
                      : undefined,
                  }}
                  className="text-[12px] text-slate-300 leading-[1.45]"
                >
                  {selectedCallout.desc || '（暂无描述，可在右侧属性面板编辑）'}
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
