/**
 * FocusFlow Camera Kinematics Engine
 * Manages GPU-accelerated transforms, Parabolic W-Curve zoom/pan kinematics,
 * and safe viewport bounding box calculations.
 */

import {
  resolveMotionProfile,
  resolveCinematic3DConfig,
  resolveMultiFocusConfig,
} from './backdrop.js';
import { computeCalloutParallaxOffset, resolveCalloutPosition } from '../motion/callout-layout.js';

function smoothstep01(u) {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

/**
 * Critically damped envelope (ζ = 1.0):
 * - Smooth rise across [0, 0.24]
 * - Mid-flight sustain across [0.24, 0.70]
 * - Critically damped spring tail (1 + 6u) * exp(-6u) across [0.70, 1.0] settling to exact 0 at landing.
 */
function criticallyDampedEnvelope(t) {
  if (t <= 0 || t >= 1) return 0;
  if (t <= 0.24) {
    return smoothstep01(t / 0.24);
  }
  if (t < 0.7) {
    return 1.0;
  }
  const u = (t - 0.7) / 0.3;
  const endVal = 7 * Math.exp(-6);
  const raw = (1 + 6 * u) * Math.exp(-6 * u);
  return Math.max(0, Math.min(1, (raw - endVal) / (1 - endVal)));
}

export class CameraKinematics {
  constructor(wrapElement, baseWidth = 5120, baseHeight = 2880, options = {}) {
    this.wrap = wrapElement;
    this.baseWidth = baseWidth;
    this.baseHeight = baseHeight;
    this.disabled = !!options?.disabled;
    this.meta = options?.meta || (options?.motionProfile ? { motionProfile: options.motionProfile } : undefined);
    this.motionProfile = resolveMotionProfile(this.meta);
    this.viewportEl = options?.viewportEl || null;
    this.backdropLayerEl = options?.backdropLayerEl || null;
    this.calloutLayerEl = options?.calloutLayerEl || null;
    this.vignetteEl = options?.vignetteEl || null;
    this.sheenEl = options?.sheenEl || null;
    this._liveTweenRaf = null;
    this.elementBoxes = Array.isArray(options?.elementBoxes) ? options.elementBoxes : [];
    this.currentScene = null;
    this.currentCamera = { zoom: 1.0, x: 0, y: 0, duration: 1.2 };
    if (this.wrap?.style) {
      this.wrap.style.setProperty('--ff-camera-zoom', '1');
      this.wrap.style.setProperty('--ff-wcurve-dim', '0');
    }
    this._reset3DLayers();
  }

  setMeta(meta) {
    this.meta = meta;
    this.motionProfile = resolveMotionProfile(meta);
    this._sync3DStageAttribute(this.currentScene);
  }

  setMotionProfile(profile) {
    this.meta = { ...(this.meta || {}), motionProfile: profile };
    this.motionProfile = resolveMotionProfile(this.meta);
    this._sync3DStageAttribute(this.currentScene);
  }

  setVignetteElement(el) {
    this.vignetteEl = el || null;
  }

  setElementBoxes(boxes) {
    this.elementBoxes = Array.isArray(boxes) ? boxes : [];
  }

  setLayerElements(layers = {}) {
    if ('viewportEl' in layers) this.viewportEl = layers.viewportEl || null;
    if ('backdropLayerEl' in layers) this.backdropLayerEl = layers.backdropLayerEl || null;
    if ('calloutLayerEl' in layers) this.calloutLayerEl = layers.calloutLayerEl || null;
    if ('vignetteEl' in layers) this.vignetteEl = layers.vignetteEl || null;
    if ('sheenEl' in layers) this.sheenEl = layers.sheenEl || null;
  }

  _sync3DStageAttribute(scene) {
    const cfg = resolveCinematic3DConfig(this.meta, scene);
    if (this.viewportEl?.setAttribute) {
      this.viewportEl.setAttribute('data-cinematic-3d', cfg.enabled ? 'true' : 'false');
    }
    if (this.wrap?.setAttribute) {
      this.wrap.setAttribute('data-cinematic-3d', cfg.enabled ? 'true' : 'false');
    }
  }

  _reset3DLayers() {
    if (this.wrap?.style) {
      this.wrap.style.filter = 'none';
    }
    if (this.backdropLayerEl?.style?.setProperty) {
      this.backdropLayerEl.style.setProperty('--ff-bg-parallax-x', '0px');
      this.backdropLayerEl.style.setProperty('--ff-bg-parallax-y', '0px');
    }
    if (this.calloutLayerEl?.style?.setProperty) {
      this.calloutLayerEl.style.setProperty('--ff-callout-parallax-x', '0px');
      this.calloutLayerEl.style.setProperty('--ff-callout-parallax-y', '0px');
      this.calloutLayerEl.style.setProperty('--ff-callout-parallax-z', '0px');
    }
    if (this.sheenEl?.style) {
      this.sheenEl.style.transition = 'none';
      this.sheenEl.style.opacity = '0';
    }
  }

  _apply3DLayers(interpolated) {
    if (!interpolated || interpolated.cinematic3D !== true) {
      this._reset3DLayers();
      return;
    }
    if (this.wrap?.style) {
      this.wrap.style.filter = interpolated.dofBlurPx > 0.02 ? `blur(${interpolated.dofBlurPx.toFixed(2)}px)` : 'none';
    }
    if (this.backdropLayerEl?.style?.setProperty) {
      this.backdropLayerEl.style.setProperty('--ff-bg-parallax-x', `${(interpolated.backdropShiftX || 0).toFixed(2)}px`);
      this.backdropLayerEl.style.setProperty('--ff-bg-parallax-y', `${(interpolated.backdropShiftY || 0).toFixed(2)}px`);
    }
    if (this.calloutLayerEl?.style?.setProperty) {
      this.calloutLayerEl.style.setProperty('--ff-callout-parallax-x', `${(interpolated.calloutParallaxX || 0).toFixed(2)}px`);
      this.calloutLayerEl.style.setProperty('--ff-callout-parallax-y', `${(interpolated.calloutParallaxY || 0).toFixed(2)}px`);
      this.calloutLayerEl.style.setProperty('--ff-callout-parallax-z', `${(interpolated.calloutParallaxZ || 0).toFixed(2)}px`);
    }
    if (this.sheenEl?.style) {
      this.sheenEl.style.transition = 'none';
      this.sheenEl.style.opacity = String(interpolated.sheenOpacity || 0);
      this.sheenEl.style.setProperty?.('--ff-sheen-x', `${(interpolated.sheenX ?? 50).toFixed(1)}%`);
      this.sheenEl.style.setProperty?.('--ff-sheen-y', `${(interpolated.sheenY ?? 45).toFixed(1)}%`);
    }
  }

  _cancelLiveTween() {
    if (this._liveTweenRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._liveTweenRaf);
      this._liveTweenRaf = null;
    }
  }

  _applyDimming(opacity = 0) {
    const clamped = Math.max(0, Math.min(0.15, opacity || 0));
    if (this.wrap?.style?.setProperty) {
      this.wrap.style.setProperty('--ff-wcurve-dim', clamped.toFixed(3));
    }
    if (this.vignetteEl?.style) {
      this.vignetteEl.style.transition = 'none';
      this.vignetteEl.style.opacity = clamped.toFixed(3);
    }
  }

  /**
   * Compute normalized Euclidean displacement across canvas width units.
   */
  static computeNormalizedDistance(fromCamera, toCamera, baseWidth = 5120, baseHeight = 2880) {
    const aspect = baseWidth > 0 ? (baseHeight || 2880) / baseWidth : 9 / 16;
    const dx = ((toCamera?.x || 0) - (fromCamera?.x || 0)) / 100;
    const dy = (((toCamera?.y || 0) - (fromCamera?.y || 0)) / 100) * aspect;
    return Math.hypot(dx, dy);
  }

  /**
   * Determine whether Parabolic W-Curve should activate for a camera transition.
   */
  static shouldUseWCurve(fromCamera, toCamera, options = {}) {
    if (toCamera?.transitionCurve === 'linear') {
      return false;
    }
    const dist = CameraKinematics.computeNormalizedDistance(
      fromCamera,
      toCamera,
      options.baseWidth,
      options.baseHeight,
    );
    if (toCamera?.transitionCurve === 'parabolic') {
      return dist > 0.05;
    }
    const profile = resolveMotionProfile({ motionProfile: options.motionProfile });
    if (profile === 'smooth' || profile === 'cinematic') {
      return dist > 0.35;
    }
    return false;
  }

  /**
   * Resolve transition duration in seconds (explicit DSL duration wins;
   * otherwise adaptive [0.6s, 2.0s] under W-Curve or 1.2s default).
   */
  static resolveTransitionDurationSec(fromCamera, toCamera, options = {}) {
    if (toCamera?.duration !== undefined && toCamera?.duration !== null) {
      return Math.max(0, Number(toCamera.duration) || 0);
    }
    if (CameraKinematics.shouldUseWCurve(fromCamera, toCamera, options)) {
      const dist = CameraKinematics.computeNormalizedDistance(
        fromCamera,
        toCamera,
        options.baseWidth,
        options.baseHeight,
      );
      return Math.round(Math.min(2.0, Math.max(0.6, 0.7 + dist * 1.3)) * 100) / 100;
    }
    return 1.2;
  }

  resolveDurationMs(fromCamera, toCamera) {
    return Math.round(
      CameraKinematics.resolveTransitionDurationSec(fromCamera, toCamera, {
        motionProfile: this.motionProfile,
        baseWidth: this.baseWidth,
        baseHeight: this.baseHeight,
      }) * 1000,
    );
  }

  /**
   * Compute parabolic apex (minimum zoom / wide overview altitude) in log-zoom space.
   */
  static computeWCurveApexZoom(fromZoom, toZoom, normDist) {
    const u0 = Math.log(Math.max(1.0, fromZoom));
    const u1 = Math.log(Math.max(1.0, toZoom));
    const uMin = Math.min(u0, u1);
    const pullDip = Math.min(uMin, 0.32 * Math.min(1.8, normDist / 0.35) + 0.14 * normDist);
    return Math.max(1.0, Math.exp(Math.max(0, uMin - pullDip)));
  }

  /**
   * C1-continuous monotonic 3-stage pan curve:
   * - Lift-off (0%~30%): 0 -> 0.18
   * - Glide (30%~70%): 0.18 -> 0.82 (fast sweep at high altitude)
   * - Touchdown (70%~100%): 0.82 -> 1.0
   */
  static evaluateWCurvePan(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (t <= 0.3) {
      const tau = t / 0.3;
      return 0.06 * tau * tau + 0.12 * tau * tau * tau;
    }
    if (t < 0.7) {
      return 0.18 + 1.6 * (t - 0.3);
    }
    const tau = (1 - t) / 0.3;
    return 1.0 - (0.06 * tau * tau + 0.12 * tau * tau * tau);
  }

  /**
   * 3-stage log-zoom W-Curve evaluation:
   * - Lift-off (0%~30%): zoom out smoothly to zoomApex
   * - Glide (30%~70%): hold high-altitude overview zoomApex
   * - Touchdown (70%~100%): dive smoothly into targetZoom
   */
  static evaluateWCurveZoom(fromZoom, toZoom, zoomApex, t) {
    if (t <= 0) return fromZoom;
    if (t >= 1) return toZoom;
    const u0 = Math.log(Math.max(1.0, fromZoom));
    const u1 = Math.log(Math.max(1.0, toZoom));
    const uApex = Math.log(Math.max(1.0, zoomApex));

    let u;
    if (t <= 0.3) {
      u = u0 + (uApex - u0) * smoothstep01(t / 0.3);
    } else if (t < 0.7) {
      u = uApex;
    } else {
      u = uApex + (u1 - uApex) * smoothstep01((t - 0.7) / 0.3);
    }
    return Math.max(1.0, Math.min(3.5, Math.exp(u)));
  }

  /**
   * Apply Camera Transformation
   * @param {Object} camera - { zoom: number, x: number, y: number, duration?: number, transitionCurve?: 'parabolic' | 'linear' }
   * @param {boolean} animate - Whether to animate transition
   */
  apply(camera, animate = true, scene = null) {
    this._cancelLiveTween();
    this.currentScene = scene || null;
    this._sync3DStageAttribute(scene);

    if (this.disabled) {
      this.wrap.style.transform = 'none';
      this.wrap.style.setProperty('--ff-camera-zoom', '1');
      this._applyDimming(0);
      this._reset3DLayers();
      return;
    }
    const safeCam = camera || { zoom: 1.0, x: 0, y: 0, duration: 1.2 };
    const fromCam = { ...this.currentCamera };
    const zoom = Math.max(1.0, Math.min(3.5, safeCam.zoom || 1.0));
    const opts = {
      meta: this.meta,
      scene,
      elementBoxes: this.elementBoxes,
      motionProfile: this.motionProfile,
      baseWidth: this.baseWidth,
      baseHeight: this.baseHeight,
    };
    const duration = CameraKinematics.resolveTransitionDurationSec(fromCam, safeCam, opts);
    const cinematicCfg = resolveCinematic3DConfig(this.meta, scene);
    const useWCurve = CameraKinematics.shouldUseWCurve(fromCam, safeCam, opts);
    const hasCameraChange =
      Math.abs(zoom - (fromCam.zoom || 1)) > 0.001 ||
      Math.abs((safeCam.x || 0) - (fromCam.x || 0)) > 0.01 ||
      Math.abs((safeCam.y || 0) - (fromCam.y || 0)) > 0.01;

    // Use live RAF tweening whenever parabolic W-Curve OR 2.5D gimbal kinematics are active so live playback matches seekTo(timeMs)
    if (
      animate &&
      duration > 0 &&
      hasCameraChange &&
      typeof requestAnimationFrame === 'function' &&
      (useWCurve || cinematicCfg.enabled)
    ) {
      const durationMs = duration * 1000;
      const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

      const step = () => {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const progress = Math.min(1, Math.max(0, (now - startTime) / durationMs));
        this._applyInterpolatedInternal(fromCam, safeCam, progress, opts);
        if (progress < 1) {
          this._liveTweenRaf = requestAnimationFrame(step);
        } else {
          this._liveTweenRaf = null;
          const landed = this.clampCamera(zoom, safeCam.x || 0, safeCam.y || 0);
          this.currentCamera = {
            zoom,
            x: landed.x,
            y: landed.y,
            duration,
            transitionCurve: safeCam.transitionCurve,
          };
          this._applyDimming(0);
          this._reset3DLayers();
        }
      };

      this._applyInterpolatedInternal(fromCam, safeCam, 0, opts);
      this._liveTweenRaf = requestAnimationFrame(step);
      return;
    }

    // Standard linear / static transition
    const clamped = this.clampCamera(zoom, safeCam.x || 0, safeCam.y || 0);
    this.currentCamera = {
      zoom,
      x: clamped.x,
      y: clamped.y,
      duration,
      transitionCurve: safeCam.transitionCurve,
    };

    if (!animate) {
      this.wrap.style.transition = 'none';
    } else {
      this.wrap.style.transition = `transform ${duration}s cubic-bezier(0.4, 0.0, 0.2, 1.0)`;
    }

    this.wrap.style.transform = `scale(${zoom}) translate(${-clamped.x}%, ${-clamped.y}%)`;
    this.wrap.style.setProperty('--ff-camera-zoom', zoom.toFixed(3));
    this._applyDimming(0);
    this._reset3DLayers();
  }

  /**
   * Static Safe Viewport Bounds Clamping Formula
   * |Tx|, |Ty| <= ((Z - 1) / (2 * Z)) * 100% (with +15% aesthetic margin, capped to [-50, 50])
   */
  static clampCameraBounds(zoom, x, y) {
    if (zoom <= 1.0) {
      return { x: 0, y: 0 };
    }
    const maxOffset = ((zoom - 1.0) / (2.0 * zoom)) * 100;
    const safeLimit = Math.min(50, maxOffset * 1.15);

    const clampedX = Math.max(-safeLimit, Math.min(safeLimit, x || 0));
    const clampedY = Math.max(-safeLimit, Math.min(safeLimit, y || 0));

    return {
      x: Math.round(clampedX * 10) / 10,
      y: Math.round(clampedY * 10) / 10,
    };
  }

  /**
   * Safe Viewport Bounds Clamping Formula
   * |Tx|, |Ty| <= ((Z - 1) / (2 * Z)) * 100%
   */
  clampCamera(zoom, x, y) {
    return CameraKinematics.clampCameraBounds(zoom, x, y);
  }

  getCurrentCamera() {
    return { ...this.currentCamera };
  }

  /**
   * Build cubic-bezier evaluation solver for standard CSS easing
   */
  static createCubicBezierSolver(x1, y1, x2, y2) {
    const cx = 3.0 * x1;
    const bx = 3.0 * (x2 - x1) - cx;
    const ax = 1.0 - cx - bx;
    const cy = 3.0 * y1;
    const by = 3.0 * (y2 - y1) - cy;
    const ay = 1.0 - cy - by;

    function sampleX(t) { return ((ax * t + bx) * t + cx) * t; }
    function sampleY(t) { return ((ay * t + by) * t + cy) * t; }
    function sampleDerivativeX(t) { return (3.0 * ax * t + 2.0 * bx) * t + cx; }

    return function solve(x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) {
        const xEst = sampleX(t) - x;
        if (Math.abs(xEst) < 1e-6) return sampleY(t);
        const dX = sampleDerivativeX(t);
        if (Math.abs(dX) < 1e-6) break;
        t -= xEst / dX;
      }
      let t0 = 0.0, t1 = 1.0;
      t = x;
      while (t0 < t1) {
        const xEst = sampleX(t);
        if (Math.abs(xEst - x) < 1e-6) return sampleY(t);
        if (x > xEst) t0 = t;
        else t1 = t;
        t = (t1 + t0) * 0.5;
      }
      return sampleY(t);
    };
  }

  /**
   * Standard FocusFlow Easing Curve: cubic-bezier(0.4, 0.0, 0.2, 1.0)
   */
  static defaultEase = CameraKinematics.createCubicBezierSolver(0.4, 0.0, 0.2, 1.0);

  /**
   * Compute restrained 3D drill-down Pitch & Yaw angles (ISSUE-16 Pillar 1):
   * When zooming from overview into a node closeup (toZoom >= 1.5 and toZoom > fromZoom),
   * Pitch = clamp(-4.5, (targetY - centerY) * 0.005, 4.5)
   * Yaw   = clamp(-3.0, (targetX - centerX) * 0.003, 3.0)
   * normalized to 1920x1080 reference density.
   */
  static computeDrillDownTilt(fromCamera, toCamera, options = {}) {
    const fZoom = Math.max(1.0, Math.min(3.5, fromCamera?.zoom || 1.0));
    const tZoom = Math.max(1.0, Math.min(3.5, toCamera?.zoom || 1.0));
    const isDrillDown = tZoom >= 1.5 && tZoom > fZoom + 0.05;
    if (!isDrillDown) {
      return { active: false, pitch: 0, yaw: 0 };
    }

    const baseW = options.baseWidth > 0 ? options.baseWidth : 1920;
    const baseH = options.baseHeight > 0 ? options.baseHeight : 1080;
    const centerX = baseW / 2;
    const centerY = baseH / 2;

    let targetX = centerX + ((toCamera?.x || 0) / 100) * baseW;
    let targetY = centerY + ((toCamera?.y || 0) / 100) * baseH;

    // If active target boxes are provided on the destination scene, use their union center
    const sceneBoxIds = options.scene?.activeElements?.boxes;
    const allBoxes = Array.isArray(options.targetBoxes)
      ? options.targetBoxes
      : Array.isArray(options.elementBoxes)
        ? options.elementBoxes
        : [];
    if (Array.isArray(sceneBoxIds) && sceneBoxIds.length > 0 && allBoxes.length > 0) {
      const idSet = new Set(sceneBoxIds);
      const matched = allBoxes.filter((b) => b && idSet.has(b.id));
      if (matched.length > 0) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const b of matched) {
          minX = Math.min(minX, Number(b.x) || 0);
          minY = Math.min(minY, Number(b.y) || 0);
          maxX = Math.max(maxX, (Number(b.x) || 0) + (Number(b.width) || 0));
          maxY = Math.max(maxY, (Number(b.y) || 0) + (Number(b.height) || 0));
        }
        if (Number.isFinite(minX) && Number.isFinite(maxX)) {
          targetX = (minX + maxX) / 2;
          targetY = (minY + maxY) / 2;
        }
      }
    }

    const scaleX = 1920 / baseW;
    const scaleY = 1080 / baseH;
    const offsetX = (targetX - centerX) * scaleX;
    const offsetY = (targetY - centerY) * scaleY;

    const maxPitch = Math.min(4.5, options.maxTiltAngle ?? 4.5);
    const maxYaw = Math.min(3.0, (options.maxTiltAngle ?? 4.5) * 0.67);

    const pitch = Math.max(-maxPitch, Math.min(maxPitch, offsetY * 0.005));
    const yaw = Math.max(-maxYaw, Math.min(maxYaw, offsetX * 0.003));

    return {
      active: true,
      pitch: Math.round(pitch * 1000) / 1000,
      yaw: Math.round(yaw * 1000) / 1000,
    };
  }

  /**
   * Resolve Cursor-Driven Auto-Zoom LookAt target camera in [1.0, 1.5] (ISSUE-16 Pillar 6).
   * - Dwell (> 400ms) or click burst zooms smoothly in [1.0, 1.5] and snaps softly toward hovered Box center
   * - High-speed sweep (velocityPxPerSec >= 900) or boundary exit falls back to overview (zoom: 1.0, x: 0, y: 0)
   */
  static resolveCursorLookAtTarget(sample, boxes = [], baseWidth = 1920, baseHeight = 1080) {
    const safeW = baseWidth > 0 ? baseWidth : 1920;
    const safeH = baseHeight > 0 ? baseHeight : 1080;

    if (!sample || sample.isOutside) {
      return { zoom: 1.0, x: 0, y: 0, targetBoxId: undefined };
    }

    const cx = Number(sample.canvasX);
    const cy = Number(sample.canvasY);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || cx < 0 || cy < 0 || cx > safeW || cy > safeH) {
      return { zoom: 1.0, x: 0, y: 0, targetBoxId: undefined };
    }

    const velocity = Math.max(0, Number(sample.velocityPxPerSec) || 0);
    const dwellMs = Math.max(0, Number(sample.dwellMs) || 0);
    const isClickBurst = !!sample.isPointerDown;

    // Hit-test hovered Box if not explicitly provided
    let hitBox = null;
    if (Array.isArray(boxes) && boxes.length > 0) {
      for (const b of boxes) {
        if (!b) continue;
        const bx = Number(b.x) || 0;
        const by = Number(b.y) || 0;
        const bw = Number(b.width) || 0;
        const bh = Number(b.height) || 0;
        if (cx >= bx && cx <= bx + bw && cy >= by && cy <= by + bh) {
          hitBox = b;
          break;
        }
      }
    }

    // High-speed pan across canvas -> fall back to wide overview
    if (!isClickBurst && velocity >= 900 && dwellMs <= 400) {
      return { zoom: 1.0, x: 0, y: 0, targetBoxId: hitBox?.id };
    }

    let targetZoom = 1.0;
    if (isClickBurst) {
      targetZoom = 1.5;
    } else if (dwellMs > 400) {
      targetZoom = hitBox ? 1.45 : 1.35;
    }

    targetZoom = Math.max(1.0, Math.min(1.5, Math.round(targetZoom * 100) / 100));
    if (targetZoom <= 1.0) {
      return { zoom: 1.0, x: 0, y: 0, targetBoxId: hitBox?.id };
    }

    const focusX = hitBox ? (Number(hitBox.x) || 0) + (Number(hitBox.width) || 0) / 2 : cx;
    const focusY = hitBox ? (Number(hitBox.y) || 0) + (Number(hitBox.height) || 0) / 2 : cy;

    const rawX = ((focusX / safeW) - 0.5) * 100;
    const rawY = ((focusY / safeH) - 0.5) * 100;
    const clamped = CameraKinematics.clampCameraBounds(targetZoom, rawX, rawY);

    return {
      zoom: targetZoom,
      x: clamped.x,
      y: clamped.y,
      targetBoxId: hitBox?.id,
    };
  }

  /**
   * Second-order critically damped spring integrator (ζ = 1.0) for smooth LookAt cursor tracking.
   */
  static stepSpringCamera(currentState, targetCamera, dtSec = 1 / 60, options = {}) {
    const dt = Math.max(0.001, Math.min(0.05, Number(dtSec) || 1 / 60));
    const omega = Math.max(2, Math.min(25, Number(options.omega) || 10.5));
    const zMin = 1.0;
    const zMax = Math.max(1.0, Math.min(3.5, Number(options.maxZoom) || 1.5));

    const stepChannel = (pos, vel, target) => {
      const disp = pos - target;
      const accel = -omega * omega * disp - 2 * omega * vel;
      const nextVel = vel + accel * dt;
      const nextPos = pos + nextVel * dt;
      return [nextPos, nextVel];
    };

    const cur = currentState || { zoom: 1.0, x: 0, y: 0, vZoom: 0, vx: 0, vy: 0 };
    const tgtZoom = Math.max(zMin, Math.min(zMax, Number(targetCamera?.zoom) || 1.0));
    const tgtClamped = CameraKinematics.clampCameraBounds(tgtZoom, targetCamera?.x || 0, targetCamera?.y || 0);

    let [rawZoom, vZoom] = stepChannel(cur.zoom ?? 1.0, cur.vZoom ?? 0, tgtZoom);
    let [rawX, vx] = stepChannel(cur.x ?? 0, cur.vx ?? 0, tgtClamped.x);
    let [rawY, vy] = stepChannel(cur.y ?? 0, cur.vy ?? 0, tgtClamped.y);

    let zoom = rawZoom;
    if (zoom <= zMin) {
      zoom = zMin;
      if (vZoom < 0) vZoom = 0;
    } else if (zoom >= zMax) {
      zoom = zMax;
      if (vZoom > 0) vZoom = 0;
    }

    // Use unrounded safe bounds inside spring state to prevent 0.1%-step quantization stalls
    // and clear outward velocity on clamp contact to avoid boundary windup.
    const maxOffset = zoom <= 1.0 ? 0 : ((zoom - 1.0) / (2.0 * zoom)) * 100;
    const safeLimit = zoom <= 1.0 ? 0 : Math.min(50, maxOffset * 1.15);

    let x = rawX;
    if (x <= -safeLimit) {
      x = -safeLimit;
      if (vx < 0) vx = 0;
    } else if (x >= safeLimit) {
      x = safeLimit;
      if (vx > 0) vx = 0;
    }

    let y = rawY;
    if (y <= -safeLimit) {
      y = -safeLimit;
      if (vy < 0) vy = 0;
    } else if (y >= safeLimit) {
      y = safeLimit;
      if (vy > 0) vy = 0;
    }

    return {
      zoom: Math.round(zoom * 1000) / 1000,
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
      vZoom,
      vx,
      vy,
    };
  }

  /**
   * Resolve logical canvas bounding box for a MultiFocus target (explicit rect or boxId)
   * and expand it safely so attached box callouts remain unclipped inside the viewport.
   */
  static resolveFocusRect(
    target,
    boxes = [],
    callouts = [],
    baseWidth = 1920,
    baseHeight = 1080,
  ) {
    const safeW = baseWidth > 0 ? baseWidth : 1920;
    const safeH = baseHeight > 0 ? baseHeight : 1080;

    let baseRect = null;
    if (
      target?.rect &&
      Number.isFinite(Number(target.rect.width)) &&
      Number.isFinite(Number(target.rect.height)) &&
      Number(target.rect.width) > 0 &&
      Number(target.rect.height) > 0
    ) {
      baseRect = {
        x: Number(target.rect.x) || 0,
        y: Number(target.rect.y) || 0,
        width: Number(target.rect.width),
        height: Number(target.rect.height),
      };
    } else if (target?.boxId && Array.isArray(boxes)) {
      const match = boxes.find((b) => b && b.id === target.boxId);
      if (match && match.width > 0 && match.height > 0) {
        baseRect = {
          x: Number(match.x) || 0,
          y: Number(match.y) || 0,
          width: Number(match.width),
          height: Number(match.height),
        };
      }
    }

    if (!baseRect) {
      return null;
    }

    let minX = baseRect.x;
    let minY = baseRect.y;
    let maxX = baseRect.x + baseRect.width;
    let maxY = baseRect.y + baseRect.height;

    if (target?.boxId && Array.isArray(callouts) && callouts.length > 0) {
      for (const callout of callouts) {
        if (!callout || callout.targetBoxId !== target.boxId) continue;
        const resolved = resolveCalloutPosition(callout, boxes, null, safeW, safeH);
        const cardW = resolved.cardDims?.width || 240;
        const cardH = resolved.cardDims?.height || 96;
        minX = Math.min(minX, resolved.x);
        minY = Math.min(minY, resolved.y);
        maxX = Math.max(maxX, resolved.x + cardW);
        maxY = Math.max(maxY, resolved.y + cardH);
      }
    }

    // Reserve breathing margin around box/callout borders
    const padX = Math.max(48, (maxX - minX) * 0.14);
    const padY = Math.max(40, (maxY - minY) * 0.16);
    const left = Math.max(0, minX - padX);
    const top = Math.max(0, minY - padY);
    const right = Math.min(safeW, maxX + padX);
    const bottom = Math.min(safeH, maxY + padY);

    return {
      x: left,
      y: top,
      width: Math.max(1, right - left),
      height: Math.max(1, bottom - top),
      centerX: (left + right) / 2,
      centerY: (top + bottom) / 2,
    };
  }

  /**
   * Compute an independently clamped orthogonal focus camera { zoom, x, y }
   * covering the target region and its attached callouts cleanly.
   */
  static computeFocusCamera(target, options = {}) {
    const safeW = options.baseWidth > 0 ? options.baseWidth : 1920;
    const safeH = options.baseHeight > 0 ? options.baseHeight : 1080;
    const maxZoom = typeof options.maxZoom === 'number' ? options.maxZoom : 2.6;
    const minZoom = typeof options.minZoom === 'number' ? options.minZoom : 1.0;
    const splitPane = Boolean(options.splitPane);

    const rect = CameraKinematics.resolveFocusRect(
      target,
      options.boxes || [],
      options.callouts || [],
      safeW,
      safeH,
    );

    if (!rect) {
      const fallbackZoom = Math.max(minZoom, Math.min(maxZoom, options.defaultZoom || 1.0));
      const clamped = CameraKinematics.clampCameraBounds(fallbackZoom, 0, 0);
      return {
        zoom: fallbackZoom,
        x: clamped.x,
        y: clamped.y,
        focusRect: null,
        centerPx: { x: safeW / 2, y: safeH / 2 },
      };
    }

    // In split-vertical mode only the middle 50% horizontal strip is visible per pane
    const availW = splitPane ? safeW * 0.44 : safeW * 0.78;
    const availH = safeH * 0.78;
    const rawZoom = Math.min(availW / rect.width, availH / rect.height);
    const clampedZoom = Math.round(Math.max(minZoom, Math.min(maxZoom, rawZoom)) * 1000) / 1000;

    const rawX = ((rect.centerX / safeW) - 0.5) * 100;
    const rawY = ((rect.centerY / safeH) - 0.5) * 100;
    const clampedPan = CameraKinematics.clampCameraBounds(clampedZoom, rawX, rawY);

    return {
      zoom: clampedZoom,
      x: clampedPan.x,
      y: clampedPan.y,
      focusRect: rect,
      centerPx: { x: rect.centerX, y: rect.centerY },
    };
  }

  /**
   * Project a canvas point (px) into viewport percentage [0..100] given a camera and MultiFocus pane layout.
   */
  static projectPointToViewportPercent(
    pointPx,
    camera = { zoom: 1, x: 0, y: 0 },
    baseWidth = 1920,
    baseHeight = 1080,
    pane = 'full',
  ) {
    const safeW = baseWidth > 0 ? baseWidth : 1920;
    const safeH = baseHeight > 0 ? baseHeight : 1080;
    const zoom = Math.max(1.0, Math.min(3.5, camera?.zoom || 1.0));
    const clamped = CameraKinematics.clampCameraBounds(zoom, camera?.x || 0, camera?.y || 0);
    const normX = ((pointPx?.x ?? safeW / 2) / safeW) * 100;
    const normY = ((pointPx?.y ?? safeH / 2) / safeH) * 100;

    const fullX = 50 + zoom * ((normX - 50) - clamped.x);
    const fullY = 50 + zoom * ((normY - 50) - clamped.y);

    if (pane === 'split-left') {
      return {
        x: Math.max(2, Math.min(48, 25 + zoom * ((normX - 50) - clamped.x))),
        y: Math.max(4, Math.min(96, fullY)),
      };
    }
    if (pane === 'split-right') {
      return {
        x: Math.max(52, Math.min(98, 75 + zoom * ((normX - 50) - clamped.x))),
        y: Math.max(4, Math.min(96, fullY)),
      };
    }

    return {
      x: Math.max(2, Math.min(98, fullX)),
      y: Math.max(2, Math.min(98, fullY)),
    };
  }

  /**
   * Resolve synchronized primary & orthogonal secondary cameras for Liquid MultiFocus scenes.
   */
  static resolveMultiFocusCameras(scene, options = {}) {
    const cfg = resolveMultiFocusConfig(scene);
    if (!cfg.enabled) {
      return {
        ...cfg,
        primaryCamera: null,
        secondaryCamera: null,
        primaryCenterPx: null,
        secondaryCenterPx: null,
      };
    }

    const safeW = options.baseWidth > 0 ? options.baseWidth : 1920;
    const safeH = options.baseHeight > 0 ? options.baseHeight : 1080;
    const boxes = options.boxes || [];
    const callouts = options.callouts ?? scene?.activeElements?.callouts ?? [];
    const splitPane = cfg.layout === 'split-vertical';

    const sceneCam = scene?.camera || { zoom: 1.0, x: 0, y: 0, duration: 1.2 };
    let primaryResult;
    if (cfg.primaryFocus?.boxId || cfg.primaryFocus?.rect) {
      primaryResult = CameraKinematics.computeFocusCamera(cfg.primaryFocus, {
        boxes,
        callouts,
        baseWidth: safeW,
        baseHeight: safeH,
        splitPane,
        minZoom: 1.0,
        maxZoom: 2.6,
      });
    } else {
      const z = Math.max(1.0, Math.min(3.5, sceneCam.zoom || 1.0));
      const clamped = CameraKinematics.clampCameraBounds(z, sceneCam.x || 0, sceneCam.y || 0);
      primaryResult = {
        zoom: z,
        x: clamped.x,
        y: clamped.y,
        focusRect: null,
        centerPx: {
          x: (0.5 + clamped.x / 100) * safeW,
          y: (0.5 + clamped.y / 100) * safeH,
        },
      };
    }

    const secondaryResult = CameraKinematics.computeFocusCamera(cfg.secondaryFocus, {
      boxes,
      callouts,
      baseWidth: safeW,
      baseHeight: safeH,
      splitPane,
      minZoom: 1.0,
      maxZoom: 2.6,
      defaultZoom: 1.35,
    });

    return {
      ...cfg,
      primaryCamera: {
        zoom: primaryResult.zoom,
        x: primaryResult.x,
        y: primaryResult.y,
        duration: sceneCam.duration,
        transitionCurve: sceneCam.transitionCurve,
      },
      secondaryCamera: {
        zoom: secondaryResult.zoom,
        x: secondaryResult.x,
        y: secondaryResult.y,
        duration: sceneCam.duration ?? 0.65,
        transitionCurve: 'linear',
      },
      primaryCenterPx: primaryResult.centerPx,
      secondaryCenterPx: secondaryResult.centerPx,
    };
  }

  /**
   * Interpolate camera transformation parameters with easing or W-Curve kinematics
   * @param {Object} fromCamera - Source camera state
   * @param {Object} toCamera - Target camera state
   * @param {number} progress - Normalized progression [0, 1]
   * @param {Function | Object} [easingOrOptions] - Easing function or options { easingFn, motionProfile, baseWidth, baseHeight }
   */
  static interpolate(fromCamera, toCamera, progress, easingOrOptions = CameraKinematics.defaultEase) {
    const isFn = typeof easingOrOptions === 'function';
    const opts = isFn ? {} : (easingOrOptions || {});
    const easingFn = isFn
      ? easingOrOptions
      : (typeof opts.easingFn === 'function' ? opts.easingFn : CameraKinematics.defaultEase);

    const clampedProgress = Math.max(0, Math.min(1, progress));
    const fZoom = Math.max(1.0, Math.min(3.5, fromCamera?.zoom || 1.0));
    const tZoom = Math.max(1.0, Math.min(3.5, toCamera?.zoom || 1.0));
    const fX = fromCamera?.x || 0;
    const tX = toCamera?.x || 0;
    const fY = fromCamera?.y || 0;
    const tY = toCamera?.y || 0;

    let zoom;
    let x;
    let y;
    let vignetteOpacity = 0;
    let curve = 'linear';
    let zoomApex;

    if (CameraKinematics.shouldUseWCurve(fromCamera, toCamera, opts)) {
      const normDist = CameraKinematics.computeNormalizedDistance(
        fromCamera,
        toCamera,
        opts.baseWidth,
        opts.baseHeight,
      );
      zoomApex = CameraKinematics.computeWCurveApexZoom(fZoom, tZoom, normDist);
      zoom = CameraKinematics.evaluateWCurveZoom(fZoom, tZoom, zoomApex, clampedProgress);
      const panP = CameraKinematics.evaluateWCurvePan(clampedProgress);
      x = fX + (tX - fX) * panP;
      y = fY + (tY - fY) * panP;
      vignetteOpacity =
        clampedProgress <= 0 || clampedProgress >= 1
          ? 0
          : Math.round(0.15 * Math.sin(Math.PI * clampedProgress) * 1000) / 1000;
      curve = 'parabolic';
    } else {
      const p = easingFn(clampedProgress);
      zoom = fZoom + (tZoom - fZoom) * p;
      x = fX + (tX - fX) * p;
      y = fY + (tY - fY) * p;
    }

    const effectiveMeta =
      opts.meta ||
      (opts.motionProfile || opts.cinematic3D !== undefined
        ? { motionProfile: opts.motionProfile, cinematic3D: opts.cinematic3D }
        : undefined);
    const cinematicCfg = resolveCinematic3DConfig(effectiveMeta, opts.scene);

    let pitch = 0;
    let yaw = 0;
    let roll = 0;
    let dofBlurPx = 0;
    let backdropShiftX = 0;
    let backdropShiftY = 0;
    let calloutParallaxX = 0;
    let calloutParallaxY = 0;
    let calloutParallaxZ = 0;
    let sheenOpacity = 0;
    let sheenX = 50;
    let sheenY = 45;

    const dx = tX - fX;
    const dy = tY - fY;
    const dZoom = tZoom - fZoom;
    const isMoving = Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01 || Math.abs(dZoom) > 0.001;

    if (cinematicCfg.enabled && isMoving && clampedProgress > 0 && clampedProgress < 1) {
      const env = criticallyDampedEnvelope(clampedProgress);
      const maxPitch = Math.min(4.5, cinematicCfg.maxTiltAngle);
      const maxRoll = Math.min(3.0, cinematicCfg.maxTiltAngle * 0.67);
      const maxYaw = Math.min(3.0, cinematicCfg.maxTiltAngle * 0.67);

      const clampTilt = (val, limit) => Math.round(Math.max(-limit, Math.min(limit, val)) * 1000) / 1000;

      roll = clampTilt((dx / 28) * maxRoll * env, maxRoll);
      const drillTilt = CameraKinematics.computeDrillDownTilt(fromCamera, toCamera, {
        ...opts,
        maxTiltAngle: cinematicCfg.maxTiltAngle,
      });
      if (drillTilt.active) {
        pitch = clampTilt(drillTilt.pitch * env, maxPitch);
        yaw = clampTilt(drillTilt.yaw * env, maxYaw);
      } else {
        yaw = clampTilt((dx / 36) * maxYaw * 0.65 * env, maxYaw);
        const pitchSignal = (Math.abs(dZoom) * 1.9 + (-dy / 24)) * 2.1;
        pitch = clampTilt(pitchSignal * env, maxPitch);
      }

      const strength = cinematicCfg.parallaxStrength;
      backdropShiftX = Math.round(-(x - fX) * 0.15 * strength * env * 100) / 100;
      backdropShiftY = Math.round(-(y - fY) * 0.15 * strength * env * 100) / 100;

      const calloutOffset = computeCalloutParallaxOffset(dx, dy, env, strength);
      calloutParallaxX = calloutOffset.x;
      calloutParallaxY = calloutOffset.y;
      calloutParallaxZ = calloutOffset.z;

      if (cinematicCfg.enableDoF) {
        dofBlurPx =
          clampedProgress < 0.78
            ? Math.round(2.8 * Math.sin(Math.PI * (clampedProgress / 0.78)) * 100) / 100
            : 0;
      }

      if (cinematicCfg.enableSpecularSheen) {
        sheenOpacity = Math.round(0.14 * env * 1000) / 1000;
        sheenX = Math.max(15, Math.min(85, 50 + (x / 50) * 28));
        sheenY = Math.max(15, Math.min(85, 45 + (y / 50) * 22));
      }
    }

    return {
      zoom,
      x,
      y,
      pitch,
      yaw,
      roll,
      dofBlurPx,
      backdropShiftX,
      backdropShiftY,
      calloutParallaxX,
      calloutParallaxY,
      calloutParallaxZ,
      sheenOpacity,
      sheenX,
      sheenY,
      vignetteOpacity,
      curve,
      cinematic3D: cinematicCfg.enabled,
      ...(zoomApex !== undefined ? { zoomApex } : {}),
    };
  }

  _applyInterpolatedInternal(fromCamera, toCamera, progress, options) {
    if (this.disabled) {
      this.wrap.style.transform = 'none';
      this.wrap.style.setProperty('--ff-camera-zoom', '1');
      this._applyDimming(0);
      this._reset3DLayers();
      return;
    }
    this._sync3DStageAttribute(options?.scene || this.currentScene);
    const interpolated = CameraKinematics.interpolate(fromCamera, toCamera, progress, options);
    const clamped = this.clampCamera(interpolated.zoom, interpolated.x, interpolated.y);

    this.currentCamera = {
      zoom: interpolated.zoom,
      x: clamped.x,
      y: clamped.y,
      duration: 0,
    };

    this.wrap.style.transition = 'none';
    const has3DRotation =
      interpolated.cinematic3D &&
      (Math.abs(interpolated.pitch) > 0.001 ||
        Math.abs(interpolated.yaw) > 0.001 ||
        Math.abs(interpolated.roll) > 0.001);

    this.wrap.style.transform = has3DRotation
      ? `scale(${interpolated.zoom.toFixed(4)}) translate3d(${-clamped.x}%, ${-clamped.y}%, 0) rotateX(${interpolated.pitch.toFixed(3)}deg) rotateY(${interpolated.yaw.toFixed(3)}deg) rotateZ(${interpolated.roll.toFixed(3)}deg)`
      : `scale(${interpolated.zoom.toFixed(4)}) translate(${-clamped.x}%, ${-clamped.y}%)`;
    this.wrap.style.setProperty('--ff-camera-zoom', interpolated.zoom.toFixed(3));
    this._applyDimming(interpolated.vignetteOpacity);
    this._apply3DLayers(interpolated);
  }

  /**
   * Apply frame-accurate interpolated camera without CSS transition delay
   */
  applyInterpolated(fromCamera, toCamera, progress, easingOrOptions) {
    this._cancelLiveTween();
    const isFn = typeof easingOrOptions === 'function';
    const opts = isFn
      ? {
          easingFn: easingOrOptions,
          meta: this.meta,
          scene: this.currentScene,
          elementBoxes: this.elementBoxes,
          motionProfile: this.motionProfile,
          baseWidth: this.baseWidth,
          baseHeight: this.baseHeight,
        }
      : {
          meta: this.meta,
          scene: this.currentScene,
          elementBoxes: this.elementBoxes,
          motionProfile: this.motionProfile,
          baseWidth: this.baseWidth,
          baseHeight: this.baseHeight,
          ...(easingOrOptions || {}),
        };
    this._applyInterpolatedInternal(fromCamera, toCamera, progress, opts);
  }

  destroy() {
    this._cancelLiveTween();
    this._applyDimming(0);
    this._reset3DLayers();
  }
}

