/**
 * FocusFlow Motion Animator & Staggered Pipeline
 * Coordinates stroke-dashoffset transitions, streaming dashed paths, and staggered callout arrivals
 */

import { resolveCalloutTransformOrigin } from './callout-layout.js';

const CLIP_REVEAL_ANIMATIONS = new Set(['radial-reveal', 'wipe-right', 'wipe-down']);

export class MotionAnimator {
  constructor(elementsMap, calloutsMap, options = {}) {
    this.elementsMap = elementsMap; // Map<id, { data, dom, type, perimeter?, length? }>
    this.calloutsMap = calloutsMap; // Map<id, { data, dom }>
    this.viewportWidth = options.viewportWidth || 1920;
    this.viewportHeight = options.viewportHeight || 1080;
    this._imageExitTimers = new Map();
    this._boxTimers = new Set();
    this._exitingImageIds = new Set();
    this._keptImageIds = new Set();
  }

  _resetImageState(el) {
    el.style.transition = 'none';
    el.style.opacity = '0';
    el.style.zIndex = '';
    el.style.clipPath = '';
    el.style.transform = '';
    el.classList.remove('active');
  }

  _clearImageExitTimer(imgId) {
    const timerId = this._imageExitTimers.get(imgId);
    if (timerId !== undefined) {
      clearTimeout(timerId);
      this._imageExitTimers.delete(imgId);
    }
  }

  /**
   * Clears all running timers and reset tracking sets (lifecycle cleanup)
   */
  clearAllTimers() {
    for (const [, timerId] of this._imageExitTimers) {
      clearTimeout(timerId);
    }
    this._imageExitTimers.clear();

    for (const timerId of this._boxTimers) {
      clearTimeout(timerId);
    }
    this._boxTimers.clear();

    this._exitingImageIds.clear();
    this._keptImageIds.clear();
  }

  /**
   * Determines whether an image element qualifies for full-screen / backdrop cross-fade mode
   */
  _isCrossFadeMode(meta, viewportW = 1920, viewportH = 1080) {
    if (!meta || !meta.data) return false;
    // 1. Explicit style declaration has highest priority
    if (meta.data.style?.animation === 'cross-fade') {
      return true;
    }
    // If explicitly set to other animations (fade, zoom-fade, slide-up), respect it
    if (meta.data.style?.animation && meta.data.style.animation !== 'cross-fade') {
      return false;
    }
    // 2. High coverage heuristic: >= 85% width and >= 85% height of viewport
    const w = meta.data.width || 0;
    const h = meta.data.height || 0;
    return w >= viewportW * 0.85 && h >= viewportH * 0.85;
  }

  /**
   * Checks if rectA covers or contains rectB (at least minCoverageRatio)
   */
  _rectContainsOrCovers(rectA, rectB, minCoverageRatio = 0.9) {
    if (!rectA || !rectB) return false;
    const ax1 = rectA.x ?? 0;
    const ay1 = rectA.y ?? 0;
    const aw = rectA.width ?? 0;
    const ah = rectA.height ?? 0;
    const ax2 = ax1 + aw;
    const ay2 = ay1 + ah;

    const bx1 = rectB.x ?? 0;
    const by1 = rectB.y ?? 0;
    const bw = rectB.width ?? 0;
    const bh = rectB.height ?? 0;
    const bx2 = bx1 + bw;
    const by2 = by1 + bh;

    // Full containment: A contains B
    if (ax1 <= bx1 && ay1 <= by1 && ax2 >= bx2 && ay2 >= by2) {
      return true;
    }

    // Intersection area coverage >= minCoverageRatio
    const interLeft = Math.max(ax1, bx1);
    const interTop = Math.max(ay1, by1);
    const interRight = Math.min(ax2, bx2);
    const interBottom = Math.min(ay2, by2);

    if (interRight > interLeft && interBottom > interTop) {
      const interArea = (interRight - interLeft) * (interBottom - interTop);
      const areaB = bw * bh;
      if (areaB > 0 && interArea / areaB >= minCoverageRatio) {
        return true;
      }
    }
    return false;
  }

