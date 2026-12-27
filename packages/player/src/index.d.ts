import type {
  CalloutDocking,
  CalloutDockingAnchor,
  CalloutItem,
  FocusFlowDSL,
  PlayerOptions,
  SceneStep,
} from '@focusflow/dsl';

export interface CalloutDimensions {
  width: number;
  height: number;
}

export interface ResolvedCalloutPosition {
  x: number;
  y: number;
  isRelative: boolean;
  anchor: string | null;
  cardDims: CalloutDimensions;
}

export declare function parseCalloutCoord(coord: string | number | undefined, base?: number): number;
export declare function resolveAdaptiveDockGap(viewportWidth?: number, viewportHeight?: number): number;
export declare function estimateCalloutDimensions(callout: Partial<CalloutItem> | undefined): CalloutDimensions;
export declare function resolveCalloutTransformOrigin(callout: Partial<CalloutItem> | undefined, baseWidth?: number): string;
export declare function resolveCalloutPosition(
  callout: Partial<CalloutItem> | undefined,
  boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>,
  cardDims?: CalloutDimensions | null,
  baseWidth?: number,
  baseHeight?: number,
): ResolvedCalloutPosition;
export declare function computeSmartDockingUpdate(
  callout: Partial<CalloutItem> | undefined,
  targetBox: { id: string; x: number; y: number; width: number; height: number },
  anchor?: CalloutDockingAnchor,
  cardDims?: CalloutDimensions | null,
  baseWidth?: number,
  baseHeight?: number,
): {
  targetBoxId: string;
  position: { left: string; top: string };
  docking: CalloutDocking;
  style: NonNullable<CalloutItem['style']>;
};
export declare function pickBestDockingAnchor(
  targetBox: { x: number; y: number; width: number; height: number },
  cardDims?: CalloutDimensions | null,
  baseWidth?: number,
  baseHeight?: number,
): CalloutDockingAnchor;
export interface ViewportRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface RectIntersectionResult {
  intersects: boolean;
  overlapX: number;
  overlapY: number;
  area: number;
  rawIntersects: boolean;
  rawArea: number;
}

export interface ViewportClippingResult {
  clipped: boolean;
  left: number;
  top: number;
  right: number;
  bottom: number;
  maxOverflow: number;
}

export interface SafeCalloutCandidate {
  distancePx: number;
  screenRect: { left: number; top: number; width: number; height: number };
  canvasPos: { left: string; top: string; leftPx: number; topPx: number };
}

export declare function resolveScaledCalloutAnchorPoint(
  x: number,
  y: number,
  cardDims: CalloutDimensions,
  transformOrigin?: string,
  scaleFactor?: number,
  targetCenter?: { x: number; y: number },
): {
  x: number;
  y: number;
  rect: { left: number; top: number; width: number; height: number };
};
export declare function clampCameraState(camera?: { zoom?: number; x?: number; y?: number }): {
  zoom: number;
  x: number;
  y: number;
};
export declare function projectCanvasRectToViewport(
  rect: { left?: number; top?: number; x?: number; y?: number; width?: number; height?: number; right?: number; bottom?: number },
  camera?: { zoom?: number; x?: number; y?: number },
  baseWidth?: number,
  baseHeight?: number,
): ViewportRect;
export declare function viewportPointToCanvas(
  vx: number,
  vy: number,
  camera?: { zoom?: number; x?: number; y?: number },
  baseWidth?: number,
  baseHeight?: number,
): { x: number; y: number };
export declare function computeRectIntersection(
  rectA: { left?: number; top?: number; x?: number; y?: number; width?: number; height?: number; right?: number; bottom?: number },
  rectB: { left?: number; top?: number; x?: number; y?: number; width?: number; height?: number; right?: number; bottom?: number },
  padding?: number,
): RectIntersectionResult;
export declare function computeViewportClipping(
  rect: { left?: number; top?: number; x?: number; y?: number; width?: number; height?: number; right?: number; bottom?: number },
  viewportWidth?: number,
  viewportHeight?: number,
  padding?: number,
): ViewportClippingResult;
export declare function resolveCalloutScreenRect(
  callout: Partial<CalloutItem> | undefined,
  boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>,
  camera?: { zoom?: number; x?: number; y?: number },
  cardDims?: CalloutDimensions | null,
  baseWidth?: number,
  baseHeight?: number,
  resScale?: number,
): ViewportRect & {
  canvasRect: { left: number; top: number; width: number; height: number };
  transformOrigin: string;
  scaleFactor: number;
  isRelative: boolean;
  cardDims: CalloutDimensions;
};
export declare function identifyContainerBoxIds(
  boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>,
  baseWidth?: number,
  baseHeight?: number,
  areaThreshold?: number,
): Set<string>;
export declare function findSafeCalloutPositions(
  viewportBounds: { left?: number; top?: number; right?: number; bottom?: number; width?: number; height?: number } | null | undefined,
  occupiedRects: Array<{ left?: number; top?: number; x?: number; y?: number; width?: number; height?: number; right?: number; bottom?: number }>,
  calloutScreenDims?: CalloutDimensions,
  currentScreenPos?: { left?: number; top?: number; x?: number; y?: number } | null,
  options?: {
    baseWidth?: number;
    baseHeight?: number;
    margin?: number;
    step?: number;
    padding?: number;
    limit?: number;
    minSeparation?: number;
    camera?: { zoom?: number; x?: number; y?: number };
    resScale?: number;
    unscaledCardWidth?: number;
  },
): SafeCalloutCandidate[];
export declare function pickNonOverlappingDockingAnchor(
  targetBox: { id?: string; x: number; y: number; width: number; height: number },
  boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>,
  cardDims?: CalloutDimensions | null,
  baseWidth?: number,
  baseHeight?: number,
  padding?: number,
): CalloutDockingAnchor;
export declare function computeCalloutParallaxOffset(
  deltaX?: number,
  deltaY?: number,
  energy?: number,
  parallaxStrength?: number,
): { x: number; y: number; z: number };

