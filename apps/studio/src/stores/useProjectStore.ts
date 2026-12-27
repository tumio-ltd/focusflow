import { create } from 'zustand';
import type {
  FocusFlowDSL,
  SceneStep,
  ElementBox,
  ElementPath,
  ElementDot,
  ElementImage,
  CalloutItem,
  AudioTrackConfig,
  AudioMarker,
  AudioTrackRole,
  SceneVoiceoverAudio,
  WatermarkMode,
  CustomBrandingBadge,
  DslBackdropPreset,
  DslMotionProfile,
  DslCinematic3DConfig,
  SimulationPreset,
  StateVariant,
} from '@focusflow/dsl';
import { buildSimulationPresetVariant } from '@/utils/simulationPresets';
import type { ImageMeta } from '@/utils/imageDecoder';
import { stopWebSpeech, clearAudioDecodeCache, removeSceneAudioBlob } from '@/services/audio';
import { microservicesTemplate } from '@/templates/tpl-microservices';
import { localizeTemplateDsl } from '@/utils/localizeDsl';
import { generateHeuristicAutoTourFromUrl } from '@/services/autoTour/heuristicTourGenerator';
import { compressImageForVision } from '@/services/autoTour/imageCompressor';
import { createVisionAdapter } from '@/services/autoTour/adapters';

const MAX_HISTORY = 50;

const DEFAULT_MICROSERVICES_TITLES = {
  zh: '微服务高可用电商中台演进架构',
  en: 'Cloud-Native High-Availability Microservices Topology',
};

function resolveInitialUiLang(): 'zh' | 'en' {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('focusflow_locale') || document.documentElement?.lang || 'zh';
    if (saved.startsWith('en')) return 'en';
  }
  return 'zh';
}

/**
 * 官方 4K 矢量微服务架构标杆工程作为新用户初访默认体验草稿 (深拷贝 + 语言初始化防篡改)
 */
const defaultInitialDSL: FocusFlowDSL = localizeTemplateDsl(
  microservicesTemplate,
  resolveInitialUiLang(),
  undefined,
  DEFAULT_MICROSERVICES_TITLES,
);

/**
 * 清洗 DSL 中可能存在的悬空路径或失效引用（拓扑完整性自愈机制）
 * 1. 自动剔除 elements.paths 中端点 box 不存在的悬空孤儿路径
 * 2. 自动清理各 scene.activeElements 中引用已被删除的图元 ID
 */
import { sanitizeDSL } from '../utils/dslSanitizer';
export { sanitizeDSL };

export interface ProjectState {
  dsl: FocusFlowDSL;
  activeProjectId: string | null;
  isDirty: boolean;
  past: FocusFlowDSL[];
  future: FocusFlowDSL[];