  /**
   * Resets visual elements to their hidden/un-drawn state.
   * For overlay images:
   * - Single-generation exit queue prevents multi-layer flash on rapid scene switching
   * - Retains shared images across scenes with continuous opacity
   * - Distinguishes fullscreen backdrop cross-fade hold (zIndex: 2, 450ms) from local overlay instant fade-out (0.28s)
   */
  resetAll(options = {}) {
    const {
      keepImageIds = new Set(),
      deferExitingImages = false,
      viewportWidth = this.viewportWidth || 1920,
      viewportHeight = this.viewportHeight || 1080,
    } = options;
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;

    this._keptImageIds.clear();

    // 1. Single-generation exit queue cleanup:
    // If previous generation exiting images are still pending (rapid S1 -> S2 -> S3 switching),
    // immediately finalize and hide them to eliminate competing zIndex: 1 flickering!
    if (this._exitingImageIds.size > 0) {
      this._exitingImageIds.forEach((oldExitId) => {
        if (!keepImageIds.has(oldExitId)) {
          this._clearImageExitTimer(oldExitId);
          const oldMeta = this.elementsMap.get(oldExitId);
          if (oldMeta && oldMeta.dom) {
            this._resetImageState(oldMeta.dom);
          }
        }
      });
      this._exitingImageIds.clear();
    }

    // 2. Pre-gather incoming images for coverage evaluation
    const incomingMetas = Array.from(keepImageIds)
      .map((id) => this.elementsMap.get(id))
      .filter((meta) => meta && meta.type === 'image' && meta.dom);

    // 3. Reset SVG & Image Elements
    this.elementsMap.forEach((meta, elementId) => {
      const el = meta.dom;

      if (meta.type === 'image') {
        const imgId = meta.data?.id || elementId;
        const isCurrentlyVisible =
          el.classList.contains('active') || parseFloat(el.style.opacity || '0') > 0;
        const staysActive = keepImageIds.has(imgId);

        if (staysActive && isCurrentlyVisible) {
          this._clearImageExitTimer(imgId);
          this._keptImageIds.add(imgId);
          el.style.transition = 'none';
          // zIndex will be assigned dynamically in activate() based on current scene DSL order
          el.classList.add('active');
          el.style.opacity = `${meta.data?.style?.opacity ?? 1}`;
          return;
        }

        if (deferExitingImages && isCurrentlyVisible) {
          this._clearImageExitTimer(imgId);

          // Check if any incoming image covers this exiting image in cross-fade mode
          const isCoveredByIncoming = incomingMetas.some((inc) => {
            const isIncCrossFade = this._isCrossFadeMode(inc, viewportWidth, viewportHeight);
            const isIncOpaque = (inc.data?.style?.opacity ?? 1.0) >= 0.95;
            const hasNoLargeRadius = (inc.data?.style?.borderRadius || 0) <= 32;
            const covers = this._rectContainsOrCovers(inc.data, meta.data, 0.9);
            return isIncCrossFade && isIncOpaque && hasNoLargeRadius && covers;
          });

          if (isCoveredByIncoming) {
            // Fullscreen / Covered Backdrop: Keep visible underneath incoming cross-fade image
            // Sits at zIndex: 2 (underneath incoming images which start at 10 + index)
            el.style.transition = 'none';
            el.style.zIndex = '2';
            this._exitingImageIds.add(imgId);
            const exitTimer = setTimeout(() => {
              this._imageExitTimers.delete(imgId);
              this._exitingImageIds.delete(imgId);
              this._resetImageState(el);
            }, 450);
            this._imageExitTimers.set(imgId, exitTimer);
          } else {
            // Not covered (Local overlay / thumbnail / returning to base diagram):
            // Smooth short fade-out instead of hard hold! Hold expanded clip-path while fading out.
            const animType = meta.data?.style?.animation;
            if (CLIP_REVEAL_ANIMATIONS.has(animType)) {
              el.style.clipPath = animType === 'radial-reveal'
                ? `circle(150% at ${meta.data?.style?.origin || '50% 50%'})`
                : 'inset(0 0 0 0)';
            }
            el.style.zIndex = '1';
            el.style.transition = 'opacity 0.28s ease 0s';
            el.style.opacity = '0';
            el.classList.remove('active');
            const exitTimer = setTimeout(() => {
              this._imageExitTimers.delete(imgId);
              el.style.zIndex = '';
              el.style.clipPath = '';
              el.style.transform = '';
            }, 300);
            this._imageExitTimers.set(imgId, exitTimer);
          }
          return;
        }

        this._clearImageExitTimer(imgId);
        this._resetImageState(el);
        return;
      }

      el.style.transition = 'none';
      el.classList.remove('active', 'ff-stream', 'ff-path-pulse', 'ff-bridge-pulse');

      if (meta.type === 'box') {
        el.style.strokeDasharray = `${meta.perimeter}`;
        el.style.strokeDashoffset = `${meta.perimeter}`;
        el.style.opacity = '0';
      } else if (meta.type === 'path') {
        el.style.strokeDashoffset = `${meta.length}`;
        el.style.opacity = '0';
      } else if (meta.type === 'dot') {
        el.style.opacity = '0';
      }
    });

    // 2. Reset Callouts
    this.calloutsMap.forEach((meta) => {
      const el = meta.dom;
      el.style.transition = 'none';
      el.classList.remove('active');
      el.style.opacity = '0';
    });
  }

