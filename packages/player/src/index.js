/**
 * FocusFlow Engine Entrypoint
 * Exports core player class and sub-engines
 */

export { FocusFlowPlayer } from './core/player.js';
export { CameraKinematics } from './core/camera.js';
export {
  BACKDROP_PRESETS,
  VALID_MOTION_PROFILES,
  resolveBackdropPreset,
  resolveBackdropAccent,
  resolveMotionProfile,
  resolveCinematic3DConfig,
  resolveMultiFocusConfig,
  SIMULATION_TONE_COLORS,
  resolveActiveStateVariant,
} from './core/backdrop.js';
export { StateMachine } from './core/state-machine.js';
export { EventManager } from './core/events.js';
export { GeometryCalculator } from './motion/geometry.js';
export { BezierRouter } from './motion/bezier-router.js';
export { MotionAnimator } from './motion/animator.js';
export { HUDManager } from './hud/hud-manager.js';
export { PlaybackIsland } from './ui/playback-island.js';
export {
  parseCalloutCoord,
  resolveAdaptiveDockGap,
  estimateCalloutDimensions,
  resolveCalloutTransformOrigin,
  resolveCalloutPosition,
  computeSmartDockingUpdate,
  pickBestDockingAnchor,
  resolveScaledCalloutAnchorPoint,
  clampCameraState,
  projectCanvasRectToViewport,
  viewportPointToCanvas,
  computeRectIntersection,
  computeViewportClipping,
  resolveCalloutScreenRect,
  identifyContainerBoxIds,
  findSafeCalloutPositions,
  pickNonOverlappingDockingAnchor,
  computeCalloutParallaxOffset,
} from './motion/callout-layout.js';
export {
  computeRenderScaleFactors,
  buildHeadlessRenderParityCss,
  createHeadlessRenderStepper,
  installHeadlessRenderStepper,
} from './core/headless-stepper.js';