  // Actions
  loadProjectDSL: (projectId: string | null, dsl: FocusFlowDSL) => void;
  syncDefaultDraftLocale: (lang: string) => void;
  resetHistory: () => void;
  setDSL: (dsl: FocusFlowDSL) => void;
  setBackdropPreset: (backdrop: DslBackdropPreset) => void;
  setMotionProfile: (motionProfile: DslMotionProfile) => void;
  updateCinematic3DConfig: (config: Partial<DslCinematic3DConfig>) => void;
  setActiveVariantId: (variantId?: string) => void;
  setSceneVariantId: (sceneIndex: number, variantId?: string) => void;
  applySimulationPresetVariant: (preset: Exclude<SimulationPreset, 'custom'>, sceneIndex?: number) => void;
  ingestNewAsset: (meta: ImageMeta, newProjectId?: string) => void;
  updateMetaTitle: (title: string) => void;
  setWatermarkMode: (mode: WatermarkMode, custom?: CustomBrandingBadge) => void;
  updateSceneCamera: (sceneIndex: number, camera: Partial<SceneStep['camera']>) => void;
  updateSceneTitle: (sceneIndex: number, title: string) => void;
  addScene: (initialCamera?: SceneStep['camera']) => void;
  insertScene: (index: number, initialCamera?: SceneStep['camera']) => void;
  reorderScenes: (sourceIndex: number, targetIndex: number) => void;
  duplicateScene: (index: number) => void;
  deleteScene: (index: number) => void;
  toggleElementInScene: (
    sceneIndex: number,
    elementType: 'boxes' | 'paths' | 'dots' | 'images' | 'callouts',
    elementId: string,
  ) => void;
  inheritPreviousSceneElements: (targetSceneIndex: number) => void;
  addBox: (box: ElementBox, activeInSceneIndex?: number) => void;
  addPath: (path: ElementPath, activeInSceneIndex?: number) => void;
  addDot: (dot: ElementDot, activeInSceneIndex?: number) => void;
  addCallout: (callout: CalloutItem, activeInSceneIndex?: number) => void;
  addImage: (image: ElementImage, activeInSceneIndex?: number) => void;
  deleteElement: (
    elementType: 'boxes' | 'paths' | 'dots' | 'images' | 'callouts',
    elementId: string,
  ) => void;
  updateBoxBounds: (
    boxId: string,
    bounds: { x: number; y: number; width: number; height: number; rx?: number; ry?: number },
  ) => void;
  updateDotPosition: (dotId: string, position: { cx: number; cy: number }) => void;
  updateCallout: (calloutId: string, updates: Partial<CalloutItem>) => void;
  updateImage: (imageId: string, updates: Partial<ElementImage>) => void;
  updatePathEndpoints: (pathId: string, endpoints: { from?: string; to?: string }) => void;
  updateElementStyle: (
    elementId: string,
    style: {
      stroke?: string;
      fill?: string;
      strokeWidth?: number;
      glow?: boolean;
      mode?: 'draw' | 'stream' | 'pulse';
      speed?: number;
      flowSpeed?: number;
      rx?: number;
      r?: number;
      pulse?: boolean;
      borderRadius?: number;
      boxShadow?: boolean | string;
      border?: string;
      animation?: 'fade' | 'zoom-fade' | 'slide-up' | 'cross-fade';
      zIndex?: number;
      delay?: number;
      duration?: number;
      opacity?: number;
    },
  ) => void;
  calibrateViewport: (viewport: { width: number; height: number }) => void;
  setAspectRatio: (aspectRatio: '16:9' | '16:10' | '4:3' | '9:16') => void;
  toggleShowPlayerControls: () => void;
  updateSceneDuration: (sceneIndex: number, duration: number) => void;
  updateSceneVoiceoverScript: (sceneIndex: number, script: string) => void;
  updateSceneVoiceoverAudio: (
    sceneIndex: number,
    audio: SceneVoiceoverAudio | undefined,
    adaptedDuration?: number,
  ) => void;
  batchSetScenes: (scenes: SceneStep[]) => void;
  setAudioTrack: (track: AudioTrackConfig) => void;
  removeAudioTrack: (trackId: string) => void;
  updateAudioTrackVolume: (volume: number) => void;
  updateAudioTrackType: (
    trackId: string,
    type: AudioTrackRole,
    volume?: number,
    isBackgroundBGM?: boolean,
  ) => void;
  addAudioMarker: (marker: AudioMarker) => void;
  batchUpdateScenesDuration: (durations: number[]) => void;
  applyHeuristicAutoTour: (options?: { keepExisting?: boolean; locale?: 'zh' | 'en' }) => Promise<void>;
  applyVisionAutoTour: (options?: {
    locale?: 'zh' | 'en';
    onProgressStep?: (stepText: string) => void;
  }) => Promise<void>;
  undo: () => void;
  redo: () => void;
  markSaved: () => void;
}