  /**
   * Activates elements for the current scene step
   * @param {Object} activeElements - { boxes?: string[], paths?: string[], dots?: string[], images?: string[], callouts?: Object[] }
   * @param {Object} [options] - Optional transition parameters { cameraDuration?: number, animate?: boolean }
   */
  activate(activeElements = {}, options = {}) {
    const safeElements = activeElements || {};
    const { boxes = [], paths = [], dots = [], images = [], callouts = [] } = safeElements;
    const {
      cameraDuration = 1.2,
      animate = true,
      viewportWidth = this.viewportWidth || 1920,
      viewportHeight = this.viewportHeight || 1080,
    } = options;
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;

    // 1. Animate Active Boxes
    boxes.forEach((boxId, index) => {
      const meta = this.elementsMap.get(boxId);
      if (meta && meta.dom) {
        const el = meta.dom;
        if (!animate) {
          el.style.transition = 'none';
          el.classList.add('active');
          el.style.strokeDasharray = 'none';
          el.style.strokeDashoffset = '0';
          el.style.opacity = '0.95';
        } else {
          const delay = meta.data.style?.delay ?? (0.15 + index * 0.1);
          el.style.transition = `stroke-dashoffset 1.3s cubic-bezier(0.4, 0, 0.2, 1) ${delay}s, opacity 0.4s ease ${delay}s`;
          el.classList.add('active');
          el.style.strokeDashoffset = '0';
          el.style.opacity = '0.95';

          // Scheme A: Clean up strokeDasharray to ensure 100% closed border on high-DPI viewports
          const boxTimer = setTimeout(() => {
            if (el.classList.contains('active')) {
              el.style.strokeDasharray = 'none';
            }
            this._boxTimers.delete(boxTimer);
          }, (delay + 1.35) * 1000);
          this._boxTimers.add(boxTimer);
        }
      }
    });

    // 2. Animate Active Paths
    paths.forEach((pathId, index) => {
      const meta = this.elementsMap.get(pathId);
      if (meta && meta.dom) {
        const el = meta.dom;
        const mode = meta.data.style?.mode || 'draw';

        if (!animate) {
          el.style.transition = 'none';
          if (mode === 'stream') {
            el.style.strokeDasharray = '';
            el.style.strokeDashoffset = '';
            el.style.opacity = '0.95';
            el.classList.remove('ff-path-pulse');
            el.classList.add('active', 'ff-stream');
          } else if (mode === 'pulse') {
            el.style.strokeDasharray = 'none';
            el.style.strokeDashoffset = '0';
            el.style.opacity = '0.95';
            el.classList.remove('ff-stream');
            el.classList.add('active', 'ff-path-pulse');
          } else {
            el.classList.remove('ff-stream', 'ff-path-pulse');
            el.style.strokeDasharray = `${meta.length}`;
            el.style.strokeDashoffset = '0';
            el.style.opacity = '0.95';
            el.classList.add('active');
          }
        } else {
          const delay = meta.data.style?.delay ?? (0.35 + index * 0.15);
          if (mode === 'stream') {
            // Flowing Dashed Stream
            el.style.strokeDasharray = '';
            el.style.strokeDashoffset = '';
            el.style.transition = `opacity 0.4s ease ${delay}s`;
            el.style.opacity = '0.95';
            if (meta.data.style?.flowSpeed) {
              el.style.animationDuration = `${(1.5 / meta.data.style.flowSpeed).toFixed(2)}s`;
            }
            el.classList.remove('ff-path-pulse');
            el.classList.add('active', 'ff-stream');
          } else if (mode === 'pulse') {
            // Glowing Pulse (Solid line with neon breathing opacity)
            el.style.strokeDasharray = 'none';
            el.style.strokeDashoffset = '0';
            el.style.transition = `opacity 0.4s ease ${delay}s`;
            el.style.opacity = '0.95';
            el.classList.remove('ff-stream');
            el.classList.add('active', 'ff-path-pulse');
          } else {
            // One-shot Draw-in (Solid line drawn sequentially from start to end)
            el.classList.remove('ff-stream', 'ff-path-pulse');
            el.style.strokeDasharray = `${meta.length}`;
            el.style.strokeDashoffset = `${meta.length}`;
            void el.getBoundingClientRect(); // trigger reflow
            el.style.transition = `stroke-dashoffset 1.4s cubic-bezier(0.4, 0, 0.2, 1) ${delay}s, opacity 0.4s ease ${delay}s`;
            el.classList.add('active');
            el.style.strokeDashoffset = '0';
            el.style.opacity = '0.95';
          }
        }
      }
    });

    // 3. Animate Active Dots
    dots.forEach((dotId) => {
      const meta = this.elementsMap.get(dotId);
      if (meta && meta.dom) {
        const el = meta.dom;
        if (!animate) {
          el.style.transition = 'none';
          el.classList.add('active');
          el.style.opacity = '1';
        } else {
          const dotDelay = meta.data.style?.delay ?? 0.6;
          el.style.transition = `opacity 0.6s ease ${dotDelay}s`;
          if (meta.data.style?.pulse === false) {
            el.style.animation = 'none';
          } else {
            el.style.animation = '';
          }
          el.classList.add('active');
          el.style.opacity = '1';
        }
      }
    });

    // 4. Animate Active Dynamic Images
    images.forEach((imgId, index) => {
      const meta = this.elementsMap.get(imgId);
      if (meta && meta.dom) {
        this._clearImageExitTimer(imgId);
        this._exitingImageIds.delete(imgId);
        const el = meta.dom;
        const targetOpacity = meta.data.style?.opacity ?? 1.0;
        const wasKept = this._keptImageIds.has(imgId);
        const isCrossFade = this._isCrossFadeMode(meta, viewportWidth, viewportHeight);

        // Base z-index: respect explicit style.zIndex if provided, else 10 + index
        const baseZ = meta.data?.style?.zIndex ?? (10 + index);
        el.style.zIndex = `${baseZ}`;
        el.style.clipPath = '';
        el.style.transform = '';

        if (!animate || wasKept) {
          el.style.transition = 'none';
          el.classList.add('active');
          el.style.opacity = `${targetOpacity}`;
        } else if (isCrossFade) {
          // Fullscreen / Backdrop Cross-Fade mode (0s delay, 0.32s duration by default)
          const delay = meta.data?.style?.delay ?? 0;
          const duration = meta.data?.style?.duration ?? 0.32;
          void el.offsetWidth; // flush layout
          el.style.transition =
            `opacity ${duration}s cubic-bezier(0.22, 1, 0.36, 1) ${delay}s, transform ${duration + 0.04}s cubic-bezier(0.22, 1, 0.36, 1) ${delay}s`;
          el.classList.add('active');
          el.style.opacity = `${targetOpacity}`;
        } else {
          // Staggered Local Overlay mode (restore 0.25 + index * 0.15s stagger delay)
          const delay = meta.data?.style?.delay ?? Number((0.25 + index * 0.15).toFixed(3));
          const duration = meta.data?.style?.duration ?? 0.5;
          const animType = meta.data?.style?.animation || 'zoom-fade';
          // Only reveal-via-clip animations need fast opacity so the sweeping clip edge stays visible;
          // fade/zoom/slide variants preserve full declared duration for opacity.
          const opacityDuration = CLIP_REVEAL_ANIMATIONS.has(animType) ? Math.min(duration, 0.45) : duration;
          void el.offsetWidth;
          el.style.transition =
            `opacity ${opacityDuration}s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s, transform ${duration}s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s, clip-path ${duration}s cubic-bezier(0.45, 0, 0.2, 1) ${delay}s`;
          el.classList.add('active');
          el.style.opacity = `${targetOpacity}`;
        }
      }
    });
    this._keptImageIds.clear();

    // 5. Staggered Callouts Arrival (Camera-First Orchestration)
    // When camera is moving/transitioning, delay callouts until camera settles (T_base = cameraDuration)
    // If no camera duration (e.g. 0s or instantaneous jump), use an immediate crisp delay (0.15s)
    const baseCalloutDelay = cameraDuration > 0 ? cameraDuration : 0.15;

    callouts.forEach((calloutData, index) => {
      const calloutId = typeof calloutData === 'string' ? calloutData : calloutData?.id;
      const meta = this.calloutsMap.get(calloutId);
      if (meta && meta.dom) {
        const el = meta.dom;
        const mergedCallout =
          typeof calloutData === 'object'
            ? {
                ...meta.data,
                ...calloutData,
                style: { ...(meta.data?.style || {}), ...(calloutData?.style || {}) },
              }
            : meta.data;
        el.style.transformOrigin = resolveCalloutTransformOrigin(
          mergedCallout,
          this.viewportWidth || 1920,
        );

        if (!animate) {
          el.style.transition = 'none';
          el.classList.add('active');
          el.style.opacity = '1';
        } else {
          const delay = Number((baseCalloutDelay + index * 0.2).toFixed(3)); // Stagger formula: T_delay = T_camera + i * Delta_T
          // Crisp 0.4s fade-in & slide-up once camera motion has fully stabilized
          el.style.transition = `opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s, transform 0.4s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s`;
          el.classList.add('active');
          el.style.opacity = '1';
        }
      }
    });
  }
}