export class FocusFlowPlayer {
  container: HTMLElement;
  imgEl: HTMLImageElement | null;
  viewportWidth: number;
  viewportHeight: number;
  constructor(options: PlayerOptions);
  init(): void;
  goToStep(index: number, animate?: boolean): void;
  goToScene(index: number, animate?: boolean): void;
  goTo(index: number, animate?: boolean): void;
  next(): void;
  prev(): void;
  play(): void;
  pause(): void;
  togglePlay(): void;
  toggleDebugMode(forceState?: boolean): void;
  setShowControls(show: boolean): void;
  toggleControls(): void;
  setLanguage(lang: 'zh' | 'en' | string): void;
  clearElements(): void;
  updateDSL(dsl: FocusFlowDSL, options?: { lang?: string }): void;
  setBackdropPreset(preset: 'none' | 'obsidian' | 'frosted' | 'blueprint-dark' | 'light-studio'): void;
  setActiveVariant(variantId?: string | null): NonNullable<FocusFlowDSL['meta']['variants']>[number] | null;
  getActiveVariant(): NonNullable<FocusFlowDSL['meta']['variants']>[number] | null;
  getVariants(): NonNullable<FocusFlowDSL['meta']['variants']>;
  destroy(): void;
  get isPlaying(): boolean;
  stateMachine?: any;
  getCurrentScene(): SceneStep | null;
  getCurrentIndex(): number;
  getSceneCount(): number;
  getSceneDuration(index: number): number;
  getTotalDuration(): number;
  seekTo(timeMs: number): { index: number; localOffset: number; ended: boolean };
  on(event: 'ready', callback: (player: FocusFlowPlayer) => void): () => void;
  on(event: 'sceneChange', callback: (payload: { sceneIndex: number; scene: SceneStep; duration: number }) => void): () => void;
  on(event: 'ended', callback: () => void): () => void;
  on(event: 'playStateChange', callback: (isPlaying: boolean) => void): () => void;
  on(event: string, callback: (...args: any[]) => void): () => void;
  off(event: string, callback: (...args: any[]) => void): void;
  emit(event: string, data?: any): void;
}

export type PlaybackHudMode = 'full' | 'minimal' | 'zen';

export interface PlaybackIslandOptions {
  container?: HTMLElement;
  hudMode?: PlaybackHudMode;
  isRecording?: boolean;
  isPlaying?: boolean;
  currentSceneIdx?: number;
  totalScenes?: number;
  currentSceneTitle?: string;
  sceneElapsedMs?: number;
  sceneDurationMs?: number;
  isUserActive?: boolean;
  elementCount?: number;
  enableKeyboard?: boolean;
  onTogglePlay?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onCycleHudMode?: () => void;
  onRestoreFull?: () => void;
}

export interface PlaybackIslandState {
  isPlaying: boolean;
  currentSceneIdx: number;
  totalScenes: number;
  currentSceneTitle: string;
  sceneElapsedMs: number;
  sceneDurationMs: number;
  hudMode: PlaybackHudMode;
  isRecording: boolean;
  isUserActive: boolean;
  elementCount?: number;
}

