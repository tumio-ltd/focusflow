import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Sliders,
  Camera,
  Layers,
  Eye,
  EyeOff,
  Trash2,
  ChevronDown,
  ChevronRight,
  Palette,
  Crosshair,
  CopyCheck,
  Search,
  Square,
  GitCommit,
  CircleDot,
  MessageSquare,
  Image as ImageIcon,
  Target,
  Sparkles,
  Check,
  Copy,
  RotateCcw,
  Zap,
  Gauge,
  Film,
  Info,
  Upload,
  Lock,
  Unlock,
  Play,
  X,
  Mic,
  Settings2,
  Loader2,
} from 'lucide-react';
import { uploadBlobToCloud, isUserAuthenticated } from '@/services/storage';
import { getActiveWorkspaceId } from '@/api/custom-instance';
import { RequestPresignedUploadDtoType } from '@/api/model/requestPresignedUploadDtoType';
import { Input, Slider, Button, CopyableIdBadge } from '@/components/ui';
import {
  computeSmartDockingUpdate,
  pickBestDockingAnchor,
  resolveCalloutPosition,
} from '@focusflow/player';
import type { CalloutDockingAnchor } from '@focusflow/dsl';
import { coordinateBus } from '@/utils/coordinateBus';
import { calculateAdaptiveCalloutStyle } from '@/utils/calloutTypography';
import { PATH_FLOW_MODES } from '@/utils/pathModes';
import { useEditorStore, useProjectStore } from '@/stores';
import { resolveBackdropPreset, resolveMotionProfile, resolveCinematic3DConfig, resolveActiveStateVariant } from '@focusflow/player';
import type { DslBackdropPreset, DslMotionProfile } from '@focusflow/dsl';

function LiveCoordinatesHUD({
  viewportWidth,
  viewportHeight,
}: {
  viewportWidth: number;
  viewportHeight: number;
}) {
  const { t } = useTranslation('inspector');
  const pixelRef = useRef<HTMLSpanElement>(null);
  const percentRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    return coordinateBus.subscribe((coords) => {
      if (pixelRef.current) {
        if (!coords) {
          pixelRef.current.textContent = 'X: -- , Y: --';
        } else {
          pixelRef.current.textContent = `X: ${Math.round(coords.x)} , Y: ${Math.round(coords.y)}`;
        }
      }
      if (percentRef.current) {
        if (!coords || !viewportWidth || !viewportHeight) {
          percentRef.current.textContent = 'L: --% , T: --%';
        } else {
          const pctX = ((coords.x / viewportWidth) * 100).toFixed(1);
          const pctY = ((coords.y / viewportHeight) * 100).toFixed(1);
          percentRef.current.textContent = `L: ${pctX}% , T: ${pctY}%`;
        }
      }
    });
  }, [viewportWidth, viewportHeight]);

  return (
    <div className="space-y-1 font-mono text-[11px]">
      <div className="flex items-center justify-between bg-muted/40 px-2 py-0.5 rounded border border-border/40">
        <span className="text-muted-foreground text-[10px]">{t('pixelCoord', '📐 物理像素')}:</span>
        <span ref={pixelRef} className="text-primary font-semibold text-[10px]">
          X: -- , Y: --
        </span>
      </div>
      <div className="flex items-center justify-between bg-muted/40 px-2 py-0.5 rounded border border-border/40">
        <span className="text-muted-foreground text-[10px]">
          {t('percentCoord', '📍 相对百分比')}:
        </span>
        <span ref={percentRef} className="text-emerald-400 font-semibold text-[10px]">
          L: --% , T: --%
        </span>
      </div>
    </div>
  );
}

export interface TTSPreviewInfo {
  sceneIndex: number;
  isPlaying: boolean;
  adaptedDuration: number;
  audioDurationMs: number;
  audioBlob?: Blob;
}

export interface RightInspectorProps {
  sceneTitle?: string;
  onSceneTitleChange?: (title: string) => void;
  sceneDuration?: number;
  onSceneDurationChange?: (duration: number) => void;
  sceneVoiceoverScript?: string;
  onSceneVoiceoverScriptChange?: (script: string) => void;
  onSynthesizeSceneTTS?: () => void;
  onOpenVoiceoverSettings?: () => void;
  isSingleTtsLoading?: boolean;
  ttsPreview?: TTSPreviewInfo | null;
  onStopPreviewTTS?: () => void;
  onPlayPreviewTTS?: () => void;
  onApplySceneTTS?: () => void;
  onDismissSceneTTS?: () => void;
  cameraZoom?: number;
  onCameraZoomChange?: (zoom: number) => void;
  cameraX?: number;
  onCameraXChange?: (x: number) => void;
  cameraY?: number;
  onCameraYChange?: (y: number) => void;
  onCameraReset?: () => void;
  cameraDuration?: number;
  onCameraDurationChange?: (duration: number) => void;
  onCaptureCurrentCamera?: () => void;
  canInherit?: boolean;
  onInheritPreviousScene?: () => void;
  elements?: {
    id: string;
    type: 'box' | 'path' | 'dot' | 'callout' | 'image';
    name: string;
    active: boolean;
  }[];
  onToggleElement?: (id: string) => void;
  onDeleteElement?: (id: string) => void;
  viewport?: { width: number; height: number };
  isSmartSnapEnabled?: boolean;
  onToggleSmartSnap?: () => void;
  isCrosshairEnabled?: boolean;
  onToggleCrosshair?: () => void;
}