function pushHistory(state: ProjectState, nextDSL: FocusFlowDSL): Partial<ProjectState> {
  const currentSnapshot = JSON.parse(JSON.stringify(state.dsl));
  const past = [...state.past, currentSnapshot].slice(-MAX_HISTORY);
  return {
    past,
    future: [],
    dsl: nextDSL,
    isDirty: true,
  };
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  activeProjectId: null,
  dsl: defaultInitialDSL,
  isDirty: false,
  past: [],
  future: [],

  loadProjectDSL: (projectId, dsl) =>
    set(() => ({
      activeProjectId: projectId,
      dsl: sanitizeDSL(dsl),
      past: [],
      future: [],
      isDirty: false,
    })),

  syncDefaultDraftLocale: (lang) =>
    set((state) => {
      if (state.isDirty || state.activeProjectId !== null) {
        return state;
      }
      if (state.dsl.asset?.url !== microservicesTemplate.asset?.url) {
        return state;
      }
      return {
        dsl: localizeTemplateDsl(microservicesTemplate, lang, undefined, DEFAULT_MICROSERVICES_TITLES),
      };
    }),

  resetHistory: () =>
    set(() => ({
      past: [],
      future: [],
    })),

  setDSL: (dsl) => set((state) => pushHistory(state, sanitizeDSL(dsl))),

  calibrateViewport: (viewport) =>
    set((state) => {
      const { width, height } = viewport;
      if (
        !width ||
        !height ||
        (state.dsl.meta.viewport.width === width && state.dsl.meta.viewport.height === height)
      ) {
        return state;
      }
      return {
        dsl: {
          ...state.dsl,
          meta: {
            ...state.dsl.meta,
            viewport: {
              ...state.dsl.meta.viewport,
              width,
              height,
            },
          },
        },
      };
    }),

  setAspectRatio: (aspectRatio) =>
    set((state) => {
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          viewport: {
            ...state.dsl.meta.viewport,
            aspectRatio,
          },
        },
      };
      return pushHistory(state, nextDSL);
    }),

  setBackdropPreset: (backdrop) =>
    set((state) => {
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          backdrop,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  setMotionProfile: (motionProfile) =>
    set((state) => {
      const existingCfg =
        typeof state.dsl.meta.cinematic3D === 'object' && state.dsl.meta.cinematic3D !== null
          ? state.dsl.meta.cinematic3D
          : {};
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          motionProfile,
          cinematic3D:
            motionProfile === 'cinematic'
              ? { maxTiltAngle: 4.5, parallaxStrength: 1.0, enableDoF: true, enableSpecularSheen: true, ...existingCfg, enabled: true }
              : { ...existingCfg, enabled: false },
        },
      };
      return pushHistory(state, nextDSL);
    }),

  updateCinematic3DConfig: (config) =>
    set((state) => {
      const existingCfg =
        typeof state.dsl.meta.cinematic3D === 'object' && state.dsl.meta.cinematic3D !== null
          ? state.dsl.meta.cinematic3D
          : { enabled: state.dsl.meta.motionProfile === 'cinematic' || state.dsl.meta.cinematic3D === true };
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          cinematic3D: {
            ...existingCfg,
            ...config,
          },
        },
      };
      return pushHistory(state, nextDSL);
    }),

  setActiveVariantId: (variantId) =>
    set((state) => {
      const normalized = variantId && variantId !== 'baseline' ? variantId : undefined;
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          activeVariantId: normalized,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  setSceneVariantId: (sceneIndex, variantId) =>
    set((state) => {
      const normalized = variantId && variantId !== 'baseline' ? variantId : undefined;
      const scenes = state.dsl.scenes.map((scene, idx) =>
        idx === sceneIndex ? { ...scene, variantId: normalized } : scene,
      );
      return pushHistory(state, { ...state.dsl, scenes });
    }),

  applySimulationPresetVariant: (preset, sceneIndex = 0) =>
    set((state) => {
      const generated: StateVariant = buildSimulationPresetVariant(preset, state.dsl, sceneIndex);
      const existing = Array.isArray(state.dsl.meta.variants) ? state.dsl.meta.variants : [];
      const hasExisting = existing.some((v) => v.id === generated.id);
      const nextVariants = hasExisting
        ? existing.map((v) => (v.id === generated.id ? generated : v))
        : [...existing, generated];

      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          variants: nextVariants,
          activeVariantId: generated.id,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  ingestNewAsset: (meta, newProjectId) =>
    set(() => {
      const nextDSL: FocusFlowDSL = {
        meta: {
          title: meta.fileName || '全新架构演示项目',
          viewport: { width: meta.width, height: meta.height },
          theme: { mode: 'dark' },
          controls: { showHUDButton: true, autoplay: false, interval: 4000 },
          motionProfile: 'smooth',
          backdrop: 'obsidian',
        },
        asset: {
          url: meta.url,
        },
        elements: {
          boxes: [],
          paths: [],
          dots: [],
          images: [],
        },
        scenes: [
          {
            id: `scene-${Date.now()}`,
            title: '01 全局总览架构',
            camera: { zoom: 1.0, x: 0, y: 0, duration: 1.2 },
            activeElements: {
              boxes: [],
              paths: [],
              callouts: [],
            },
          },
        ],
      };
      return {
        activeProjectId: newProjectId || null,
        dsl: nextDSL,
        past: [],
        future: [],
        isDirty: false,
      };
    }),

  updateMetaTitle: (title) =>
    set((state) => {
      const nextDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          title,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  setWatermarkMode: (mode, custom) =>
    set((state) => {
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          branding: {
            mode,
            custom: custom || state.dsl.meta?.branding?.custom,
          },
        },
      };
      return pushHistory(state, nextDSL);
    }),

  toggleShowPlayerControls: () =>
    set((state) => {
      const currentShow = state.dsl.meta?.controls?.showControls ?? false;
      const nextDSL = {
        ...state.dsl,
        meta: {
          ...state.dsl.meta,
          controls: {
            ...(state.dsl.meta?.controls || {}),
            showControls: !currentShow,
          },
        },
      };
      return pushHistory(state, nextDSL);
    }),

  updateSceneCamera: (sceneIndex, camera) =>
    set((state) => {
      const scenes = [...state.dsl.scenes];
      const target = scenes[sceneIndex];
      if (!target) return state;

      scenes[sceneIndex] = {
        ...target,
        camera: {
          ...target.camera,
          ...camera,
        },
      };

      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  updateSceneTitle: (sceneIndex, title) =>
    set((state) => {
      const scenes = [...state.dsl.scenes];
      const target = scenes[sceneIndex];
      if (!target) return state;

      scenes[sceneIndex] = { ...target, title };
      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  addScene: (initialCamera) =>
    set((state) => {
      const newIndex = state.dsl.scenes.length;
      const newScene: SceneStep = {
        id: `scene-${Date.now()}`,
        title: `${String(newIndex + 1).padStart(2, '0')} 新建场景`,
        camera: initialCamera ? { ...initialCamera } : { zoom: 1.2, x: 0, y: 0, duration: 1.2 },
        activeElements: {
          boxes: [],
          paths: [],
          callouts: [],
        },
      };
      const nextDSL = {
        ...state.dsl,
        scenes: [...state.dsl.scenes, newScene],
      };
      return pushHistory(state, nextDSL);
    }),

  insertScene: (index, initialCamera) =>
    set((state) => {
      const newScene: SceneStep = {
        id: `scene-${Date.now()}`,
        title: `${String(index + 1).padStart(2, '0')} 插入场景`,
        camera: initialCamera ? { ...initialCamera } : { zoom: 1.2, x: 0, y: 0, duration: 1.2 },
        activeElements: {
          boxes: [],
          paths: [],
          callouts: [],
        },
      };
      const scenes = [...state.dsl.scenes];
      scenes.splice(index, 0, newScene);
      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  reorderScenes: (sourceIndex, targetIndex) =>
    set((state) => {
      if (sourceIndex === targetIndex) return state;
      const scenes = [...state.dsl.scenes];
      const [moved] = scenes.splice(sourceIndex, 1);
      if (!moved) return state;
      scenes.splice(targetIndex, 0, moved);
      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  duplicateScene: (index) =>
    set((state) => {
      const target = state.dsl.scenes[index];
      if (!target) return state;

      const clonedScene: SceneStep = {
        ...JSON.parse(JSON.stringify(target)),
        id: `scene-${Date.now()}`,
        title: `${target.title} (副本)`,
      };

      const scenes = [...state.dsl.scenes];
      scenes.splice(index + 1, 0, clonedScene);

      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  deleteScene: (index) =>
    set((state) => {
      if (state.dsl.scenes.length <= 1) return state; // 至少保留 1 个场景
      const targetScene = state.dsl.scenes[index];
      if (targetScene) {
        removeSceneAudioBlob(targetScene.id);
        if (targetScene.voiceoverAudio?.url) {
          clearAudioDecodeCache(targetScene.voiceoverAudio.url);
          if (targetScene.voiceoverAudio.url.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(targetScene.voiceoverAudio.url);
            } catch {
              // ignore
            }
          }
        }
      }
      const scenes = state.dsl.scenes.filter((_, idx) => idx !== index);
      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  toggleElementInScene: (sceneIndex, elementType, elementId) =>
    set((state) => {
      const scenes = [...state.dsl.scenes];
      const scene = scenes[sceneIndex];
      if (!scene) return state;

      if (elementType === 'callouts') {
        const callouts = scene.activeElements.callouts || [];
        const exists = callouts.some((c) => c.id === elementId);
        let nextCallouts;
        if (exists) {
          nextCallouts = callouts.filter((c) => c.id !== elementId);
        } else {
          const allCallouts = state.dsl.scenes.flatMap((s) => s.activeElements.callouts || []);
          const found = allCallouts.find((c) => c.id === elementId);
          nextCallouts = found ? [...callouts, found] : callouts;
        }
        scenes[sceneIndex] = {
          ...scene,
          activeElements: {
            ...scene.activeElements,
            callouts: nextCallouts,
          },
        };
        const nextDSL = { ...state.dsl, scenes };
        return pushHistory(state, nextDSL);
      }

      const activeList = scene.activeElements[elementType] || [];
      const nextActiveList = activeList.includes(elementId)
        ? activeList.filter((id) => id !== elementId)
        : [...activeList, elementId];

      scenes[sceneIndex] = {
        ...scene,
        activeElements: {
          ...scene.activeElements,
          [elementType]: nextActiveList,
        },
      };

      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  inheritPreviousSceneElements: (targetSceneIndex) =>
    set((state) => {
      if (targetSceneIndex <= 0) return state;
      const prevScene = state.dsl.scenes[targetSceneIndex - 1];
      const targetScene = state.dsl.scenes[targetSceneIndex];
      if (!prevScene || !targetScene) return state;

      const scenes = [...state.dsl.scenes];
      scenes[targetSceneIndex] = {
        ...targetScene,
        activeElements: JSON.parse(JSON.stringify(prevScene.activeElements)),
      };

      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  addBox: (box, activeInSceneIndex = 0) =>
    set((state) => {
      const boxes = [...(state.dsl.elements.boxes || []), box];
      const scenes = [...state.dsl.scenes];
      const targetScene = scenes[activeInSceneIndex];

      if (targetScene) {
        const currentBoxes = targetScene.activeElements.boxes || [];
        if (!currentBoxes.includes(box.id)) {
          scenes[activeInSceneIndex] = {
            ...targetScene,
            activeElements: {
              ...targetScene.activeElements,
              boxes: [...currentBoxes, box.id],
            },
          };
        }
      }

      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          boxes,
        },
        scenes,
      };
      return pushHistory(state, nextDSL);
    }),

  addPath: (path, activeInSceneIndex = 0) =>
    set((state) => {
      const paths = [...(state.dsl.elements.paths || []), path];
      const scenes = [...state.dsl.scenes];
      const targetScene = scenes[activeInSceneIndex];

      if (targetScene) {
        const currentPaths = targetScene.activeElements.paths || [];
        if (!currentPaths.includes(path.id)) {
          scenes[activeInSceneIndex] = {
            ...targetScene,
            activeElements: {
              ...targetScene.activeElements,
              paths: [...currentPaths, path.id],
            },
          };
        }
      }

      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          paths,
        },
        scenes,
      };
      return pushHistory(state, nextDSL);
    }),

  addDot: (dot, activeInSceneIndex = 0) =>
    set((state) => {
      const dots = [...(state.dsl.elements.dots || []), dot];
      const scenes = [...state.dsl.scenes];
      const targetScene = scenes[activeInSceneIndex];

      if (targetScene) {
        const currentDots = targetScene.activeElements.dots || [];
        if (!currentDots.includes(dot.id)) {
          scenes[activeInSceneIndex] = {
            ...targetScene,
            activeElements: {
              ...targetScene.activeElements,
              dots: [...currentDots, dot.id],
            },
          };
        }
      }

      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          dots,
        },
        scenes,
      };
      return pushHistory(state, nextDSL);
    }),

  addCallout: (callout, activeInSceneIndex = 0) =>
    set((state) => {
      const scenes = [...state.dsl.scenes];
      const targetScene = scenes[activeInSceneIndex];

      if (targetScene) {
        const currentCallouts = targetScene.activeElements.callouts || [];
        scenes[activeInSceneIndex] = {
          ...targetScene,
          activeElements: {
            ...targetScene.activeElements,
            callouts: [...currentCallouts, callout],
          },
        };
      }

      const nextDSL = {
        ...state.dsl,
        scenes,
      };
      return pushHistory(state, nextDSL);
    }),

  addImage: (image, activeInSceneIndex = 0) =>
    set((state) => {
      const images = [...(state.dsl.elements.images || []), image];
      const scenes = [...state.dsl.scenes];
      const targetScene = scenes[activeInSceneIndex];

      if (targetScene) {
        const currentImages = targetScene.activeElements.images || [];
        if (!currentImages.includes(image.id)) {
          scenes[activeInSceneIndex] = {
            ...targetScene,
            activeElements: {
              ...targetScene.activeElements,
              images: [...currentImages, image.id],
            },
          };
        }
      }

      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          images,
        },
        scenes,
      };
      return pushHistory(state, nextDSL);
    }),

  deleteElement: (elementType, elementId) =>
    set((state) => {
      const elements = { ...state.dsl.elements };
      const affectedPathIds: string[] = [];
      if (elementType === 'boxes') {
        elements.boxes = elements.boxes?.filter((b: ElementBox) => b.id !== elementId) || [];
        // 自动级联清理依赖该 box 的悬空孤儿路径，彻底根除 BezierRouter 找不到端点警告
        elements.paths =
          elements.paths?.filter((p: ElementPath) => {
            const fromBox = p.from?.split('.')[0];
            const toBox = p.to?.split('.')[0];
            const isConnected = fromBox === elementId || toBox === elementId;
            if (isConnected) {
              affectedPathIds.push(p.id);
            }
            return !isConnected;
          }) || [];
      } else if (elementType === 'paths') {
        elements.paths = elements.paths?.filter((p: ElementPath) => p.id !== elementId) || [];
      } else if (elementType === 'dots') {
        elements.dots = elements.dots?.filter((d: ElementDot) => d.id !== elementId) || [];
      } else if (elementType === 'images') {
        elements.images = elements.images?.filter((i: ElementImage) => i.id !== elementId) || [];
      }

      const scenes = state.dsl.scenes.map((s) => {
        if (elementType === 'callouts') {
          return {
            ...s,
            activeElements: {
              ...s.activeElements,
              callouts: s.activeElements.callouts?.filter((c) => c.id !== elementId) || [],
            },
          };
        }
        return {
          ...s,
          activeElements: {
            ...s.activeElements,
            [elementType]: s.activeElements[elementType]?.filter((id) => id !== elementId) || [],
            ...(affectedPathIds.length > 0
              ? {
                  paths:
                    s.activeElements.paths?.filter((id) => !affectedPathIds.includes(id)) || [],
                }
              : {}),
          },
        };
      });

      const nextDSL = { ...state.dsl, elements, scenes };
      return pushHistory(state, nextDSL);
    }),

  updateBoxBounds: (boxId, bounds) =>
    set((state) => {
      const boxes =
        state.dsl.elements.boxes?.map((b: ElementBox) =>
          b.id === boxId
            ? {
                ...b,
                x: Math.round(bounds.x),
                y: Math.round(bounds.y),
                width: Math.round(bounds.width),
                height: Math.round(bounds.height),
                ...(bounds.rx !== undefined ? { rx: bounds.rx, ry: bounds.ry ?? bounds.rx } : {}),
              }
            : b,
        ) || [];
      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          boxes,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  updateDotPosition: (dotId, position) =>
    set((state) => {
      const dots =
        state.dsl.elements.dots?.map((d: ElementDot) =>
          d.id === dotId
            ? {
                ...d,
                cx: Math.round(position.cx),
                cy: Math.round(position.cy),
              }
            : d,
        ) || [];
      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          dots,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  updateCallout: (calloutId, updates) =>
    set((state) => {
      let modified = false;
      const scenes = state.dsl.scenes.map((s) => {
        if (!s.activeElements?.callouts) return s;
        const exists = s.activeElements.callouts.some((c) => c.id === calloutId);
        if (!exists) return s;
        modified = true;
        return {
          ...s,
          activeElements: {
            ...s.activeElements,
            callouts: s.activeElements.callouts.map((c) => {
              if (c.id !== calloutId) return c;
              const nextStyle = updates.style ? { ...(c.style || {}), ...updates.style } : c.style;
              if (
                nextStyle &&
                updates.style &&
                'transformOrigin' in updates.style &&
                !updates.style.transformOrigin
              ) {
                delete nextStyle.transformOrigin;
              }
              return {
                ...c,
                ...updates,
                position: updates.position
                  ? { ...c.position, ...updates.position }
                  : c.position,
                style: nextStyle,
              };
            }),
          },
        };
      });

      if (!modified) return state;
      const nextDSL = { ...state.dsl, scenes };
      return pushHistory(state, nextDSL);
    }),

  updateImage: (imageId, updates) =>
    set((state) => {
      const images =
        state.dsl.elements.images?.map((img: ElementImage) =>
          img.id === imageId
            ? {
                ...img,
                ...updates,
                x: updates.x !== undefined ? Math.round(updates.x) : img.x,
                y: updates.y !== undefined ? Math.round(updates.y) : img.y,
                width: updates.width !== undefined ? Math.round(updates.width) : img.width,
                height: updates.height !== undefined ? Math.round(updates.height) : img.height,
                style: updates.style ? { ...(img.style || {}), ...updates.style } : img.style,
              }
            : img,
        ) || [];

      const nextDSL = {
        ...state.dsl,
        elements: {
          ...state.dsl.elements,
          images,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  updatePathEndpoints: (pathId, { from, to }) =>
    set((state) => {
      const elements = { ...state.dsl.elements };
      if (!elements.paths) return state;
      const paths = elements.paths.map((p: ElementPath) =>
        p.id === pathId
          ? {
              ...p,
              from: from !== undefined ? from : p.from,
              to: to !== undefined ? to : p.to,
            }
          : p,
      );
      const nextDSL = {
        ...state.dsl,
        elements: {
          ...elements,
          paths,
        },
      };
      return pushHistory(state, nextDSL);
    }),

  updateElementStyle: (elementId, style) =>
    set((state) => {
      const elements = { ...state.dsl.elements };
      // 1. Check boxes
      if (elements.boxes?.some((b: ElementBox) => b.id === elementId)) {
        elements.boxes = elements.boxes.map((b: ElementBox) =>
          b.id === elementId
            ? {
                ...b,
                rx: style.rx !== undefined ? style.rx : b.rx,
                style: { ...(b.style || {}), ...style },
              }
            : b,
        );
      }
      // 2. Check paths
      if (elements.paths?.some((p: ElementPath) => p.id === elementId)) {
        elements.paths = elements.paths.map((p: ElementPath) =>
          p.id === elementId ? { ...p, style: { ...(p.style || {}), ...style } } : p,
        );
      }
      // 3. Check dots
      if (elements.dots?.some((d: ElementDot) => d.id === elementId)) {
        elements.dots = elements.dots.map((d: ElementDot) =>
          d.id === elementId
            ? {
                ...d,
                r: style.r !== undefined ? style.r : d.r,
                style: { ...(d.style || {}), ...style },
              }
            : d,
        );
      }
      // 4. Check images
      if (elements.images?.some((img: ElementImage) => img.id === elementId)) {
        elements.images = elements.images.map((img: ElementImage) =>
          img.id === elementId ? { ...img, style: { ...(img.style || {}), ...style } } : img,
        );
      }

      // 5. Check callouts
      let isCallout = false;
      const scenes = state.dsl.scenes.map((s) => {
        if (!s.activeElements?.callouts) return s;
        if (s.activeElements.callouts.some((c) => c.id === elementId)) {
          isCallout = true;
          return {
            ...s,
            activeElements: {
              ...s.activeElements,
              callouts: s.activeElements.callouts.map((c) => {
                if (c.id !== elementId) return c;
                const color = style.stroke || style.fill;
                let theme = c.theme;
                if (color) {
                  if (color.includes('38bdf8')) theme = 'blue';
                  else if (color.includes('34d399')) theme = 'green';
                  else if (color.includes('fbbf24')) theme = 'amber';
                  else if (
                    color.includes('f472b6') ||
                    color.includes('f43f5e') ||
                    color.includes('ec4899')
                  )
                    theme = 'pink';
                  else if (color.includes('a855f7')) theme = 'purple';
                  else theme = color;
                }
                return { ...c, theme };
              }),
            },
          };
        }
        return s;
      });

      const nextDSL = { ...state.dsl, elements, ...(isCallout ? { scenes } : {}) };
      return pushHistory(state, nextDSL);
    }),

  updateSceneDuration: (sceneIndex: number, duration: number) =>
    set((state) => {
      if (sceneIndex < 0 || sceneIndex >= state.dsl.scenes.length) return state;
      const scenes = [...state.dsl.scenes];
      scenes[sceneIndex] = {
        ...scenes[sceneIndex],
        duration: Math.max(500, Math.round(duration)),
      };
      return pushHistory(state, { ...state.dsl, scenes });
    }),

  updateSceneVoiceoverScript: (sceneIndex: number, script: string) =>
    set((state) => {
      if (sceneIndex < 0 || sceneIndex >= state.dsl.scenes.length) return state;
      const scenes = [...state.dsl.scenes];
      const targetScene = scenes[sceneIndex];
      const isEnglish = /^[a-zA-Z0-9\s.,!?'"-]+$/.test(script.trim());
      const langKey = isEnglish ? 'en' : 'zh';
      const updatedI18n = targetScene.voiceoverScriptI18n
        ? {
            ...targetScene.voiceoverScriptI18n,
            [langKey]: script,
          }
        : undefined;

      scenes[sceneIndex] = {
        ...targetScene,
        voiceoverScript: script,
        ...(updatedI18n ? { voiceoverScriptI18n: updatedI18n } : {}),
      };
      return pushHistory(state, { ...state.dsl, scenes });
    }),

  updateSceneVoiceoverAudio: (
    sceneIndex: number,
    audio: SceneVoiceoverAudio | undefined,
    adaptedDuration?: number,
  ) =>
    set((state) => {
      if (sceneIndex < 0 || sceneIndex >= state.dsl.scenes.length) return state;
      const scenes = [...state.dsl.scenes];
      const prevAudio = scenes[sceneIndex].voiceoverAudio;
      if (!audio) {
        removeSceneAudioBlob(scenes[sceneIndex].id);
      }
      if (prevAudio?.url && prevAudio.url !== audio?.url) {
        clearAudioDecodeCache(prevAudio.url);
        if (prevAudio.url.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(prevAudio.url);
          } catch {
            // ignore
          }
        }
      }
      scenes[sceneIndex] = {
        ...scenes[sceneIndex],
        voiceoverAudio: audio,
        ...(adaptedDuration !== undefined
          ? { duration: Math.max(500, Math.round(adaptedDuration)) }
          : {}),
      };
      return pushHistory(state, { ...state.dsl, scenes });
    }),

  batchSetScenes: (scenes: SceneStep[]) =>
    set((state) => pushHistory(state, { ...state.dsl, scenes })),

  setAudioTrack: (track: AudioTrackConfig) =>
    set((state) => {
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        audio: {
          ...state.dsl.audio,
          tracks: [track],
        },
      };
      return pushHistory(state, nextDSL);
    }),

  removeAudioTrack: (trackId: string) => {
    stopWebSpeech();
    set((state) => {
      const currentTracks = state.dsl.audio?.tracks || [];
      const filtered = currentTracks.filter((t) => t.id !== trackId);
      const nextDSL: FocusFlowDSL = {
        ...state.dsl,
        audio: {
          ...state.dsl.audio,
          tracks: filtered,
        },
      };
      return pushHistory(state, nextDSL);
    });
  },

  updateAudioTrackVolume: (volume: number) =>
    set((state) => {
      const tracks = (state.dsl.audio?.tracks || []).map((t) => ({
        ...t,
        volume: Math.max(0, Math.min(1, volume)),
      }));
      return pushHistory(state, {
        ...state.dsl,
        audio: { ...state.dsl.audio, tracks },
      });
    }),

  updateAudioTrackType: (
    trackId: string,
    type: AudioTrackRole,
    volume?: number,
    isBackgroundBGM?: boolean,
  ) =>
    set((state) => {
      const tracks = (state.dsl.audio?.tracks || []).map((t) => {
        if (t.id !== trackId) return t;
        const nextVol =
          volume !== undefined ? Math.max(0, Math.min(1, volume)) : type === 'music' ? 0.2 : 1.0;
        return {
          ...t,
          type,
          isBackgroundBGM: isBackgroundBGM !== undefined ? isBackgroundBGM : type === 'music',
          volume: nextVol,
        };
      });
      return pushHistory(state, {
        ...state.dsl,
        audio: { ...state.dsl.audio, tracks },
      });
    }),

  addAudioMarker: (marker: AudioMarker) =>
    set((state) => {
      const tracks = (state.dsl.audio?.tracks || []).map((t, idx) => {
        if (idx === 0) {
          return {
            ...t,
            markers: [...(t.markers || []), marker],
          };
        }
        return t;
      });
      return pushHistory(state, {
        ...state.dsl,
        audio: { ...state.dsl.audio, tracks },
      });
    }),

  batchUpdateScenesDuration: (durations: number[]) =>
    set((state) => {
      const scenes = state.dsl.scenes.map((s, idx) => ({
        ...s,
        duration:
          durations[idx] !== undefined ? Math.max(500, Math.round(durations[idx])) : s.duration,
      }));
      return pushHistory(state, { ...state.dsl, scenes });
    }),

  applyHeuristicAutoTour: async (options?: { keepExisting?: boolean; locale?: 'zh' | 'en' }) => {
    const currentDSL = get().dsl;
    const assetUrl = currentDSL.asset?.url;
    if (!assetUrl) {
      console.warn('[useProjectStore] applyHeuristicAutoTour skipped: no asset URL found.');
      return;
    }

    const currentLocale: 'zh' | 'en' =
      options?.locale ||
      (typeof window !== 'undefined' &&
      (localStorage.getItem('focusflow_locale')?.startsWith('en') ||
        document.documentElement.lang?.startsWith('en'))
        ? 'en'
        : 'zh');

    const defaultTitle =
      currentLocale === 'en'
        ? 'Enterprise Architecture Evolution Tour'
        : '企业系统架构演进导览';

    const generatedDSL = await generateHeuristicAutoTourFromUrl(
      assetUrl,
      currentDSL.meta.viewport?.width || 1920,
      currentDSL.meta.viewport?.height || 1080,
      {
        title:
          currentDSL.meta.title &&
          currentDSL.meta.title !== '未命名架构演示项目' &&
          currentDSL.meta.title !== 'Untitled Architecture Showcase'
            ? currentDSL.meta.title
            : defaultTitle,
        assetUrl,
        locale: currentLocale,
      }
    );

    // 保留用户原工程中配置的声音轨与背景音乐
    if (currentDSL.audio) {
      generatedDSL.audio = currentDSL.audio;
    }

    // 保留用户原工程中定制的主题色调 (若存在)
    if (currentDSL.meta.theme?.accent) {
      generatedDSL.meta.theme = {
        ...generatedDSL.meta.theme,
        accent: currentDSL.meta.theme.accent,
      };
    }

    set((state) => pushHistory(state, sanitizeDSL(generatedDSL)));
  },

  applyVisionAutoTour: async (options?: {
    locale?: 'zh' | 'en';
    onProgressStep?: (stepText: string) => void;
  }) => {
    const currentDSL = get().dsl;
    const assetUrl = currentDSL.asset?.url;
    if (!assetUrl) {
      console.warn('[useProjectStore] applyVisionAutoTour skipped: no asset URL found.');
      return;
    }

    const currentLocale: 'zh' | 'en' =
      options?.locale ||
      (typeof window !== 'undefined' &&
      (localStorage.getItem('focusflow_locale')?.startsWith('en') ||
        document.documentElement.lang?.startsWith('en'))
        ? 'en'
        : 'zh');

    const isEn = currentLocale === 'en';

    // Step 1: Client-side downsampling
    options?.onProgressStep?.(
      isEn
        ? 'Compressing architecture image locally (1536px, ~300KB)...'
        : '正在执行端侧轻量化自适应压缩 (1536px, ~300KB)...'
    );
    const compressed = await compressImageForVision(assetUrl, {
      maxDimension: 1536,
      quality: 0.85,
    });

    // Step 2: Vision model OCR & topology analysis
    options?.onProgressStep?.(
      isEn
        ? 'AI Director is performing deep OCR on services & topology...'
        : '大模型正在深度 OCR 识别图中架构组件与网络拓扑...'
    );
    const adapter = createVisionAdapter();
    const response = await adapter.analyzeArchitectureDiagram({
      imageMeta: {
        base64DataUrl: compressed.base64DataUrl,
        width: currentDSL.meta.viewport?.width || 1920,
        height: currentDSL.meta.viewport?.height || 1080,
      },
      language: currentLocale,
    });

    // Step 3: Storyboard & safety net validation
    options?.onProgressStep?.(
      isEn
        ? 'Choreographing cinematic camera frustums & safety net...'
        : '正在编排电影级推拉视锥并验证安全网...'
    );

    const { projectTitle, scenes, elements } = response.result;

    const generatedDSL: FocusFlowDSL = {
      $schema: 'https://focusflow.io/schema/v1.json',
      meta: {
        title:
          projectTitle ||
          (currentDSL.meta.title &&
          currentDSL.meta.title !== '未命名架构演示项目' &&
          currentDSL.meta.title !== 'Untitled Architecture Showcase'
            ? currentDSL.meta.title
            : isEn
            ? 'System Architecture AI Showcase'
            : '系统架构演进与技术拓扑全景'),
        viewport: {
          width: currentDSL.meta.viewport?.width || 1920,
          height: currentDSL.meta.viewport?.height || 1080,
          aspectRatio: currentDSL.meta.viewport?.aspectRatio || '16:9',
        },
        theme: {
          mode: currentDSL.meta.theme?.mode || 'dark',
          accent: currentDSL.meta.theme?.accent || '#38bdf8',
        },
        controls: {
          showHUDButton: true,
          autoplay: false,
          interval: 4500,
          showControls: false,
        },
      },
      asset: {
        url: assetUrl,
      },
      elements: {
        boxes: elements.boxes,
        paths: elements.paths || [],
        dots: [],
        images: [],
      },
      scenes,
    };

    // 保留用户原工程中配置的声音轨与背景音乐
    if (currentDSL.audio) {
      generatedDSL.audio = currentDSL.audio;
    }

    // 保留用户原工程中定制的主题色调 (若存在)
    if (currentDSL.meta.theme?.accent) {
      generatedDSL.meta.theme = {
        ...generatedDSL.meta.theme,
        accent: currentDSL.meta.theme.accent,
      };
    }

    set((state) => pushHistory(state, sanitizeDSL(generatedDSL)));
  },

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const past = [...state.past];
      const previous = past.pop()!;
      const future = [JSON.parse(JSON.stringify(state.dsl)), ...state.future];
      return {
        past,
        future,
        dsl: previous,
        isDirty: true,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const future = [...state.future];
      const next = future.shift()!;
      const past = [...state.past, JSON.parse(JSON.stringify(state.dsl))].slice(-MAX_HISTORY);
      return {
        past,
        future,
        dsl: next,
        isDirty: true,
      };
    }),

  markSaved: () => set({ isDirty: false }),
}));

if (typeof window !== 'undefined') {
  (window as any).__PROJECT_STORE__ = useProjectStore;
}