export declare const BACKDROP_PRESETS: readonly ['none', 'obsidian', 'frosted', 'blueprint-dark', 'light-studio'];
export declare const VALID_MOTION_PROFILES: readonly ['classic', 'smooth', 'cinematic'];
export declare const SIMULATION_TONE_COLORS: Readonly<Record<'neutral' | 'positive' | 'warning' | 'danger' | 'accent' | 'muted', string>>;
export declare function resolveActiveStateVariant(
  meta?: Pick<FocusFlowDSL['meta'], 'variants' | 'activeVariantId'>,
  scene?: Pick<SceneStep, 'variantId'>,
  runtimeOverrideId?: string | null,
): NonNullable<FocusFlowDSL['meta']['variants']>[number] | null;
export declare function resolveBackdropPreset(
  meta?: Pick<FocusFlowDSL['meta'], 'motionProfile' | 'backdrop'>,
): 'none' | 'obsidian' | 'frosted' | 'blueprint-dark' | 'light-studio';
export declare function resolveBackdropAccent(dsl?: FocusFlowDSL): string;
export declare function resolveMotionProfile(
  meta?: Pick<FocusFlowDSL['meta'], 'motionProfile'>,
): 'classic' | 'smooth' | 'cinematic';
export declare function resolveCinematic3DConfig(
  meta?: Pick<FocusFlowDSL['meta'], 'motionProfile' | 'cinematic3D'>,
  scene?: Pick<SceneStep, 'cinematic3D' | 'maxTiltAngle' | 'parallaxStrength'>,
): {
  enabled: boolean;
  maxTiltAngle: number;
  parallaxStrength: number;
  enableDoF: boolean;
  enableSpecularSheen: boolean;
};
export declare function resolveMultiFocusConfig(
  scene?: Pick<SceneStep, 'multiFocus'>,
): {
  enabled: boolean;
  layout: 'split-vertical' | 'pip-corner';
  primaryFocus?: SceneStep['multiFocus'] extends infer M ? (M extends { primaryFocus?: infer P } ? P : never) : never;
  secondaryFocus?: SceneStep['multiFocus'] extends infer M ? (M extends { secondaryFocus?: infer S } ? S : never) : never;
  glassBackdropBlurPx: number;
  bridgePathIds: string[];
};