function RightInspectorComponent({
  sceneTitle = '01 全局总览架构',
  onSceneTitleChange,
  sceneDuration = 3800,
  onSceneDurationChange,
  sceneVoiceoverScript = '',
  onSceneVoiceoverScriptChange,
  onSynthesizeSceneTTS,
  onOpenVoiceoverSettings,
  isSingleTtsLoading = false,
  ttsPreview = null,
  onStopPreviewTTS,
  onPlayPreviewTTS,
  onApplySceneTTS,
  onDismissSceneTTS,
  cameraZoom = 1.0,
  onCameraZoomChange,
  cameraX = 0,
  onCameraXChange,
  cameraY = 0,
  onCameraYChange,
  onCameraReset,
  cameraDuration: _cameraDuration = 1.2,
  onCameraDurationChange: _onCameraDurationChange,
  onCaptureCurrentCamera,
  canInherit = false,
  onInheritPreviousScene,
  elements = [],
  onToggleElement,
  onDeleteElement,
  viewport = { width: 1920, height: 1080 },
  isSmartSnapEnabled = false,
  onToggleSmartSnap,
  isCrosshairEnabled = false,
  onToggleCrosshair,
}: RightInspectorProps) {
  const { t } = useTranslation('inspector');
  const [activeTab, setActiveTab] = useState<'scene' | 'elements'>('scene');
  const [isCameraOpen, setIsCameraOpen] = useState(true);
  const [isVoiceoverOpen, setIsVoiceoverOpen] = useState(true);
  const [isLayersOpen, setIsLayersOpen] = useState(true);
  const [isCalibrationOpen, setIsCalibrationOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasCopiedCoords, setHasCopiedCoords] = useState(false);

  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const setSelectedElementId = useEditorStore((s) => s.setSelectedElementId);
  const activeDrawingColor = useEditorStore((s) => s.activeDrawingColor);
  const setActiveDrawingColor = useEditorStore((s) => s.setActiveDrawingColor);
  const updateElementStyle = useProjectStore((s) => s.updateElementStyle);
  const updateDotPosition = useProjectStore((s) => s.updateDotPosition);
  const updateCallout = useProjectStore((s) => s.updateCallout);
  const updateImage = useProjectStore((s) => s.updateImage);
  const dsl = useProjectStore((s) => s.dsl);
  const setAspectRatio = useProjectStore((s) => s.setAspectRatio);
  const setBackdropPreset = useProjectStore((s) => s.setBackdropPreset);
  const setMotionProfile = useProjectStore((s) => s.setMotionProfile);
  const updateCinematic3DConfig = useProjectStore((s) => s.updateCinematic3DConfig);
  const setActiveVariantId = useProjectStore((s) => s.setActiveVariantId);
  const setSceneVariantId = useProjectStore((s) => s.setSceneVariantId);
  const applySimulationPresetVariant = useProjectStore((s) => s.applySimulationPresetVariant);
  const activeSceneIndex = useEditorStore((s) => s.activeSceneIndex);
  const activeSceneObj = dsl.scenes?.[activeSceneIndex];
  const activeBackdrop = resolveBackdropPreset(dsl.meta);
  const activeMotionProfile = resolveMotionProfile(dsl.meta);
  const activeCinematicCfg = resolveCinematic3DConfig(dsl.meta);
  const activeSimulationVariant = resolveActiveStateVariant(dsl.meta, activeSceneObj, dsl.meta.activeVariantId ?? null);
  const projectVariants = Array.isArray(dsl.meta.variants) ? dsl.meta.variants : [];

  const [isAspectLocked, setIsAspectLocked] = useState(true);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // 当在画布或列表中选中任何图元时，自动平滑切入【图元属性】Tab
  useEffect(() => {
    if (selectedElementId) {
      setActiveTab('elements');
    }
  }, [selectedElementId]);

  const allCallouts = React.useMemo(() => {
    const map = new Map<string, any>();
    dsl.scenes.forEach((s) => {
      (s.activeElements?.callouts || []).forEach((c) => {
        if (!map.has(c.id)) map.set(c.id, c);
      });
    });
    return Array.from(map.values());
  }, [dsl.scenes]);

  const selectedBox = dsl.elements?.boxes?.find((b) => b.id === selectedElementId);
  const selectedPath = dsl.elements?.paths?.find((p) => p.id === selectedElementId);
  const selectedDot = dsl.elements?.dots?.find((d) => d.id === selectedElementId);
  const selectedCallout = allCallouts.find((c) => c.id === selectedElementId);
  const selectedImage = dsl.elements?.images?.find((img) => img.id === selectedElementId);

  const filteredElements = elements.filter(
    (el) =>
      el.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      el.id.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const getElementIcon = (type: 'box' | 'path' | 'dot' | 'callout' | 'image') => {
    switch (type) {
      case 'box':
        return <Square className="w-3 h-3 text-cyan-400" />;
      case 'path':
        return <GitCommit className="w-3 h-3 text-emerald-400" />;
      case 'dot':
        return <CircleDot className="w-3 h-3 text-amber-400" />;
      case 'callout':
        return <MessageSquare className="w-3 h-3 text-purple-400" />;
      case 'image':
        return <ImageIcon className="w-3 h-3 text-pink-400" />;
    }
  };

  const isMac =
    typeof navigator !== 'undefined' && navigator.platform?.toUpperCase().indexOf('MAC') >= 0;

  useEffect(() => {
    return coordinateBus.subscribeCopy(() => {
      setHasCopiedCoords(true);
      setTimeout(() => setHasCopiedCoords(false), 1500);
    });
  }, []);

  const copyCoordinatesJson = () => {
    const success = coordinateBus.copyCoordinates(viewport.width, viewport.height);
    if (success) {
      setHasCopiedCoords(true);
      setTimeout(() => setHasCopiedCoords(false), 1500);
    }
  };

  // 渲染图层层级列表组件 (在【场景运镜】与【图元属性】双 Tab 中保持常驻可用)
  const renderLayerHierarchyList = () => (
    <div
      className="space-y-3 bg-muted/20 border border-border rounded-xl p-3"
      data-testid="layer-hierarchy-panel"
    >
      <div
        onClick={() => setIsLayersOpen(!isLayersOpen)}
        className="flex items-center justify-between font-semibold text-foreground cursor-pointer hover:text-primary transition select-none"
      >
        <div className="flex items-center gap-2">
          <Layers className="w-3.5 h-3.5 text-primary" />
          <span className="text-xs font-bold text-foreground">
            {t('layerList', '图层层级列表')}
          </span>
          <span className="text-[10px] text-muted-foreground font-mono font-normal">
            ({elements.length})
          </span>
        </div>
        {isLayersOpen ? (
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
        )}
      </div>

      {isLayersOpen && (
        <div className="space-y-2 pt-1 animate-in fade-in duration-150">
          {/* 图元搜索框 */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder={t('searchElement', '搜索图元名称或 ID...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 text-xs bg-background h-8"
            />
          </div>

          {/* 继承前幕全部图元按钮 */}
          {canInherit && (
            <Button
              size="sm"
              variant="outline"
              onClick={onInheritPreviousScene}
              className="w-full gap-1.5 text-xs border-primary/30 text-primary hover:bg-primary/10 h-7"
            >
              <CopyCheck className="w-3.5 h-3.5" />
              <span>{t('inheritPrevious', '从上一幕继承图元')}</span>
            </Button>
          )}

          {/* 图元项目列表 */}
          <div className="space-y-1 max-h-56 overflow-y-auto pr-1 scrollbar-thin">
            {filteredElements.length === 0 ? (
              <div className="text-center py-4 text-xs text-muted-foreground">
                {t('noElements', '暂无图元')}
              </div>
            ) : (
              filteredElements.map((el) => {
                const isSelected = selectedElementId === el.id;
                return (
                  <div
                    key={el.id}
                    data-testid={`layer-item-${el.id}`}
                    onClick={() => setSelectedElementId(el.id)}
                    className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs border transition cursor-pointer ${
                      isSelected
                        ? 'bg-primary/15 border-primary text-foreground font-semibold ring-1 ring-primary/40'
                        : 'bg-background/80 border-border text-foreground hover:bg-muted'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate flex-1 min-w-0 pr-2">
                      {getElementIcon(el.type)}
                      <span className="truncate font-mono select-text cursor-text" title={el.id}>
                        {el.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 shrink-0">
                      {/* 显隐切换按钮 */}
                      <button
                        type="button"
                        data-testid={`layer-toggle-eye-${el.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleElement?.(el.id);
                        }}
                        className={`p-1 rounded hover:bg-muted ${
                          el.active ? 'text-primary' : 'text-muted-foreground opacity-40'
                        }`}
                        title={
                          el.active
                            ? t('activeInScene', '在当前场景激活展示')
                            : t('hiddenInScene', '在当前场景隐藏')
                        }
                      >
                        {el.active ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {/* 删除图元按钮 */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteElement?.(el.id);
                        }}
                        className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition"
                        title={t('deleteElement', '删除图元')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <aside
      id="right-inspector"
      data-testid="inspector"
      className="w-80 h-full border-l border-border bg-panel/90 backdrop-blur-md flex flex-col z-20 shrink-0 text-foreground transition-colors duration-200"
    >
      {/* 1. 顶部 Header 与实时 HUD */}
      <div className="p-3 border-b border-border space-y-2 bg-muted/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-foreground">
              {t('inspectorTitle', '属性检查器')}
            </span>
          </div>
          <span
            data-testid="inspector-viewport-res"
            title={t('baseImageResTip', '底图画布原生基准分辨率')}
            className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded cursor-default select-none"
          >
            {viewport.width} × {viewport.height}
          </span>
        </div>

        {/* 实时坐标浮窗 */}
        <LiveCoordinatesHUD viewportWidth={viewport.width} viewportHeight={viewport.height} />
      </div>

      {/* 2. 核心双 Tab 导航条 */}
      <div className="px-3 pt-2.5 pb-2 border-b border-border flex gap-1.5 bg-muted/40 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('scene')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer select-none ${
            activeTab === 'scene'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          <span>{t('tabScene', '🎬 场景运镜')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('elements')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer relative select-none ${
            activeTab === 'elements'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          <span>{t('tabElements', '🎨 图元属性')}</span>
          {selectedElementId && (
            <span className="w-2 h-2 rounded-full bg-cyan-400 absolute top-1 right-1.5 animate-pulse" />
          )}
        </button>
      </div>

      {/* 3. Tab 内容区 (滚动容器) */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 scrollbar-thin">
        {/* =========================================================================
            TAB 1: 🎬 场景与运镜 (Scene & Camera & Calibration)
           ========================================================================= */}
        {activeTab === 'scene' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {/* 1.1 摄像机镜头与运镜控制卡片 */}
            <div className="space-y-3 bg-muted/20 border border-border rounded-xl p-3">
              <div
                onClick={() => setIsCameraOpen(!isCameraOpen)}
                className="flex items-center justify-between font-semibold text-foreground cursor-pointer hover:text-primary transition select-none"
              >
                <div className="flex items-center gap-2">
                  <Camera className="w-3.5 h-3.5 text-primary" />
                  <span className="text-xs font-bold text-foreground">
                    {t('cameraControls', '场景运镜控制')}
                  </span>
                </div>
                {isCameraOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                )}
              </div>

              {isCameraOpen && (
                <div className="space-y-3 pt-1 animate-in fade-in duration-150">
                  {/* 分幕标题 */}
                  <div className="space-y-1">
                    <label className="text-muted-foreground text-[10px] font-medium">
                      {t('sceneTitle', '分幕标题')}
                    </label>
                    <Input
                      value={sceneTitle}
                      onChange={(e) => onSceneTitleChange?.(e.target.value)}
                      placeholder={t('sceneTitlePlaceholder', '请输入分幕标题')}
                      className="text-xs bg-background h-8"
                    />
                  </div>

                  {/* 画幅比例切换 (Multi-Aspect Ratio Selector - Plan B) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-muted-foreground text-[10px] font-medium">
                        {t('aspectRatio', '画幅比例')}
                      </label>
                      <span className="text-[10px] font-mono text-primary font-semibold">
                        {dsl.meta?.viewport?.aspectRatio || '16:9'}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-4 gap-1 p-0.5 bg-background rounded-lg border border-border"
                      data-testid="aspect-ratio-selector"
                    >
                      {(['16:9', '16:10', '4:3', '9:16'] as const).map((ratio) => {
                        const currentRatio = dsl.meta?.viewport?.aspectRatio || '16:9';
                        const isActive = currentRatio === ratio;
                        const subLabels: Record<string, string> = {
                          '16:9': t('aspectRatioStandard', '成片'),
                          '16:10': t('aspectRatioMac', 'Mac'),
                          '4:3': t('aspectRatioPresentation', '演示'),
                          '9:16': t('aspectRatioVertical', '竖屏'),
                        };
                        return (
                          <button
                            key={ratio}
                            type="button"
                            data-testid={`aspect-ratio-btn-${ratio}`}
                            onClick={() => setAspectRatio(ratio)}
                            className={`flex flex-col items-center justify-center py-1.5 px-0.5 rounded text-[10px] transition-all ${
                              isActive
                                ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                            }`}
                          >
                            <span className="leading-none font-medium">{ratio}</span>
                            <span
                              className={`text-[8px] leading-tight mt-0.5 ${isActive ? 'text-primary-foreground/80' : 'text-muted-foreground/60'}`}
                            >
                              {subLabels[ratio]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 演播室底框与环境氛围光预设 (Studio Backdrop - ISSUE-16 Pillar 2) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-muted-foreground text-[10px] font-medium">
                        {t('studioBackdrop', 'Studio Backdrop')}
                      </label>
                      <span className="text-[10px] font-mono text-primary font-semibold">
                        {activeBackdrop}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1 p-0.5 bg-background rounded-lg border border-border"
                      data-testid="backdrop-preset-selector"
                      title={t(
                        'backdropHint',
                        'Add ambient glow, frosted acrylic frame, light gallery frame, or dark blueprint inversion for diagrams',
                      )}
                    >
                      {(
                        [
                          { id: 'none', label: t('backdropNone', 'Original') },
                          { id: 'obsidian', label: t('backdropObsidian', 'Obsidian') },
                          { id: 'frosted', label: t('backdropFrosted', 'Frosted') },
                          { id: 'blueprint-dark', label: t('backdropBlueprintDark', 'Blueprint') },
                          { id: 'light-studio', label: t('backdropLightStudio', 'Light Studio') },
                        ] as { id: DslBackdropPreset; label: string }[]
                      ).map((preset) => {
                        const isActive = activeBackdrop === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`backdrop-preset-btn-${preset.id}`}
                            onClick={() => setBackdropPreset(preset.id)}
                            className={`py-1.5 px-1 rounded text-[10px] font-medium transition-all truncate cursor-pointer ${
                              isActive
                                ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 空间运镜与 2.5D/3D 电影质感档位开关 (ISSUE-15 模块三/四 + ISS-PH4-DEC) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-muted-foreground text-[10px] font-medium">
                        {t('motionProfileLabel', 'Camera Kinematics')}
                      </label>
                      <span className="text-[10px] font-mono text-primary font-semibold">
                        {activeMotionProfile}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1 p-0.5 bg-background rounded-lg border border-border"
                      data-testid="motion-profile-selector"
                      title={t(
                        'motionProfileHint',
                        'Classic keeps 2D linear motion; Smooth enables W-Curve; Cinematic adds 2.5D gimbal tilt, Z-parallax & DoF',
                      )}
                    >
                      {(
                        [
                          { id: 'classic', label: t('motionClassic', 'Classic 2D') },
                          { id: 'smooth', label: t('motionSmooth', 'Smooth Arc') },
                          { id: 'cinematic', label: t('motionCinematic', 'Cinematic 3D') },
                        ] as { id: DslMotionProfile; label: string }[]
                      ).map((mode) => {
                        const isActive = activeMotionProfile === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            data-testid={`motion-profile-btn-${mode.id}`}
                            onClick={() => setMotionProfile(mode.id)}
                            className={`py-1.5 px-1 rounded text-[10px] font-medium transition-all truncate cursor-pointer ${
                              isActive
                                ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                            }`}
                          >
                            {mode.label}
                          </button>
                        );
                      })}
                    </div>

                    {activeCinematicCfg.enabled && (
                      <div
                        data-testid="cinematic-3d-controls"
                        className="space-y-2 pt-1.5 px-2 pb-2 rounded-lg bg-background/70 border border-primary/25"
                      >
                        <Slider
                          label={t('cinematicTiltLimit', 'Gimbal Tilt Limit')}
                          valueDisplay={`${activeCinematicCfg.maxTiltAngle.toFixed(1)}°`}
                          min="1.5"
                          max="4.5"
                          step="0.5"
                          value={activeCinematicCfg.maxTiltAngle}
                          onChange={(e) =>
                            updateCinematic3DConfig({ maxTiltAngle: parseFloat(e.target.value) })
                          }
                        />
                        <Slider
                          label={t('cinematicParallaxStrength', 'Z-Parallax Strength')}
                          valueDisplay={`${Math.round(activeCinematicCfg.parallaxStrength * 100)}%`}
                          min="0"
                          max="1.5"
                          step="0.1"
                          value={activeCinematicCfg.parallaxStrength}
                          onChange={(e) =>
                            updateCinematic3DConfig({ parallaxStrength: parseFloat(e.target.value) })
                          }
                        />
                      </div>
                    )}
                  </div>

                  {/* 双态推演视图切换器 (Dual-State Simulation View - ISSUE-16 Pillar 5) */}
                  <div className="space-y-1.5" data-testid="dual-state-simulation-section">
                    <div className="flex items-center justify-between">
                      <label className="text-muted-foreground text-[10px] font-medium">
                        {t('simulationTitle', 'Dual-State Simulation')}
                      </label>
                      <span
                        data-testid="simulation-active-label"
                        className="text-[10px] font-mono text-primary font-semibold truncate max-w-[120px]"
                      >
                        {activeSimulationVariant
                          ? activeSimulationVariant.name
                          : t('simulationBaseline', 'Baseline')}
                      </span>
                    </div>

                    {/* 一键切态条：Baseline vs Variants */}
                    <div
                      className="flex flex-wrap gap-1 p-0.5 bg-background rounded-lg border border-border"
                      data-testid="simulation-mode-selector"
                    >
                      <button
                        type="button"
                        data-testid="simulation-btn-baseline"
                        onClick={() => setActiveVariantId('baseline')}
                        className={`flex-1 min-w-[68px] py-1.5 px-1.5 rounded text-[10px] font-medium transition-all truncate cursor-pointer ${
                          !activeSimulationVariant
                            ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                        }`}
                      >
                        {t('simulationBaseline', 'Baseline')}
                      </button>
                      {projectVariants.map((variant) => {
                        const isActive = activeSimulationVariant?.id === variant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            data-testid={`simulation-btn-${variant.id}`}
                            onClick={() => setActiveVariantId(variant.id)}
                            className={`flex-1 min-w-[68px] py-1.5 px-1.5 rounded text-[10px] font-medium transition-all truncate cursor-pointer ${
                              isActive
                                ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                            }`}
                          >
                            {variant.name}
                          </button>
                        );
                      })}
                    </div>

                    {/* 推演预设模板快速注入 */}
                    <div
                      className="grid grid-cols-3 gap-1"
                      data-testid="simulation-preset-selector"
                    >
                      {(
                        [
                          { id: 'failover-drill', label: t('simulationPresetFailover', 'Failover Drill') },
                          { id: 'before-after', label: t('simulationPresetBeforeAfter', 'Before/After') },
                          { id: 'peak-load', label: t('simulationPresetPeakLoad', 'Peak Load') },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`simulation-preset-${preset.id}`}
                          onClick={() => applySimulationPresetVariant(preset.id, activeSceneIndex)}
                          className="py-1 px-1.5 rounded border border-border/70 bg-muted/30 hover:bg-muted/70 text-[10px] text-muted-foreground hover:text-foreground transition-colors truncate cursor-pointer"
                        >
                          + {preset.label}
                        </button>
                      ))}
                    </div>

                    {activeSimulationVariant && (
                      <button
                        type="button"
                        data-testid="scene-variant-bind-btn"
                        onClick={() =>
                          setSceneVariantId(
                            activeSceneIndex,
                            activeSceneObj?.variantId === activeSimulationVariant.id
                              ? 'baseline'
                              : activeSimulationVariant.id,
                          )
                        }
                        className={`w-full py-1 px-2 rounded border text-[10px] font-medium transition-colors cursor-pointer ${
                          activeSceneObj?.variantId === activeSimulationVariant.id
                            ? 'border-primary/60 bg-primary/15 text-primary'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {activeSceneObj?.variantId === activeSimulationVariant.id
                          ? t('simulationSceneBound', 'Bound to Current Scene')
                          : t('simulationBindToScene', 'Bind State to Current Scene')}
                      </button>
                    )}
                  </div>

                  {/* 分幕驻留时长 (毫秒) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-muted-foreground text-[10px] font-medium">
                        {t('sceneDuration', '分幕驻留时长 (毫秒)')}
                      </label>
                      <span className="text-[10px] font-mono text-primary font-semibold">
                        {(sceneDuration / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <Input
                      type="number"
                      data-testid="scene-duration-input"
                      value={sceneDuration}
                      step="100"
                      min="500"
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) {
                          onSceneDurationChange?.(val);
                        }
                      }}
                      className="text-xs bg-background h-8 font-mono"
                    />
                  </div>

                  {/* 一键捕获当前视野为关键帧 */}
                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="capture-camera-btn"
                    onClick={onCaptureCurrentCamera}
                    className="w-full gap-2 text-xs border-primary/40 text-primary hover:bg-primary/10 font-medium py-1.5 h-auto"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-primary" />
                    <span>{t('captureCurrentView', '捕获当前画布视角')}</span>
                  </Button>

                  {/* 运镜缩放倍率 */}
                  <Slider
                    label={t('cameraZoom', '运镜放大倍率')}
                    valueDisplay={`${cameraZoom.toFixed(1)}x`}
                    min="1.0"
                    max="3.5"
                    step="0.1"
                    value={cameraZoom}
                    onChange={(e) => onCameraZoomChange?.(parseFloat(e.target.value))}
                  />

                  {/* 水平与垂直运镜偏移精确数值调节 */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <Slider
                      label={t('cameraX', '水平偏移 (X)')}
                      valueDisplay={`${cameraX > 0 ? '+' : ''}${cameraX.toFixed(1)}%`}
                      min="-50.0"
                      max="50.0"
                      step="0.5"
                      value={cameraX}
                      onChange={(e) => onCameraXChange?.(parseFloat(e.target.value))}
                    />
                    <Slider
                      label={t('cameraY', '垂直偏移 (Y)')}
                      valueDisplay={`${cameraY > 0 ? '+' : ''}${cameraY.toFixed(1)}%`}
                      min="-50.0"
                      max="50.0"
                      step="0.5"
                      value={cameraY}
                      onChange={(e) => onCameraYChange?.(parseFloat(e.target.value))}
                    />
                  </div>

                  {/* 一键居中复位 */}
                  <div className="pt-1 flex items-center justify-between border-t border-border/50">
                    <span className="text-[10px] text-muted-foreground">
                      {t('resetCenterTip', '重置镜头焦点为全景居中')}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      data-testid="reset-camera-center-btn"
                      onClick={onCameraReset}
                      className="h-7 text-[11px] gap-1 text-muted-foreground hover:text-foreground px-2"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{t('resetCenter', '镜头居中复位')}</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* 1.2 分幕旁白与配音独立卡片 (Voiceover & TTS) */}
            <div
              className="space-y-3 bg-muted/20 border border-border rounded-xl p-3"
              data-testid="scene-voiceover-panel"
            >
              <div
                onClick={() => setIsVoiceoverOpen(!isVoiceoverOpen)}
                className="flex items-center justify-between font-semibold text-foreground cursor-pointer hover:text-primary transition select-none"
              >
                <div className="flex items-center gap-2">
                  <Mic className="w-3.5 h-3.5 text-[var(--ff-ai-text)]" />
                  <span className="text-xs font-bold text-foreground">
                    {t('sceneVoiceoverTitle', '分幕旁白与配音')}
                  </span>
                  {sceneVoiceoverScript.trim() && (
                    <span className="text-[9px] px-1.5 py-0.5 font-mono rounded font-semibold bg-[var(--ff-ai-bg)] text-[var(--ff-ai-text)] border border-[var(--ff-ai-border)]">
                      {t('charCount', {
                        count: sceneVoiceoverScript.trim().length,
                        defaultValue: '{{count}} 字',
                      })}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {onOpenVoiceoverSettings && (
                    <button
                      type="button"
                      data-testid="open-tts-settings-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenVoiceoverSettings();
                      }}
                      className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted/60 transition"
                      title={t('settingsTitle', '配音设置')}
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isVoiceoverOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                </div>
              </div>

              {isVoiceoverOpen && (
                <div className="space-y-2 pt-1 animate-in fade-in duration-150">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-muted-foreground text-[10px] font-medium">
                        {t('sceneVoiceoverLabel')}
                      </label>
                    </div>
                    <textarea
                      data-testid="scene-voiceover-script-input"
                      rows={3}
                      value={sceneVoiceoverScript}
                      onChange={(e) => onSceneVoiceoverScriptChange?.(e.target.value)}
                      placeholder={t('sceneVoiceoverPlaceholder')}
                      className="w-full text-xs bg-background border border-border rounded-md p-2 text-foreground focus:outline-none focus:border-primary resize-none placeholder:text-muted-foreground/60 leading-relaxed"
                    />
                    {ttsPreview ? (
                      <div
                        data-testid="tts-preview-controller"
                        className="flex items-center justify-between gap-1.5 p-1.5 bg-[var(--ff-ai-bg)] border border-[var(--ff-ai-border)] rounded-md text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Button
                            size="sm"
                            variant="ghost"
                            data-testid="tts-preview-toggle-btn"
                            onClick={ttsPreview.isPlaying ? onStopPreviewTTS : onPlayPreviewTTS}
                            className="h-6 w-6 p-0 text-[var(--ff-ai-text)] hover:bg-[var(--ff-ai-bg-hover)] flex-shrink-0"
                            title={ttsPreview.isPlaying ? t('stopPreviewTTS') : t('playPreviewTTS')}
                          >
                            {ttsPreview.isPlaying ? (
                              <Square className="w-3 h-3 fill-current" />
                            ) : (
                              <Play className="w-3 h-3 fill-current" />
                            )}
                          </Button>
                          <div className="flex flex-col text-[10px] leading-tight min-w-0">
                            <span className="text-foreground/90 font-medium truncate">
                              {ttsPreview.isPlaying ? t('ttsPlaying') : t('ttsReady')}
                            </span>
                            <span className="text-muted-foreground font-mono text-[9px]">
                              {t('suggestedDuration')}:{' '}
                              {(ttsPreview.adaptedDuration / 1000).toFixed(1)}s
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Button
                            size="sm"
                            data-testid="tts-apply-btn"
                            onClick={onApplySceneTTS}
                            className="h-6 px-2 text-[11px] gap-1 bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600 text-white font-medium shadow-keycap"
                            title={t('applyTTSTip')}
                          >
                            <Check className="w-3 h-3" />
                            <span>{t('applyTTS')}</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            data-testid="tts-dismiss-btn"
                            onClick={onDismissSceneTTS}
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground hover:bg-background/40"
                            title={t('dismissTTS')}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      </div>
                    ) : onSynthesizeSceneTTS ? (
                      <Button
                        size="sm"
                        variant="ai"
                        data-testid="synthesize-scene-tts-btn"
                        onClick={onSynthesizeSceneTTS}
                        disabled={isSingleTtsLoading}
                        title={t('synthesizeSceneTTSTip')}
                        className="w-full gap-1.5 text-xs h-7"
                      >
                        <Sparkles
                          className={`w-3.5 h-3.5 ${isSingleTtsLoading ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {isSingleTtsLoading ? t('synthesizingSceneTTS') : t('synthesizeSceneTTS')}
                        </span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>

            {/* 1.3 标定助手常驻控制面板 (Calibration Assistant HUD) */}
            <div
              className="space-y-3 bg-muted/20 border border-border rounded-xl p-3"
              data-testid="calibration-assistant-panel"
            >
              <div
                onClick={() => setIsCalibrationOpen(!isCalibrationOpen)}
                className="flex items-center justify-between font-semibold text-foreground cursor-pointer hover:text-primary transition select-none"
              >
                <div className="flex items-center gap-2">
                  <Target className="w-3.5 h-3.5 text-primary animate-pulse" />
                  <span className="text-xs font-bold text-primary">
                    {t('calibrationTitle', '标定助手 (HUD)')}
                  </span>
                </div>
                {isCalibrationOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-primary" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </div>

              {isCalibrationOpen && (
                <div className="space-y-3 pt-1 animate-in fade-in duration-150">
                  {/* 智能边缘贴合开关 */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-muted/40 border border-border/60">
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-primary" />
                        <span>{t('smartSnap', '智能边缘吸附')}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {t('smartSnapDesc', '框选时自动贴合图元边缘')}
                      </p>
                    </div>
                    <label
                      className="relative inline-flex items-center cursor-pointer"
                      data-testid="smart-snap-switch"
                    >
                      <input
                        type="checkbox"
                        data-testid="smart-snap-input"
                        checked={isSmartSnapEnabled}
                        onChange={onToggleSmartSnap}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
                    </label>
                  </div>

                  {/* 激光十字准星开关 */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-muted/40 border border-border/60">
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Crosshair className="w-3.5 h-3.5 text-primary" />
                        <span>{t('laserCrosshair', '十字激光准星')}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {t('laserCrosshairDesc', '在画布显示 X/Y 轴全屏辅助对齐线')}
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isCrosshairEnabled}
                        onChange={onToggleCrosshair}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-primary"></div>
                    </label>
                  </div>

                  {/* 复制光标坐标 JSON 快捷键提示与一键复制卡片 */}
                  <div
                    onClick={copyCoordinatesJson}
                    className={`flex items-center justify-between p-2 rounded-lg border transition cursor-pointer select-none ${
                      hasCopiedCoords
                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                        : 'bg-muted/40 hover:bg-muted/70 border-border/60 text-muted-foreground hover:text-foreground'
                    }`}
                    title={t('clickToCopyOrShortcut', '点击或按快捷键复制当前坐标 JSON')}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-medium">
                      {hasCopiedCoords ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-primary" />
                      )}
                      <span>
                        {hasCopiedCoords
                          ? t('copiedJson', '坐标已复制')
                          : t('copyCoordsTip', '复制光标坐标 JSON')}
                      </span>
                    </div>
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-background/80 rounded border border-border text-foreground font-semibold shadow-xs">
                      {isMac ? '⌥ C' : 'Alt+C'}
                    </kbd>
                  </div>
                </div>
              )}
            </div>

            {/* 1.3 图元层级列表 (Layer Hierarchy List - 场景维度常驻) */}
            {renderLayerHierarchyList()}
          </div>
        )}

        {/* =========================================================================
            TAB 2: 🎨 图元属性 (Polymorphic Element Cards & Layer Hierarchy)
           ========================================================================= */}
        {activeTab === 'elements' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            {/* 2.1 多态专属可视化控制卡片 */}
            {/* Case A: 选中 Box */}
            {selectedBox && (
              <div className="space-y-3 bg-muted/40 border border-primary/30 rounded-xl p-3 shadow-md animate-in fade-in duration-150">
                <div className="flex items-center justify-between font-semibold text-foreground border-b border-border/50 pb-2">
                  <div className="flex items-center gap-1.5 text-primary text-xs font-bold">
                    <Square className="w-3.5 h-3.5 text-primary" />
                    <span>{t('boxSettings', '方框属性')}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CopyableIdBadge id={selectedBox.id} />
                    {onDeleteElement && (
                      <button
                        type="button"
                        onClick={() => onDeleteElement(selectedBox.id)}
                        className="p-1 hover:bg-destructive/20 text-muted-foreground hover:text-destructive rounded transition cursor-pointer"
                        title={t('deleteElement', '删除图元')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 尺寸与坐标读数 */}
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono bg-background/80 p-2 rounded-lg border border-border text-muted-foreground select-text">
                  <div>
                    X: <span className="text-foreground font-semibold cursor-text">{selectedBox.x}px</span>
                  </div>
                  <div>
                    Y: <span className="text-foreground font-semibold cursor-text">{selectedBox.y}px</span>
                  </div>
                  <div>
                    W: <span className="text-foreground font-semibold cursor-text">{selectedBox.width}px</span>
                  </div>
                  <div>
                    H: <span className="text-foreground font-semibold cursor-text">{selectedBox.height}px</span>
                  </div>
                </div>

                {/* 描边粗细 Slider */}
                <Slider
                  label={t('strokeWidth', '描边粗细')}
                  valueDisplay={`${selectedBox.style?.strokeWidth || 6} px`}
                  min="1"
                  max="14"
                  step="1"
                  value={selectedBox.style?.strokeWidth || 6}
                  onChange={(e) =>
                    updateElementStyle(selectedBox.id, { strokeWidth: parseFloat(e.target.value) })
                  }
                />

                {/* 边框圆角 Slider */}
                <Slider
                  label={t('cornerRadius', '边框圆角')}
                  valueDisplay={`${selectedBox.rx !== undefined ? selectedBox.rx : 16} px`}
                  min="0"
                  max="32"
                  step="1"
                  value={selectedBox.rx !== undefined ? selectedBox.rx : 16}
                  onChange={(e) =>
                    updateElementStyle(selectedBox.id, { rx: parseFloat(e.target.value) })
                  }
                />

                {/* 霓虹发光滤镜开关 */}
                <div className="pt-1 border-t border-border/50 flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-primary" />
                    <span>{t('neonGlow', '霓虹外发光滤镜')}</span>
                  </span>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedBox.style?.glow !== false}
                      onChange={(e) =>
                        updateElementStyle(selectedBox.id, { glow: e.target.checked })
                      }
                      className="cursor-pointer accent-primary w-3.5 h-3.5 rounded"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Case B: 选中 Path */}
            {selectedPath && (
              <div className="space-y-3 bg-muted/40 border border-primary/30 rounded-xl p-3 shadow-md animate-in fade-in duration-150">
                <div className="flex items-center justify-between font-semibold text-foreground border-b border-border/50 pb-2">
                  <div className="flex items-center gap-1.5 text-primary text-xs font-bold">
                    <Zap className="w-3.5 h-3.5 text-primary" />
                    <span>{t('pathSettings', '连线高级参数')}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CopyableIdBadge id={selectedPath.id} />
                    {onDeleteElement && (
                      <button
                        type="button"
                        onClick={() => onDeleteElement(selectedPath.id)}
                        className="p-1 hover:bg-destructive/20 text-muted-foreground hover:text-destructive rounded transition cursor-pointer"
                        title={t('deleteElement', '删除图元')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 动画流动模式选择 */}
                <div className="space-y-1.5">
                  <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                    <span>{t('flowMode', '动画流动模式')}</span>
                    <span className="font-mono text-primary uppercase text-[10px]">
                      {selectedPath.style?.mode || 'draw'}
                    </span>
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-background p-1 rounded-lg border border-border">
                    {PATH_FLOW_MODES.map((m) => {
                      const isActive = (selectedPath.style?.mode || 'draw') === m.id;
                      const label =
                        m.id === 'stream'
                          ? t('modeStream', m.label)
                          : m.id === 'draw'
                            ? t('modeDraw', m.label)
                            : t('modePulse', m.label);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateElementStyle(selectedPath.id, { mode: m.id })}
                          className={`text-[10px] py-1 px-1 rounded font-medium transition cursor-pointer text-center truncate ${
                            isActive
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                          }`}
                          title={m.desc}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 线条粗细调节 */}
                <Slider
                  label={t('strokeWidth', '描边粗细')}
                  valueDisplay={`${selectedPath.style?.strokeWidth || 5} px`}
                  min="1"
                  max="14"
                  step="1"
                  value={selectedPath.style?.strokeWidth || 5}
                  onChange={(e) =>
                    updateElementStyle(selectedPath.id, { strokeWidth: parseFloat(e.target.value) })
                  }
                />

                {/* 流光速度调节 (仅在 stream 模式下显示) */}
                {selectedPath.style?.mode === 'stream' && (
                  <Slider
                    label={t('flowSpeed', '流光速度倍率')}
                    valueDisplay={`${(selectedPath.style?.flowSpeed || 1.8).toFixed(1)}x`}
                    min="0.5"
                    max="5.0"
                    step="0.1"
                    value={selectedPath.style?.flowSpeed || 1.8}
                    onChange={(e) =>
                      updateElementStyle(selectedPath.id, { flowSpeed: parseFloat(e.target.value) })
                    }
                  />
                )}

                {/* 霓虹光晕开关 */}
                <div className="pt-1 border-t border-border/50 flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-primary" />
                    <span>{t('neonGlow', '霓虹外发光滤镜')}</span>
                  </span>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedPath.style?.glow !== false}
                      onChange={(e) =>
                        updateElementStyle(selectedPath.id, { glow: e.target.checked })
                      }
                      className="cursor-pointer accent-primary w-3.5 h-3.5 rounded"
                    />
                  </label>
                </div>

                {/* 端点拓扑信息 */}
                {(selectedPath.from || selectedPath.to) && (
                  <div className="text-[9px] font-mono text-muted-foreground bg-background/80 p-2 rounded-lg border border-border flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[10px] text-primary/80 font-sans pb-0.5 border-b border-border/40">
                      <span>端点拓扑</span>
                      <span className="text-[9px] text-muted-foreground">
                        可直接在画布中拖拽端点吸附重连
                      </span>
                    </div>
                    <div className="truncate pt-0.5">
                      {t('startPoint', '起点')}:{' '}
                      <span className="text-foreground font-semibold">
                        {selectedPath.from || t('freeBezier', '自由贝塞尔')}
                      </span>
                    </div>
                    <div className="truncate">
                      {t('endPoint', '终点')}:{' '}
                      <span className="text-foreground font-semibold">
                        {selectedPath.to || t('freeBezier', '自由贝塞尔')}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Case C: 选中 Dot */}
            {selectedDot && (
              <div className="space-y-3 bg-muted/40 border border-primary/30 rounded-xl p-3 shadow-md animate-in fade-in duration-150">
                <div className="flex items-center justify-between font-semibold text-foreground border-b border-border/50 pb-2">
                  <div className="flex items-center gap-1.5 text-primary text-xs font-bold">
                    <CircleDot className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t('dotSettings', '脉冲圆点属性')}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CopyableIdBadge id={selectedDot.id} />
                    {onDeleteElement && (
                      <button
                        type="button"
                        onClick={() => onDeleteElement(selectedDot.id)}
                        className="p-1 hover:bg-destructive/20 text-muted-foreground hover:text-destructive rounded transition cursor-pointer"
                        title={t('deleteElement', '删除图元')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 圆心坐标调节 */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                      <span>{t('coordX', 'CX (X 坐标)')}</span>
                      <span className="font-mono text-amber-400 font-bold text-[10px]">px</span>
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={viewport.width}
                      value={selectedDot.cx}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        updateDotPosition(selectedDot.id, { cx: val, cy: selectedDot.cy });
                      }}
                      className="text-xs bg-background h-7 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                      <span>{t('coordY', 'CY (Y 坐标)')}</span>
                      <span className="font-mono text-amber-400 font-bold text-[10px]">px</span>
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={viewport.height}
                      value={selectedDot.cy}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        updateDotPosition(selectedDot.id, { cx: selectedDot.cx, cy: val });
                      }}
                      className="text-xs bg-background h-7 font-mono"
                    />
                  </div>
                </div>

                {/* 半径大小调节 */}
                <Slider
                  label={t('dotRadius', '圆点半径')}
                  valueDisplay={`${selectedDot.r !== undefined ? selectedDot.r : 8} px`}
                  min="4"
                  max="30"
                  step="1"
                  value={selectedDot.r !== undefined ? selectedDot.r : 8}
                  onChange={(e) =>
                    updateElementStyle(selectedDot.id, { r: parseFloat(e.target.value) })
                  }
                />

                {/* 动态呼吸脉冲开关 */}
                <div className="pt-1 border-t border-border/50 flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-amber-400" />
                    <span>{t('dotPulse', '0.85x~1.25x 呼吸脉冲')}</span>
                  </span>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedDot.style?.pulse !== false}
                      onChange={(e) =>
                        updateElementStyle(selectedDot.id, { pulse: e.target.checked })
                      }
                      className="cursor-pointer accent-primary w-3.5 h-3.5 rounded"
                    />
                  </label>
                </div>

                {/* 霓虹外发光开关 */}
                <div className="pt-1 border-t border-border/50 flex items-center justify-between">
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-primary" />
                    <span>{t('neonGlow', '霓虹外发光滤镜')}</span>
                  </span>
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedDot.style?.glow !== false}
                      onChange={(e) =>
                        updateElementStyle(selectedDot.id, { glow: e.target.checked })
                      }
                      className="cursor-pointer accent-primary w-3.5 h-3.5 rounded"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Case D: 选中 Callout */}
            {selectedCallout && (
              <div className="space-y-3 bg-muted/40 border border-primary/30 rounded-xl p-3 shadow-md animate-in fade-in duration-150">
                <div className="flex items-center justify-between font-semibold text-foreground border-b border-border/50 pb-2">
                  <div className="flex items-center gap-1.5 text-sky-400 text-xs font-bold">
                    <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                    <span>{t('calloutSettings', '解说气泡属性')}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CopyableIdBadge id={selectedCallout.id} />
                    {onDeleteElement && (
                      <button
                        type="button"
                        onClick={() => onDeleteElement(selectedCallout.id)}
                        className="p-1 hover:bg-destructive/20 text-muted-foreground hover:text-destructive rounded transition cursor-pointer"
                        title={t('deleteElement', '删除图元')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 气泡标题 / 徽章文本 */}
                <div className="space-y-1">
                  <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                    <span>{t('calloutTitle', '徽章标题')}</span>
                    <span className="font-mono text-sky-400 font-bold text-[10px] uppercase">
                      {selectedCallout.theme || 'blue'}
                    </span>
                  </label>
                  <Input
                    value={selectedCallout.title}
                    onChange={(e) => updateCallout(selectedCallout.id, { title: e.target.value })}
                    placeholder="请输入气泡标题..."
                    className="text-xs bg-background h-8 font-medium"
                  />
                </div>

                {/* 主题配色切换 */}
                <div className="space-y-1.5">
                  <label className="text-muted-foreground text-[10px] font-medium">
                    {t('calloutTheme', '视觉主题配色')}
                  </label>
                  <div className="grid grid-cols-5 gap-1 bg-background p-1 rounded-lg border border-border">
                    {[
                      { id: 'blue', label: '科技蓝', color: '#38bdf8' },
                      { id: 'green', label: '高可用', color: '#34d399' },
                      { id: 'amber', label: '预警黄', color: '#fbbf24' },
                      { id: 'pink', label: '品红', color: '#f472b6' },
                      { id: 'purple', label: '霓虹紫', color: '#a855f7' },
                    ].map((thm) => {
                      const isActive = (selectedCallout.theme || 'blue') === thm.id;
                      return (
                        <button
                          key={thm.id}
                          type="button"
                          onClick={() => updateCallout(selectedCallout.id, { theme: thm.id })}
                          className={`text-[9px] py-1 px-0.5 rounded font-medium transition cursor-pointer flex flex-col items-center gap-1 ${
                            isActive
                              ? 'bg-primary/20 text-primary border border-primary/40 font-bold shadow-sm'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: thm.color }}
                          />
                          <span className="truncate">{thm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 正文解说描述 */}
                <div className="space-y-1">
                  <label className="text-muted-foreground text-[10px] font-medium">
                    {t('calloutDesc', '正文解说描述')}
                  </label>
                  <textarea
                    value={selectedCallout.desc}
                    onChange={(e) => updateCallout(selectedCallout.id, { desc: e.target.value })}
                    placeholder="输入架构原理解说、协议说明或高并发应对策略..."
                    rows={3}
                    className="w-full text-xs bg-background border border-border rounded-md p-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none leading-relaxed"
                  />
                </div>

                {/* 字体大小微调 (Font Size Controls) */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/50">
                  <Slider
                    label={t('calloutFontSize', '正文字体大小')}
                    valueDisplay={`${selectedCallout.style?.fontSize || 12} px`}
                    min="10"
                    max="36"
                    step="1"
                    value={selectedCallout.style?.fontSize || 12}
                    onChange={(e) =>
                      updateCallout(selectedCallout.id, {
                        style: {
                          ...(selectedCallout.style || {}),
                          fontSize: parseFloat(e.target.value),
                        },
                      })
                    }
                  />
                  <Slider
                    label={t('calloutTitleFontSize', '标题徽章大小')}
                    valueDisplay={`${selectedCallout.style?.titleFontSize || 11} px`}
                    min="9"
                    max="32"
                    step="1"
                    value={selectedCallout.style?.titleFontSize || 11}
                    onChange={(e) =>
                      updateCallout(selectedCallout.id, {
                        style: {
                          ...(selectedCallout.style || {}),
                          titleFontSize: parseFloat(e.target.value),
                        },
                      })
                    }
                  />
                </div>

                {/* 卡片最大宽度调节 */}
                <Slider
                  label={t('calloutMaxWidth', '气泡最大宽度')}
                  valueDisplay={`${selectedCallout.style?.maxWidth || 320} px`}
                  min="200"
                  max="800"
                  step="10"
                  value={selectedCallout.style?.maxWidth || 320}
                  onChange={(e) =>
                    updateCallout(selectedCallout.id, {
                      style: {
                        ...(selectedCallout.style || {}),
                        maxWidth: parseFloat(e.target.value),
                      },
                    })
                  }
                />

                {/* 坐标精确微调 */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                      <span>{t('calloutPosX', '左偏移 (Left)')}</span>
                      <span className="font-mono text-sky-400 font-bold text-[10px]">px</span>
                    </label>
                    <Input
                      type="number"
                      value={parseInt(selectedCallout.position.left) || 0}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        updateCallout(selectedCallout.id, {
                          position: { ...selectedCallout.position, left: `${val}px` },
                        });
                      }}
                      className="text-xs bg-background h-7 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                      <span>{t('calloutPosY', '上偏移 (Top)')}</span>
                      <span className="font-mono text-sky-400 font-bold text-[10px]">px</span>
                    </label>
                    <Input
                      type="number"
                      value={parseInt(selectedCallout.position.top) || 0}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        updateCallout(selectedCallout.id, {
                          position: { ...selectedCallout.position, top: `${val}px` },
                        });
                      }}
                      className="text-xs bg-background h-7 font-mono"
                    />
                  </div>
                </div>

                {/* 关联目标框元 (Target Box Binding) */}
                <div className="space-y-1.5 pt-1 border-t border-border/50">
                  <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                    <span>{t('calloutTargetBox', '关联目标框元')}</span>
                    {selectedCallout.targetBoxId && (
                      <span className="font-mono text-emerald-400 text-[10px]">已绑定</span>
                    )}
                  </label>
                  <select
                    data-testid="callout-target-box-select"
                    value={selectedCallout.targetBoxId || ''}
                    onChange={(e) => {
                      const boxId = e.target.value || undefined;
                      if (!boxId) {
                        updateCallout(selectedCallout.id, {
                          targetBoxId: undefined,
                          docking: { mode: 'absolute' },
                          style: { transformOrigin: undefined },
                        });
                        return;
                      }
                      const newBox = (dsl.elements?.boxes || []).find((b) => b.id === boxId);
                      if (newBox) {
                        const anchor =
                          selectedCallout.docking?.anchor ||
                          pickBestDockingAnchor(
                            newBox,
                            undefined,
                            dsl.meta.viewport.width,
                            dsl.meta.viewport.height,
                          );
                        const dockUpdate = computeSmartDockingUpdate(
                          selectedCallout,
                          newBox,
                          anchor,
                          undefined,
                          dsl.meta.viewport.width,
                          dsl.meta.viewport.height,
                        );
                        updateCallout(selectedCallout.id, dockUpdate);
                      } else {
                        updateCallout(selectedCallout.id, { targetBoxId: boxId });
                      }
                    }}
                    className="w-full text-xs bg-background border border-border rounded-md px-2 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="">{t('calloutNoTarget', '无绑定 (自由浮动)')}</option>
                    {(dsl.elements?.boxes || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        📦 {b.id} ({b.width}×{b.height} @ {b.x},{b.y})
                      </option>
                    ))}
                  </select>

                  {/* 4 向智能停靠控制与相对吸附开关 */}
                  {selectedCallout.targetBoxId &&
                    (() => {
                      const tBox = (dsl.elements?.boxes || []).find(
                        (b) => b.id === selectedCallout.targetBoxId,
                      );
                      if (!tBox) return null;
                      const isRelative = selectedCallout.docking?.mode === 'relative';
                      const activeAnchor = selectedCallout.docking?.anchor;
                      const anchors: Array<{ id: CalloutDockingAnchor; label: string; arrow: string }> = [
                        { id: 'top', label: t('calloutDockTop', '上方'), arrow: '⬆️' },
                        { id: 'bottom', label: t('calloutDockBottom', '下方'), arrow: '⬇️' },
                        { id: 'left', label: t('calloutDockLeft', '左侧'), arrow: '⬅️' },
                        { id: 'right', label: t('calloutDockRight', '右侧'), arrow: '➡️' },
                      ];

                      return (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between gap-1 text-[9px] text-muted-foreground">
                            <span>{t('calloutDockModeLabel', '位置吸附模式')}</span>
                            <div className="flex rounded border border-border overflow-hidden">
                              <button
                                type="button"
                                data-testid="callout-dock-mode-relative"
                                onClick={() => {
                                  const dockUpdate = computeSmartDockingUpdate(
                                    selectedCallout,
                                    tBox,
                                    activeAnchor ||
                                      pickBestDockingAnchor(
                                        tBox,
                                        undefined,
                                        dsl.meta.viewport.width,
                                        dsl.meta.viewport.height,
                                      ),
                                    undefined,
                                    dsl.meta.viewport.width,
                                    dsl.meta.viewport.height,
                                  );
                                  updateCallout(selectedCallout.id, dockUpdate);
                                }}
                                className={`px-1.5 py-0.5 cursor-pointer transition ${
                                  isRelative
                                    ? 'bg-primary text-primary-foreground font-semibold'
                                    : 'bg-background hover:bg-muted text-muted-foreground'
                                }`}
                              >
                                {t('calloutDockRelative', '框元相对吸附')}
                              </button>
                              <button
                                type="button"
                                data-testid="callout-dock-mode-absolute"
                                onClick={() => {
                                  const resolved = resolveCalloutPosition(
                                    selectedCallout,
                                    dsl.elements?.boxes || [],
                                    undefined,
                                    dsl.meta.viewport.width,
                                    dsl.meta.viewport.height,
                                  );
                                  updateCallout(selectedCallout.id, {
                                    position: { left: `${resolved.x}px`, top: `${resolved.y}px` },
                                    docking: { mode: 'absolute' },
                                    style: { transformOrigin: undefined },
                                  });
                                }}
                                className={`px-1.5 py-0.5 cursor-pointer transition ${
                                  !isRelative
                                    ? 'bg-secondary text-secondary-foreground font-semibold'
                                    : 'bg-background hover:bg-muted text-muted-foreground'
                                }`}
                              >
                                {t('calloutDockAbsolute', '画布绝对坐标')}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1">
                            {anchors.map((a) => {
                              const isCurrent = isRelative && activeAnchor === a.id;
                              return (
                                <button
                                  key={a.id}
                                  type="button"
                                  data-testid={`callout-dock-btn-${a.id}`}
                                  onClick={() => {
                                    const dockUpdate = computeSmartDockingUpdate(
                                      selectedCallout,
                                      tBox,
                                      a.id,
                                      undefined,
                                      dsl.meta.viewport.width,
                                      dsl.meta.viewport.height,
                                    );
                                    updateCallout(selectedCallout.id, dockUpdate);
                                  }}
                                  className={`text-[9px] py-1 px-1 rounded border transition cursor-pointer flex items-center justify-center gap-0.5 ${
                                    isCurrent
                                      ? 'bg-primary/15 border-primary text-primary font-semibold'
                                      : 'bg-secondary/80 hover:bg-secondary text-secondary-foreground border-border'
                                  }`}
                                >
                                  <span>{a.arrow}</span>
                                  <span>{a.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                  <button
                    type="button"
                    data-testid="callout-reset-typography-btn"
                    onClick={() => {
                      const viewportDefault = calculateAdaptiveCalloutStyle({
                        viewportWidth: dsl.meta.viewport.width,
                        viewportHeight: dsl.meta.viewport.height,
                      });
                      updateCallout(selectedCallout.id, { style: viewportDefault });
                    }}
                    className="w-full mt-1 text-[9px] bg-primary/10 hover:bg-primary/20 text-primary py-1 px-2 rounded border border-primary/30 transition cursor-pointer flex items-center justify-center gap-1 font-medium"
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>{t('calloutResetDefaultStyle', '恢复默认规范排版')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Case E: 选中 Image */}
            {selectedImage && (
              <div className="space-y-3 bg-muted/40 border border-pink-500/30 rounded-xl p-3 shadow-md animate-in fade-in duration-150">
                <div className="flex items-center justify-between font-semibold text-foreground border-b border-border/50 pb-2">
                  <div className="flex items-center gap-1.5 text-pink-400 text-xs font-bold">
                    <ImageIcon className="w-3.5 h-3.5 text-pink-400" />
                    <span>{t('imageSettings', '动态插图属性')}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CopyableIdBadge id={selectedImage.id} />
                    {onDeleteElement && (
                      <button
                        type="button"
                        onClick={() => onDeleteElement(selectedImage.id)}
                        className="p-1 hover:bg-destructive/20 text-muted-foreground hover:text-destructive rounded transition cursor-pointer"
                        title={t('deleteElement', '删除图元')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 缩略图预览与快速更换 */}
                <div className="space-y-1.5">
                  <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                    <span>{t('imagePreview', '图片预览')}</span>
                    <button
                      type="button"
                      disabled={isUploadingImage}
                      onClick={() => imageFileInputRef.current?.click()}
                      className="text-[10px] text-pink-400 hover:text-pink-300 flex items-center gap-1 cursor-pointer font-medium disabled:opacity-50"
                    >
                      {isUploadingImage ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>{t('uploading', '上传中...')}</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3 h-3" />
                          <span>{t('uploadNewImage', '本地上传')}</span>
                        </>
                      )}
                    </button>
                  </label>

                  <input
                    ref={imageFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;

                      let finalUrl = '';
                      const workspaceId = getActiveWorkspaceId();
                      if (isUserAuthenticated() && workspaceId) {
                        try {
                          setIsUploadingImage(true);
                          finalUrl = await uploadBlobToCloud(
                            file,
                            file.name || 'overlay.png',
                            RequestPresignedUploadDtoType.OVERLAY_IMAGE,
                            workspaceId,
                          );
                        } catch (err) {
                          console.warn('[RightInspector] Cloud upload failed, fallback to local dataURL:', err);
                        } finally {
                          setIsUploadingImage(false);
                        }
                      }

                      if (!finalUrl) {
                        const reader = new FileReader();
                        reader.onload = (loadEvt) => {
                          const res = loadEvt.target?.result as string;
                          if (res) {
                            const img = new Image();
                            img.onload = () => {
                              updateImage(selectedImage.id, {
                                url: res,
                                width: img.naturalWidth > 0 ? img.naturalWidth : selectedImage.width,
                                height:
                                  img.naturalHeight > 0 ? img.naturalHeight : selectedImage.height,
                              });
                            };
                            img.src = res;
                          }
                        };
                        reader.readAsDataURL(file);
                        return;
                      }

                      const img = new Image();
                      img.onload = () => {
                        updateImage(selectedImage.id, {
                          url: finalUrl,
                          width: img.naturalWidth > 0 ? img.naturalWidth : selectedImage.width,
                          height:
                            img.naturalHeight > 0 ? img.naturalHeight : selectedImage.height,
                        });
                      };
                      img.src = finalUrl;
                    }}
                  />

                  <div className="relative rounded-lg overflow-hidden border border-border bg-background/80 flex items-center justify-center p-2 min-h-[90px] max-h-[140px]">
                    <img
                      src={selectedImage.url}
                      alt={selectedImage.id}
                      className="max-h-28 object-contain rounded"
                      style={{
                        borderRadius: `${selectedImage.style?.borderRadius || 0}px`,
                      }}
                    />
                  </div>

                  {/* URL 输入框 */}
                  <div className="space-y-1 pt-1">
                    <label className="text-muted-foreground text-[10px] font-medium">
                      {t('imageUrl', '图片地址 URL')}
                    </label>
                    <Input
                      value={selectedImage.url}
                      onChange={(e) => updateImage(selectedImage.id, { url: e.target.value })}
                      placeholder={t(
                        'imageUrlPlaceholder',
                        '输入图片 URL (http:// 或 /asset.png)...',
                      )}
                      className="text-xs bg-background h-7 font-mono truncate"
                    />
                  </div>
                </div>

                {/* 几何坐标与尺寸微调 */}
                <div className="space-y-2 pt-1 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground text-[10px] font-medium">
                      {t('imageDimensions', '尺寸与几何位置')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsAspectLocked(!isAspectLocked)}
                        className={`text-[9px] px-1.5 py-0.5 rounded border transition cursor-pointer flex items-center gap-1 ${
                          isAspectLocked
                            ? 'bg-pink-500/20 text-pink-400 border-pink-500/40 font-medium'
                            : 'text-muted-foreground border-border hover:bg-muted'
                        }`}
                        title={t('lockAspectRatio', '锁定等比缩放')}
                      >
                        {isAspectLocked ? (
                          <Lock className="w-2.5 h-2.5" />
                        ) : (
                          <Unlock className="w-2.5 h-2.5" />
                        )}
                        <span>{isAspectLocked ? '等比锁定' : '自由比例'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const testImg = new Image();
                          testImg.onload = () => {
                            if (testImg.naturalWidth > 0 && testImg.naturalHeight > 0) {
                              updateImage(selectedImage.id, {
                                width: testImg.naturalWidth,
                                height: testImg.naturalHeight,
                              });
                            }
                          };
                          testImg.src = selectedImage.url;
                        }}
                        className="text-[9px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer flex items-center gap-1"
                        title={t('resetNaturalSize', '恢复原始物理尺寸')}
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>原尺寸</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                        <span>X 坐标</span>
                        <span className="font-mono text-pink-400 font-bold text-[10px]">px</span>
                      </label>
                      <Input
                        type="number"
                        value={selectedImage.x}
                        onChange={(e) =>
                          updateImage(selectedImage.id, { x: parseInt(e.target.value) || 0 })
                        }
                        className="text-xs bg-background h-7 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                        <span>Y 坐标</span>
                        <span className="font-mono text-pink-400 font-bold text-[10px]">px</span>
                      </label>
                      <Input
                        type="number"
                        value={selectedImage.y}
                        onChange={(e) =>
                          updateImage(selectedImage.id, { y: parseInt(e.target.value) || 0 })
                        }
                        className="text-xs bg-background h-7 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                        <span>宽度 (W)</span>
                        <span className="font-mono text-pink-400 font-bold text-[10px]">px</span>
                      </label>
                      <Input
                        type="number"
                        min={20}
                        value={selectedImage.width}
                        onChange={(e) => {
                          const newW = Math.max(20, parseInt(e.target.value) || 20);
                          if (isAspectLocked && selectedImage.width > 0) {
                            const ratio = selectedImage.height / selectedImage.width;
                            updateImage(selectedImage.id, {
                              width: newW,
                              height: Math.round(newW * ratio),
                            });
                          } else {
                            updateImage(selectedImage.id, { width: newW });
                          }
                        }}
                        className="text-xs bg-background h-7 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                        <span>高度 (H)</span>
                        <span className="font-mono text-pink-400 font-bold text-[10px]">px</span>
                      </label>
                      <Input
                        type="number"
                        min={20}
                        value={selectedImage.height}
                        onChange={(e) => {
                          const newH = Math.max(20, parseInt(e.target.value) || 20);
                          if (isAspectLocked && selectedImage.height > 0) {
                            const ratio = selectedImage.width / selectedImage.height;
                            updateImage(selectedImage.id, {
                              height: newH,
                              width: Math.round(newH * ratio),
                            });
                          } else {
                            updateImage(selectedImage.id, { height: newH });
                          }
                        }}
                        className="text-xs bg-background h-7 font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* 样式属性调节 */}
                <div className="space-y-2 pt-1 border-t border-border/50">
                  {/* 圆角大小 Slider */}
                  <Slider
                    label={t('imageBorderRadius', '插图圆角')}
                    valueDisplay={`${selectedImage.style?.borderRadius ?? 16} px`}
                    min="0"
                    max="64"
                    step="1"
                    value={selectedImage.style?.borderRadius ?? 16}
                    onChange={(e) =>
                      updateImage(selectedImage.id, {
                        style: {
                          ...(selectedImage.style || {}),
                          borderRadius: parseFloat(e.target.value),
                        },
                      })
                    }
                  />

                  {/* 不透明度 Slider */}
                  <Slider
                    label={t('imageOpacity', '不透明度')}
                    valueDisplay={`${Math.round((selectedImage.style?.opacity ?? 1.0) * 100)} %`}
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={selectedImage.style?.opacity ?? 1.0}
                    onChange={(e) =>
                      updateImage(selectedImage.id, {
                        style: {
                          ...(selectedImage.style || {}),
                          opacity: parseFloat(e.target.value),
                        },
                      })
                    }
                  />

                  {/* 悬浮立体弥散投影开关 */}
                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-pink-400" />
                      <span>{t('imageBoxShadow', '立体悬浮弥散投影')}</span>
                    </span>
                    <label className="flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedImage.style?.boxShadow !== false}
                        onChange={(e) =>
                          updateImage(selectedImage.id, {
                            style: { ...(selectedImage.style || {}), boxShadow: e.target.checked },
                          })
                        }
                        className="cursor-pointer accent-pink-500 w-3.5 h-3.5 rounded"
                      />
                    </label>
                  </div>
                </div>

                {/* 进场动效选择 */}
                <div className="space-y-1.5 pt-1 border-t border-border/50">
                  <label className="text-muted-foreground text-[10px] font-medium flex items-center justify-between">
                    <span>{t('imageAnimation', '进场展开动效')}</span>
                    <span className="font-mono text-pink-400 uppercase text-[10px]">
                      {selectedImage.style?.animation || 'zoom-fade'}
                    </span>
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-background p-1 rounded-lg border border-border">
                    {[
                      { id: 'zoom-fade', label: t('animZoomFade', '🔍 弹性缩放') },
                      { id: 'fade', label: t('animFade', '🌫️ 平滑淡入') },
                      { id: 'slide-up', label: t('animSlideUp', '⬆️ 向上滑入') },
                    ].map((anim) => {
                      const isActive = (selectedImage.style?.animation || 'zoom-fade') === anim.id;
                      return (
                        <button
                          key={anim.id}
                          type="button"
                          onClick={() =>
                            updateImage(selectedImage.id, {
                              style: { ...(selectedImage.style || {}), animation: anim.id as any },
                            })
                          }
                          className={`text-[9px] py-1.5 px-1 rounded font-medium transition cursor-pointer text-center ${
                            isActive
                              ? 'bg-pink-500/20 text-pink-400 border border-pink-500/40 font-bold shadow-sm'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                          }`}
                        >
                          {anim.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 2.2 调色板渲染函数 (Palette) */}
            {(() => {
              const renderPalette = () => {
                // 优先读取当前选中图元的实际生效颜色，确保无论是从画布工具条还是右侧面板修改，均精准双向响应
                const selectedElementColor =
                  selectedPath?.style?.stroke ||
                  selectedBox?.style?.stroke ||
                  selectedBox?.style?.fill ||
                  selectedDot?.style?.fill ||
                  null;
                const currentPaletteColor = (
                  selectedElementColor ||
                  activeDrawingColor ||
                  '#38bdf8'
                )
                  .trim()
                  .toLowerCase();

                return (
                  <div className="space-y-2 bg-muted/20 border border-border rounded-xl p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-primary" />
                        <span>{t('themePalette', '视觉主题色调')}</span>
                      </span>
                      {selectedElementId && (
                        <span className="text-[10px] font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20 truncate max-w-[100px]">
                          {selectedElementId}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      {[
                        '#38bdf8',
                        '#34d399',
                        '#fbbf24',
                        '#f43f5e',
                        '#a855f7',
                        '#ec4899',
                        '#ffffff',
                      ].map((c) => {
                        const isCurrentActive = currentPaletteColor === c.toLowerCase();
                        return (
                          <button
                            key={c}
                            type="button"
                            style={{ backgroundColor: c }}
                            onClick={() => {
                              setActiveDrawingColor(c);
                              if (selectedElementId) {
                                updateElementStyle(selectedElementId, { stroke: c, fill: c });
                                if (selectedImage) {
                                  updateImage(selectedImage.id, {
                                    style: { border: `2px solid ${c}` },
                                  });
                                }
                                if (selectedCallout) {
                                  let theme = 'blue';
                                  if (c.includes('34d399')) theme = 'green';
                                  else if (c.includes('fbbf24')) theme = 'amber';
                                  else if (
                                    c.includes('f472b6') ||
                                    c.includes('f43f5e') ||
                                    c.includes('ec4899')
                                  )
                                    theme = 'pink';
                                  else if (c.includes('a855f7')) theme = 'purple';
                                  updateCallout(selectedCallout.id, { theme });
                                }
                              }
                            }}
                            className={`w-5 h-5 rounded-full cursor-pointer hover:scale-110 transition shadow-md border border-white/20 ${
                              isCurrentActive
                                ? 'ring-2 ring-primary ring-offset-2 ring-offset-background scale-110'
                                : ''
                            }`}
                            title={`设为颜色 ${c}`}
                          />
                        );
                      })}

                      {/* 自定义拾色器 */}
                      <label
                        className="relative w-5 h-5 rounded-full overflow-hidden border border-white/30 cursor-pointer hover:scale-110 transition shadow-md flex items-center justify-center bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500"
                        title={t('customHex', '自定义 HEX 颜色')}
                      >
                        <input
                          type="color"
                          value={activeDrawingColor}
                          onChange={(e) => {
                            const newColor = e.target.value;
                            setActiveDrawingColor(newColor);
                            if (selectedElementId) {
                              updateElementStyle(selectedElementId, {
                                stroke: newColor,
                                fill: newColor,
                              });
                              if (selectedImage) {
                                updateImage(selectedImage.id, {
                                  style: { border: `2px solid ${newColor}` },
                                });
                              }
                              if (selectedCallout) {
                                updateCallout(selectedCallout.id, { theme: newColor });
                              }
                            }
                          }}
                          className="opacity-0 absolute inset-0 cursor-pointer w-full h-full"
                        />
                      </label>
                    </div>
                  </div>
                );
              };

              return !selectedBox &&
                !selectedPath &&
                !selectedDot &&
                !selectedCallout &&
                !selectedImage ? (
                <>
                  <div className="p-3 rounded-xl bg-muted/20 border border-dashed border-border text-center space-y-1">
                    <Info className="w-4 h-4 text-muted-foreground mx-auto" />
                    <p className="text-xs font-medium text-foreground">
                      {t('noElementSelected', '未选中图元')}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {t('noElementSelectedDesc', '在下方列表或画布上单击图元即可进行属性微调')}
                    </p>
                  </div>
                  {/* 铁律 11 落地：图元层级列表绝对置顶于调色板之上，彻底杜绝折叠线遮挡 */}
                  {renderLayerHierarchyList()}
                  {renderPalette()}
                </>
              ) : (
                <>
                  {renderPalette()}
                  {renderLayerHierarchyList()}
                </>
              );
            })()}
          </div>
        )}
      </div>
    </aside>
  );
}

export const RightInspector = React.memo(RightInspectorComponent);
