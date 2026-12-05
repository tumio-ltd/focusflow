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

export class PlaybackIsland {
  constructor(options?: PlaybackIslandOptions);
  mount(container: HTMLElement): void;
  update(partialState?: Partial<PlaybackIslandState>): void;
  setHudMode(mode: PlaybackHudMode): void;
  destroy(): void;
}