export declare class CameraKinematics {
  constructor(
    wrapElement: HTMLElement,
    baseWidth?: number,
    baseHeight?: number,
    options?: {
      disabled?: boolean;
      meta?: FocusFlowDSL['meta'];
      motionProfile?: 'classic' | 'smooth' | 'cinematic';
      elementBoxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>;
      viewportEl?: HTMLElement | null;
      backdropLayerEl?: HTMLElement | null;
      calloutLayerEl?: HTMLElement | null;
      vignetteEl?: HTMLElement | null;
      sheenEl?: HTMLElement | null;
    },
  );
  setMeta(meta?: FocusFlowDSL['meta']): void;
  setMotionProfile(profile?: 'classic' | 'smooth' | 'cinematic'): void;
  setElementBoxes(boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>): void;
  setVignetteElement(el: HTMLElement | null): void;
  setLayerElements(layers?: {
    viewportEl?: HTMLElement | null;
    backdropLayerEl?: HTMLElement | null;
    calloutLayerEl?: HTMLElement | null;
    vignetteEl?: HTMLElement | null;
    sheenEl?: HTMLElement | null;
  }): void;
  resolveDurationMs(fromCamera?: SceneStep['camera'], toCamera?: SceneStep['camera']): number;
  apply(camera?: SceneStep['camera'], animate?: boolean, scene?: SceneStep | null): void;
  applyInterpolated(
    fromCamera: SceneStep['camera'],
    toCamera: SceneStep['camera'],
    progress: number,
    easingOrOptions?: ((t: number) => number) | {
      easingFn?: (t: number) => number;
      meta?: FocusFlowDSL['meta'];
      scene?: SceneStep | null;
      motionProfile?: string;
      cinematic3D?: FocusFlowDSL['meta']['cinematic3D'];
      baseWidth?: number;
      baseHeight?: number;
    },
  ): void;
  clampCamera(zoom: number, x: number, y: number): { x: number; y: number };
  getCurrentCamera(): SceneStep['camera'];
  destroy(): void;
  static clampCameraBounds(zoom: number, x: number, y: number): { x: number; y: number };
  static resolveCursorLookAtTarget(
    sample?: {
      canvasX: number;
      canvasY: number;
      velocityPxPerSec?: number;
      dwellMs?: number;
      isPointerDown?: boolean;
      isOutside?: boolean;
    },
    boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>,
    baseWidth?: number,
    baseHeight?: number,
  ): { zoom: number; x: number; y: number; targetBoxId?: string };
  static stepSpringCamera(
    currentState: { zoom: number; x: number; y: number; vZoom?: number; vx?: number; vy?: number },
    targetCamera: { zoom: number; x: number; y: number },
    dtSec?: number,
    options?: { omega?: number; maxZoom?: number },
  ): { zoom: number; x: number; y: number; vZoom: number; vx: number; vy: number };
  static resolveFocusRect(
    target?: { boxId?: string; rect?: { x: number; y: number; width: number; height: number } },
    boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>,
    callouts?: Array<{ targetBoxId?: string; position: { left: string; top: string } }>,
    baseWidth?: number,
    baseHeight?: number,
  ): { x: number; y: number; width: number; height: number; centerX: number; centerY: number } | null;
  static computeFocusCamera(
    target?: { boxId?: string; rect?: { x: number; y: number; width: number; height: number } },
    options?: {
      boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>;
      callouts?: Array<{ targetBoxId?: string; position: { left: string; top: string } }>;
      baseWidth?: number;
      baseHeight?: number;
      minZoom?: number;
      maxZoom?: number;
      defaultZoom?: number;
      splitPane?: boolean;
    },
  ): {
    zoom: number;
    x: number;
    y: number;
    focusRect: { x: number; y: number; width: number; height: number; centerX: number; centerY: number } | null;
    centerPx: { x: number; y: number };
  };
  static projectPointToViewportPercent(
    pointPx: { x: number; y: number },
    camera?: SceneStep['camera'],
    baseWidth?: number,
    baseHeight?: number,
    pane?: 'full' | 'split-left' | 'split-right',
  ): { x: number; y: number };
  static resolveMultiFocusCameras(
    scene?: SceneStep | null,
    options?: {
      boxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>;
      callouts?: Array<{ targetBoxId?: string; position: { left: string; top: string } }>;
      baseWidth?: number;
      baseHeight?: number;
    },
  ): {
    enabled: boolean;
    layout: 'split-vertical' | 'pip-corner';
    glassBackdropBlurPx: number;
    bridgePathIds: string[];
    primaryCamera: SceneStep['camera'] | null;
    secondaryCamera: SceneStep['camera'] | null;
    primaryCenterPx: { x: number; y: number } | null;
    secondaryCenterPx: { x: number; y: number } | null;
  };
  static computeNormalizedDistance(fromCamera?: SceneStep['camera'], toCamera?: SceneStep['camera'], baseWidth?: number, baseHeight?: number): number;
  static shouldUseWCurve(fromCamera?: SceneStep['camera'], toCamera?: SceneStep['camera'], options?: { motionProfile?: string; baseWidth?: number; baseHeight?: number }): boolean;
  static computeDrillDownTilt(
    fromCamera?: SceneStep['camera'],
    toCamera?: SceneStep['camera'],
    options?: { scene?: SceneStep | null; targetBoxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>; elementBoxes?: Array<{ id: string; x: number; y: number; width: number; height: number }>; baseWidth?: number; baseHeight?: number; maxTiltAngle?: number },
  ): { active: boolean; pitch: number; yaw: number };
  static resolveTransitionDurationSec(fromCamera?: SceneStep['camera'], toCamera?: SceneStep['camera'], options?: { motionProfile?: string; baseWidth?: number; baseHeight?: number }): number;
  static interpolate(
    fromCamera: SceneStep['camera'],
    toCamera: SceneStep['camera'],
    progress: number,
    easingOrOptions?: ((t: number) => number) | {
      easingFn?: (t: number) => number;
      meta?: FocusFlowDSL['meta'];
      scene?: SceneStep | null;
      motionProfile?: string;
      cinematic3D?: FocusFlowDSL['meta']['cinematic3D'];
      baseWidth?: number;
      baseHeight?: number;
    },
  ): {
    zoom: number;
    x: number;
    y: number;
    pitch: number;
    yaw: number;
    roll: number;
    dofBlurPx: number;
    backdropShiftX: number;
    backdropShiftY: number;
    calloutParallaxX: number;
    calloutParallaxY: number;
    calloutParallaxZ: number;
    sheenOpacity: number;
    sheenX: number;
    sheenY: number;
    vignetteOpacity: number;
    curve: 'parabolic' | 'linear';
    cinematic3D: boolean;
    zoomApex?: number;
  };
}

export class PlaybackIsland {
  constructor(options?: PlaybackIslandOptions);
  mount(container: HTMLElement): void;
  update(partialState?: Partial<PlaybackIslandState>): void;
  setHudMode(mode: PlaybackHudMode): void;
  destroy(): void;
}

export function computeRenderScaleFactors(viewportWidth?: number): {
  calloutScale: number;
  controlsScale: number;
};

export function buildHeadlessRenderParityCss(
  calloutScale?: number,
  controlsScale?: number,
): string;

export function createHeadlessRenderStepper(player: any): {
  state: Record<string, any>;
  stepFrame: (targetTimeMs: number, deltaMs?: number) => void;
};

export function installHeadlessRenderStepper(player: any): {
  state: Record<string, any>;
  stepFrame: (targetTimeMs: number, deltaMs?: number) => void;
};
