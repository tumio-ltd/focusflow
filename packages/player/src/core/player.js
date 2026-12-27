/**
 * FocusFlow Universal Player Engine (Core Orchestrator)
 * Pure JavaScript, 0-dependency runtime driven by standard JSON DSL
 */

import { CameraKinematics } from './camera.js';
import { StateMachine } from './state-machine.js';
import { EventManager } from './events.js';
import { GeometryCalculator } from '../motion/geometry.js';
import { BezierRouter } from '../motion/bezier-router.js';
import { MotionAnimator } from '../motion/animator.js';
import { HUDManager } from '../hud/hud-manager.js';
import { PlaybackIsland } from '../ui/playback-island.js';
import { resolveCalloutPosition, resolveCalloutTransformOrigin } from '../motion/callout-layout.js';
import {
  resolveBackdropPreset,
  resolveBackdropAccent,
  resolveMotionProfile,
  resolveCinematic3DConfig,
  SIMULATION_TONE_COLORS,
  resolveActiveStateVariant,
} from './backdrop.js';

function normalizeCoord(coord, base) {
  if (coord === undefined || coord === null) return '0%';
  const str = String(coord).trim();
  if (str.endsWith('%')) return str;
  const num = parseFloat(str);
  if (isNaN(num)) return '0%';
  const baseDim = base > 0 ? base : 1920;
  return `${((num / baseDim) * 100).toFixed(2)}%`;
}

export class FocusFlowPlayer {
  constructor(options) {
    if (!options || !options.dsl) {
      throw new Error('[FocusFlow] Player requires a valid options object with a `dsl` configuration.');
    }

    this.container = typeof options.container === 'string'
      ? document.querySelector(options.container)
      : options.container;

    if (!this.container) {
      throw new Error(`[FocusFlow] Container "${options.container}" not found in DOM.`);
    }

    this.dsl = options.dsl;
    this.options = options;
    this.basePath = options.basePath || '';
    this.debug = !!options.debug || window.location.search.includes('debug=1');

    // Controls configurations (Options override meta.controls)
    const metaControls = this.dsl.meta?.controls || {};
    this.showControls = options.showControls !== undefined ? !!options.showControls : (metaControls.showControls ?? true);
    this.autoplay = options.autoplay !== undefined ? !!options.autoplay : (metaControls.autoplay ?? false);
    this.autoplayInterval = options.autoPlayInterval || options.interval || metaControls.interval || 3800;
    this.showPlayBtn = options.showPlayBtn !== undefined ? !!options.showPlayBtn : (metaControls.showPlayBtn ?? true);
    this.showCounter = options.showCounter !== undefined ? !!options.showCounter : (metaControls.showCounter ?? true);
    this.showProgress = options.showProgress !== undefined ? !!options.showProgress : (metaControls.showProgress ?? true);
    this.showHUDButton = options.showHUDButton !== undefined ? !!options.showHUDButton : (metaControls.showHUDButton ?? true);
    this.enableKeyboard = options.enableKeyboard !== undefined ? !!options.enableKeyboard : true;
    this.disableCamera = !!options.disableCamera;

    this.viewportWidth = this.dsl.meta?.viewport?.width || 5120;
    this.viewportHeight = this.dsl.meta?.viewport?.height || 2880;
    this.lang = options.lang || (typeof document !== 'undefined' && document.documentElement?.lang?.startsWith('en') ? 'en' : 'zh');

    this.listeners = new Map();
    this.audioTracks = this.dsl.audio?.tracks || [];
    this.audioSync = options.audioSync !== undefined ? !!options.audioSync : true;
    this.audioEl = null;
    this._pendingSeekSec = undefined;

    this.elementsMap = new Map(); // id -> Element metadata & DOM reference
    this.calloutsMap = new Map(); // id -> DOM Element
    this.secondaryElementsMap = new Map(); // Secondary MultiFocus viewport element registry
    this.secondaryCalloutsMap = new Map(); // Secondary MultiFocus callout registry

    this.initialSceneIndex = typeof options.initialSceneIndex === 'number' && options.initialSceneIndex >= 0
      ? options.initialSceneIndex
      : 0;
    this._runtimeVariantOverride = undefined;
    this._activeVariant = null;
    this._activateRafOuter = null;
    this._activateRafInner = null;
    this._sceneTransitionToken = 0;
    this._decodedImageIds = new Set();

    this.init();
  }

  getAssetUrl(customUrl) {
    const rawUrl = customUrl || this.dsl.asset?.url || '';
    if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:') || rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('/')) {
      return rawUrl;
    }
    if (this.basePath) {
      const cleanBase = this.basePath.endsWith('/') ? this.basePath : this.basePath + '/';
      const cleanRelative = rawUrl.startsWith('./') ? rawUrl.slice(2) : rawUrl;
      return cleanBase + cleanRelative;
    }
    return rawUrl;
  }

  initAudio() {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl = null;
    }
    if (this.audioTracks && this.audioTracks.length > 0 && typeof Audio !== 'undefined') {
      const mainTrack = this.audioTracks[0];
      // Offline Web Speech TTS tracks are voiced directly by WebSpeech engine; skip silent HTML5 Audio element
      if (mainTrack && (mainTrack.isOfflineTTS || mainTrack.type === 'offline-tts')) {
        return;
      }
      if (mainTrack && mainTrack.url) {
        try {
          let srcUrl = this.getAssetUrl(mainTrack.url);
          // On mobile, convert large data:audio/ Base64 to Blob URL to prevent Mobile WebKit memory / data URL length crashes
          if (srcUrl.startsWith('data:audio/') && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
            try {
              const parts = srcUrl.split(',');
              const mimeMatch = parts[0].match(/:(.*?);/);
              const mime = mimeMatch ? mimeMatch[1] : 'audio/wav';
              const binaryStr = atob(parts[1]);
              const len = binaryStr.length;
              const bytes = new Uint8Array(len);
              for (let i = 0; i < len; i++) {
                bytes[i] = binaryStr.charCodeAt(i);
              }
              const blob = new Blob([bytes], { type: mime });
              srcUrl = URL.createObjectURL(blob);
            } catch (blobErr) {
              console.warn('[FocusFlow] Audio Blob conversion fallback to data URL:', blobErr);
            }
          }
          this.audioEl = new Audio();
          this.audioEl.src = srcUrl;
          this.audioEl.volume = mainTrack.volume !== undefined ? mainTrack.volume : 1.0;
          this.audioEl.muted = !!mainTrack.muted;
          this.audioEl.addEventListener('loadedmetadata', () => {
            if (this._pendingSeekSec !== undefined && this.audioEl) {
              try {
                this.audioEl.currentTime = this._pendingSeekSec;
              } catch {}
              this._pendingSeekSec = undefined;
            }
          });
          this.audioEl.addEventListener('error', (err) => {
            console.warn('[FocusFlow] Audio playback element error (continuing visual mode):', err);
          }, { once: true });
        } catch (e) {
          console.warn('[FocusFlow] Failed to initialize audio track (safely continuing visual mode):', e);
          this.audioEl = null;
        }
      }
    }
  }

  init() {
    this.buildDOM();
    this.initAudio();

    // Auto-compute stage layout fitting exact base aspect ratio immediately upon DOM creation
    this.updateStageLayout();
    
    // Initialize sub-engines
    this.camera = new CameraKinematics(this.wrapEl, this.viewportWidth, this.viewportHeight, {
      disabled: this.disableCamera,
      meta: this.dsl?.meta,
      motionProfile: resolveMotionProfile(this.dsl?.meta),
      elementBoxes: this.dsl?.elements?.boxes || [],
      viewportEl: this.viewportEl,
      backdropLayerEl: this.backdropLayerEl,
      calloutLayerEl: this.calloutLayerEl,
      vignetteEl: this.vignetteEl,
      sheenEl: this.sheenEl,
    });
    this.geometry = new GeometryCalculator(this.svgEl, this.viewportWidth, this.viewportHeight);
    this.router = new BezierRouter(this.elementsMap, { debug: this.debug });
    this.animator = new MotionAnimator(this.elementsMap, this.calloutsMap, {
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    });
    this.secondaryCamera = this.pipWrapEl
      ? new CameraKinematics(this.pipWrapEl, this.viewportWidth, this.viewportHeight, {
          disabled: this.disableCamera,
          meta: { motionProfile: 'classic', cinematic3D: false },
          motionProfile: 'classic',
          elementBoxes: this.dsl?.elements?.boxes || [],
        })
      : null;
    this.secondaryAnimator = new MotionAnimator(this.secondaryElementsMap, this.secondaryCalloutsMap, {
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    });
    this.events = new EventManager(this);

    // Render elements into SVG & Callout container
    this.renderElements();

    // State machine initialization
    this.stateMachine = new StateMachine(this.dsl.scenes, {
      initialIndex: this.initialSceneIndex,
      autoPlayInterval: this.autoplayInterval,
      onStepChange: (index, scene, animate) => {
        this.applyScene(index, scene, animate);
        const duration = this.stateMachine ? this.stateMachine.getSceneDuration(index) : this.autoplayInterval;
        this.emit('sceneChange', { sceneIndex: index, scene, duration });
      },
      onTick: (elapsedMs, durationMs) => {
        if (this.playbackIsland && this.stateMachine.isPlaying) {
          this.playbackIsland.update({
            sceneElapsedMs: elapsedMs,
            sceneDurationMs: durationMs,
          });
        }
        this._updateMicroProgress(elapsedMs, durationMs);
      },
      onPlayStateChange: (isPlaying) => {
        this.updatePlayButton(isPlaying);
        if (this.audioEl) {
          if (isPlaying) {
            this.audioEl.play().catch(() => {});
          } else {
            this.audioEl.pause();
          }
        }
        if (this.options.onPlayStateChange) {
          this.options.onPlayStateChange(isPlaying);
        }
        this.emit('playStateChange', isPlaying);
      },
      onEnded: () => {
        if (this.audioEl) {
          this.audioEl.pause();
          try {
            this.audioEl.currentTime = 0;
          } catch {}
        }
        if (this.options.onEnded) {
          this.options.onEnded();
        }
        this.emit('ended');
      }
    });

    // Mount Native Unified PlaybackIsland only when showControls is explicitly true
    if (this.showControls) {
      this._initPlaybackIsland();
    }

    this.events.bind();

    // HUD Calibration tool
    this.hud = new HUDManager(this);
    if (this.debug) {
      this.hud.activate();
    }

    // Auto-compute stage layout fitting exact base aspect ratio
    this.updateStageLayout();

    if (typeof window !== 'undefined') {
      this._onWindowResize = () => {
        this.updateStageLayout();
      };
      window.addEventListener('resize', this._onWindowResize);
      window.addEventListener('orientationchange', this._onWindowResize);

      if (window.ResizeObserver && this.container) {
        this.resizeObserver = new ResizeObserver(() => {
          this.updateStageLayout();
        });
        this.resizeObserver.observe(this.container);
      }
    }

    // Go to initial step immediately (respects options.initialSceneIndex)
    if (this.initialSceneIndex > 0 && this.initialSceneIndex < (this.dsl.scenes || []).length) {
      const initialTimeMs = this.stateMachine.getSceneStartTime(this.initialSceneIndex);
      this.seekTo(initialTimeMs);
    } else {
      this.goToStep(this.initialSceneIndex, false);
    }

    // Auto-calibrate viewport to base image natural dimensions if mismatched
    // 铁律：若 DSL 已经显式声明了 meta.viewport.width 与 height，以 DSL 为唯一真理源（Single Source of Truth），
    // 绝对禁止运行时受 Safari/WebKit 异步上报的失真 naturalWidth 干扰篡改 viewBox 与设计坐标系！
    const hasExplicitViewport = Boolean(
      this.dsl.meta?.viewport?.width &&
      this.dsl.meta?.viewport?.height &&
      Number(this.dsl.meta.viewport.width) > 0 &&
      Number(this.dsl.meta.viewport.height) > 0
    );

    if (this.imgEl) {
      const calibrateSelf = () => {
        if (!hasExplicitViewport) {
          const natW = this.imgEl.naturalWidth;
          const natH = this.imgEl.naturalHeight;
          if (natW > 0 && natH > 0 && (this.viewportWidth !== natW || this.viewportHeight !== natH)) {
            this.viewportWidth = natW;
            this.viewportHeight = natH;
            if (this.svgEl) {
              this.svgEl.setAttribute('viewBox', `0 0 ${natW} ${natH}`);
            }
            if (this.pipSvgEl) {
              this.pipSvgEl.setAttribute('viewBox', `0 0 ${natW} ${natH}`);
            }
            if (this.geometry) {
              this.geometry.viewportWidth = natW;
              this.geometry.viewportHeight = natH;
            }
            if (this.camera) {
              this.camera.baseWidth = natW;
              this.camera.baseHeight = natH;
            }
            if (this.secondaryCamera) {
              this.secondaryCamera.baseWidth = natW;
              this.secondaryCamera.baseHeight = natH;
            }
          }
        }
        this.updateStageLayout();
        if (this.stateMachine && this.camera) {
          const curScene = this.stateMachine.currentScene;
          if (curScene && curScene.camera) {
            this.camera.apply(curScene.camera, false);
          }
        }
      };

      if (this.imgEl.complete && this.imgEl.naturalWidth > 0) {
        calibrateSelf();
      } else {
        this.imgEl.addEventListener('load', calibrateSelf, { once: true });
      }
    }

    // Broadcast readiness for headless and agent pipelines
    if (typeof window !== 'undefined') {
      window.__FOCUSFLOW_READY__ = true;
      window.FocusFlowInstance = this;
    }
    this.emit('ready', this);

    // Trigger autoplay if enabled
    if (this.autoplay) {
      this.stateMachine.togglePlay();
    }
  }

  get isDebugActive() {
    return this.hud ? this.hud.isActive : false;
  }

  buildDOM() {
    const assetUrl = this.getAssetUrl();
    this.container.classList.add('focusflow-container');
    this.container.innerHTML = `
      <div class="focusflow-stage">
        <!-- Top Progress Track -->
        <div class="focusflow-progress-track">
          <div class="focusflow-progress-fill" id="_ff_progress"></div>
        </div>

        <!-- 16:9 Target Aspect Viewport (Hard-locked to target ratio, handles letterbox/pillarbox and clipping) -->
        <div class="focusflow-viewport" id="_ff_viewport">
          <!-- Layer -1: Studio Backdrop & Ambient Glow (Z=-80/-160px behind locked Z=0 diagram/SVG) -->
          <div class="focusflow-backdrop-layer" id="_ff_backdrop" aria-hidden="true"></div>

          <!-- 3-Layer Visual Stack -->
          <div class="focusflow-wrap" id="_ff_wrap">
            <!-- Layer 0: Base Image -->
            <img class="focusflow-img" id="_ff_img" src="${assetUrl}" crossorigin="anonymous" alt="${this.dsl.meta?.title || 'Architecture'}" />

            <!-- Layer 0.5: Dynamic Image Overlays -->
            <div class="focusflow-overlay-images" id="_ff_overlay_images"></div>

            <!-- Layer 1: SVG Vector Motion Overlay (preserveAspectRatio none binds 1:1 with base image) -->
            <svg class="focusflow-svg" id="_ff_svg" viewBox="0 0 ${this.viewportWidth} ${this.viewportHeight}" preserveAspectRatio="none">
              <defs>
                <filter id="ff-glow" filterUnits="userSpaceOnUse" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
            </svg>

            <!-- Layer 2: Callout Text Layer -->
            <div class="focusflow-callout-layer" id="_ff_callouts"></div>
          </div>

          <!-- Visual Anchor Dimming Vignette during Parabolic W-Curve Flight -->
          <div class="focusflow-vignette-overlay" id="_ff_vignette" aria-hidden="true"></div>

          <!-- Virtual Point-Light Specular Sheen during 2.5D Gimbal Flight -->
          <div class="focusflow-specular-sheen" id="_ff_sheen" aria-hidden="true"></div>

          <!-- Cross-Viewport MultiFocus Bridge Connector Overlay (Z=11) -->
          <svg class="focusflow-multifocus-bridge" id="_ff_mf_bridge" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>

          <!-- Orthogonal Secondary MultiFocus Viewport (Z=12, immune to primary 3D tilt & DoF blur) -->
          <div class="focusflow-pip-viewport" id="_ff_pip_viewport" aria-hidden="true" data-orthogonal="true">
            <div class="focusflow-pip-badge" id="_ff_pip_badge"></div>
            <div class="focusflow-wrap focusflow-pip-wrap" id="_ff_pip_wrap">
              <img class="focusflow-img" id="_ff_pip_img" src="${assetUrl}" crossorigin="anonymous" alt="${this.dsl.meta?.title || 'Secondary Focus'}" />
              <div class="focusflow-overlay-images" id="_ff_pip_overlay_images"></div>
              <svg class="focusflow-svg" id="_ff_pip_svg" viewBox="0 0 ${this.viewportWidth} ${this.viewportHeight}" preserveAspectRatio="none">
                <defs>
                  <filter id="ff-glow-pip" filterUnits="userSpaceOnUse" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
                    <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
              </svg>
              <div class="focusflow-callout-layer" id="_ff_pip_callouts"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.stageEl = this.container.querySelector('.focusflow-stage');
    this.viewportEl = this.container.querySelector('#_ff_viewport');
    this.backdropLayerEl = this.container.querySelector('#_ff_backdrop');
    this.wrapEl = this.container.querySelector('#_ff_wrap');
    this.vignetteEl = this.container.querySelector('#_ff_vignette');
    this.sheenEl = this.container.querySelector('#_ff_sheen');
    this.mfBridgeSvgEl = this.container.querySelector('#_ff_mf_bridge');
    this.pipViewportEl = this.container.querySelector('#_ff_pip_viewport');
    this.pipBadgeEl = this.container.querySelector('#_ff_pip_badge');
    this.pipWrapEl = this.container.querySelector('#_ff_pip_wrap');
    this.pipImgEl = this.container.querySelector('#_ff_pip_img');
    this.pipOverlayImagesLayerEl = this.container.querySelector('#_ff_pip_overlay_images');
    this.pipSvgEl = this.container.querySelector('#_ff_pip_svg');
    this.pipCalloutLayerEl = this.container.querySelector('#_ff_pip_callouts');
    this.imgEl = this.container.querySelector('#_ff_img');
    this.overlayImagesLayerEl = this.container.querySelector('#_ff_overlay_images');
    this.svgEl = this.container.querySelector('#_ff_svg');
    this.calloutLayerEl = this.container.querySelector('#_ff_callouts');
    this.progressFillEl = this.container.querySelector('#_ff_progress');

    this.applyBackdrop();

    if (!this.showProgress) {
      const progressTrack = this.container.querySelector('.focusflow-progress-track');
      if (progressTrack) progressTrack.style.display = 'none';
    }
  }

  /**
   * Apply Layer -1 Studio Backdrop preset & ambient glow accent from DSL meta.
   */
  applyBackdrop() {
    const preset = resolveBackdropPreset(this.dsl?.meta);
    const accent = resolveBackdropAccent(this.dsl);
    this.backdropPreset = preset;

    const curScene = this.stateMachine ? this.stateMachine.currentScene : this.dsl?.scenes?.[0];
    const cinematic3DEnabled = resolveCinematic3DConfig(this.dsl?.meta, curScene).enabled;
    const applyAttrs = (el) => {
      if (!el) return;
      el.setAttribute('data-backdrop', preset);
      el.setAttribute('data-cinematic-3d', cinematic3DEnabled ? 'true' : 'false');
      if (this.disableCamera) {
        el.setAttribute('data-studio-mode', 'true');
      } else {
        el.removeAttribute('data-studio-mode');
      }
      el.style?.setProperty?.('--ff-backdrop-accent', accent);
    };

    applyAttrs(this.stageEl);
    applyAttrs(this.viewportEl);
    applyAttrs(this.backdropLayerEl);
    if (this.container) {
      this.container.setAttribute('data-backdrop', preset);
    }
  }

  /**
   * Programmatically switch Studio Backdrop preset at runtime.
   * @param {'none' | 'obsidian' | 'frosted' | 'blueprint-dark' | 'light-studio'} preset
   */
  setBackdropPreset(preset) {
    if (!this.dsl) return;
    if (!this.dsl.meta) {
      this.dsl.meta = { title: '', viewport: { width: this.viewportWidth, height: this.viewportHeight } };
    }
    this.dsl.meta.backdrop = preset;
    this.applyBackdrop();
  }

  _initPlaybackIsland() {
    if (this.playbackIsland) return;
    const curIdx = this.getCurrentIndex ? this.getCurrentIndex() : 0;
    const initialScene = this.dsl.scenes?.[curIdx] || this.dsl.scenes?.[0];
    const initialDuration = initialScene?.duration
      ? (initialScene.duration > 100 ? initialScene.duration : initialScene.duration * 1000)
      : this.autoplayInterval * 1000;

    this.playbackIsland = new PlaybackIsland({
      container: this.stageEl,
      isPlaying: false,
      currentSceneIdx: curIdx,
      totalScenes: (this.dsl.scenes || []).length,
      currentSceneTitle: initialScene?.title || '',
      sceneElapsedMs: 0,
      sceneDurationMs: initialDuration,
      elementCount: (initialScene?.activeElements?.boxes || []).length,
      onTogglePlay: () => this.togglePlay(),
      onPrev: () => this.prev(),
      onNext: () => this.next(),
      onCycleHudMode: () => {
        const curMode = this.playbackIsland?.state.hudMode || 'full';
        const nextMode = curMode === 'full' ? 'minimal' : curMode === 'minimal' ? 'zen' : 'full';
        this.playbackIsland?.setHudMode(nextMode);
      },
      onRestoreFull: () => {
        this.playbackIsland?.setHudMode('full');
      },
    });

    // Expose DOM references for backward compatibility
    this.playBtnEl = this.playbackIsland.playBtnEl;
    this.prevBtnEl = this.playbackIsland.prevBtnEl;
    this.nextBtnEl = this.playbackIsland.nextBtnEl;
    this.sceneCounterEl = this.playbackIsland.scenePillEl;
  }

  renderElements() {
    this._renderLayerElements({
      svgEl: this.svgEl,
      overlayImagesLayerEl: this.overlayImagesLayerEl,
      calloutLayerEl: this.calloutLayerEl,
      elementsMap: this.elementsMap,
      calloutsMap: this.calloutsMap,
      glowFilterId: 'ff-glow',
      stageEl: this.viewportEl,
    });

    if (this.pipSvgEl && this.pipOverlayImagesLayerEl && this.pipCalloutLayerEl) {
      this._renderLayerElements({
        svgEl: this.pipSvgEl,
        overlayImagesLayerEl: this.pipOverlayImagesLayerEl,
        calloutLayerEl: this.pipCalloutLayerEl,
        elementsMap: this.secondaryElementsMap,
        calloutsMap: this.secondaryCalloutsMap,
        glowFilterId: 'ff-glow-pip',
        stageEl: this.pipWrapEl || this.pipViewportEl,
      });
    }

    // 6. Sliding window on-demand predecode for initial scenes [0..2]
    const curIdx = this.stateMachine ? this.stateMachine.currentIndex : (this.initialSceneIndex || 0);
    this._predecodeWindowImages(curIdx);
  }

  _renderLayerElements({
    svgEl,
    overlayImagesLayerEl,
    calloutLayerEl,
    elementsMap,
    calloutsMap,
    glowFilterId,
    stageEl,
  }) {
    if (!svgEl || !overlayImagesLayerEl || !calloutLayerEl) return;
    const elements = this.dsl.elements || { boxes: [], paths: [], dots: [] };

    // 1. Render Boxes (<rect>)
    (elements.boxes || []).forEach(box => {
      const rectEl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rectEl.setAttribute('id', glowFilterId === 'ff-glow' ? box.id : `${box.id}__pip`);
      rectEl.setAttribute('class', 'ff-box');
      rectEl.setAttribute('x', box.x);
      rectEl.setAttribute('y', box.y);
      rectEl.setAttribute('width', box.width);
      rectEl.setAttribute('height', box.height);
      rectEl.setAttribute('rx', String(box.rx || 16));
      rectEl.setAttribute('ry', String(box.ry || box.rx || 16));
      rectEl.setAttribute('vector-effect', 'non-scaling-stroke');
      rectEl.setAttribute('shape-rendering', 'geometricPrecision');

      const stroke = box.style?.stroke || 'var(--ff-accent)';
      const strokeWidth = box.style?.strokeWidth || 6;
      rectEl.setAttribute('stroke', stroke);
      rectEl.setAttribute('stroke-width', strokeWidth);

      if (box.style?.glow !== false) {
        rectEl.setAttribute('filter', `url(#${glowFilterId})`);
      }

      svgEl.appendChild(rectEl);

      const perimeter = this.geometry.getBoxPerimeter(box);
      rectEl.style.strokeDasharray = `${perimeter}`;
      rectEl.style.strokeDashoffset = `${perimeter}`;

      elementsMap.set(box.id, { data: box, dom: rectEl, type: 'box', perimeter });
    });

    // 2. Render Paths (<path>)
    (elements.paths || []).forEach(pathData => {
      const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pathEl.setAttribute('id', glowFilterId === 'ff-glow' ? pathData.id : `${pathData.id}__pip`);
      pathEl.setAttribute('class', 'ff-path');

      const d = pathData.d || this.router.route(pathData.from, pathData.to);
      pathEl.setAttribute('d', d);

      const stroke = pathData.style?.stroke || 'var(--ff-accent)';
      const strokeWidth = pathData.style?.strokeWidth || 5;
      pathEl.setAttribute('stroke', stroke);
      pathEl.setAttribute('stroke-width', strokeWidth);

      if (pathData.style?.glow !== false) {
        pathEl.setAttribute('filter', `url(#${glowFilterId})`);
      }

      if (pathData.style?.flowSpeed) {
        pathEl.style.animationDuration = `${(1.5 / pathData.style.flowSpeed).toFixed(2)}s`;
      }

      svgEl.appendChild(pathEl);

      const length = typeof pathEl.getTotalLength === 'function' ? Math.ceil(pathEl.getTotalLength()) + 20 : 200;
      pathEl.style.strokeDasharray = `${length}`;
      pathEl.style.strokeDashoffset = `${length}`;

      elementsMap.set(pathData.id, { data: pathData, dom: pathEl, type: 'path', length, d });
    });

    // 3. Render Dots (<circle>)
    (elements.dots || []).forEach(dotData => {
      const circleEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circleEl.setAttribute('id', glowFilterId === 'ff-glow' ? dotData.id : `${dotData.id}__pip`);
      circleEl.setAttribute('class', 'ff-dot');
      circleEl.setAttribute('cx', dotData.cx);
      circleEl.setAttribute('cy', dotData.cy);
      circleEl.setAttribute('r', dotData.r || 10);
      circleEl.setAttribute('fill', dotData.style?.fill || 'var(--ff-accent)');

      if (dotData.style?.glow !== false) {
        circleEl.setAttribute('filter', `url(#${glowFilterId})`);
      }

      if (dotData.style?.pulse === false) {
        circleEl.style.animation = 'none';
      }

      svgEl.appendChild(circleEl);
      elementsMap.set(dotData.id, { data: dotData, dom: circleEl, type: 'dot' });
    });

    // 4. Render Dynamic Overlay Images (<img>)
    (elements.images || []).forEach(imgData => {
      const overlayImg = document.createElement('img');
      overlayImg.setAttribute('id', glowFilterId === 'ff-glow' ? imgData.id : `${imgData.id}__pip`);
      overlayImg.setAttribute('class', `ff-overlay-img ${imgData.style?.animation || 'zoom-fade'}`);
      overlayImg.decoding = 'async';
      overlayImg.src = this.getAssetUrl(imgData.url);
      overlayImg.alt = imgData.id;

      const leftPct = ((imgData.x / this.viewportWidth) * 100).toFixed(4);
      const topPct = ((imgData.y / this.viewportHeight) * 100).toFixed(4);
      const widthPct = ((imgData.width / this.viewportWidth) * 100).toFixed(4);
      const heightPct = ((imgData.height / this.viewportHeight) * 100).toFixed(4);

      overlayImg.style.left = `${leftPct}%`;
      overlayImg.style.top = `${topPct}%`;
      overlayImg.style.width = `${widthPct}%`;
      overlayImg.style.height = `${heightPct}%`;

      if (imgData.style?.origin) {
        overlayImg.style.setProperty('--ff-origin', imgData.style.origin);
        overlayImg.style.transformOrigin = imgData.style.origin;
      }
      if (imgData.style?.borderRadius) {
        overlayImg.style.borderRadius = `${imgData.style.borderRadius}px`;
      }
      if (imgData.style?.border) {
        overlayImg.style.border = imgData.style.border;
      }
      if (imgData.style?.boxShadow === true) {
        overlayImg.style.boxShadow = '0 24px 60px rgba(0, 0, 0, 0.85), 0 0 30px rgba(56, 189, 248, 0.2)';
      } else if (typeof imgData.style?.boxShadow === 'string') {
        overlayImg.style.boxShadow = imgData.style.boxShadow;
      }

      overlayImagesLayerEl.appendChild(overlayImg);
      elementsMap.set(imgData.id, { data: imgData, dom: overlayImg, type: 'image' });
    });

    // 5. Render Callouts
    const boxes = this.dsl.elements?.boxes || [];
    (this.dsl.scenes || []).forEach(scene => {
      (scene.activeElements?.callouts || []).forEach(callout => {
        if (!calloutsMap.has(callout.id)) {
          const cardEl = document.createElement('div');
          cardEl.setAttribute('id', glowFilterId === 'ff-glow' ? callout.id : `${callout.id}__pip`);
          cardEl.setAttribute('class', 'ff-callout');
          cardEl.style.width = 'max-content';

          if (callout.style?.maxWidth) {
            cardEl.style.maxWidth = `${callout.style.maxWidth}px`;
          }
          if (callout.style?.padding) {
            cardEl.style.padding = typeof callout.style.padding === 'number' ? `${callout.style.padding}px` : callout.style.padding;
          }

          const theme = callout.theme || 'blue';
          const titleFs = callout.style?.titleFontSize ? `style="font-size: ${callout.style.titleFontSize}px"` : '';
          const descFs = callout.style?.fontSize ? `style="font-size: ${callout.style.fontSize}px; line-height: 1.45;"` : '';

          const docLang = typeof document !== 'undefined' ? document.documentElement?.lang : '';
          const currentLang = (this.lang || docLang || 'en').toLowerCase();
          const langKey = currentLang.startsWith('zh') ? 'zh' : (currentLang.startsWith('en') ? 'en' : currentLang);
          const title = callout.titleI18n?.[langKey] || callout.titleI18n?.en || callout.title;
          const desc = callout.descI18n?.[langKey] || callout.descI18n?.en || callout.desc;

          cardEl.innerHTML = `
            <div class="ff-badge ${theme}" ${titleFs}>${title}</div>
            <div class="ff-desc" ${descFs}>${desc}</div>
          `;

          calloutLayerEl.appendChild(cardEl);
          calloutsMap.set(callout.id, { data: callout, dom: cardEl });
          this._positionCalloutElement(cardEl, callout, boxes, stageEl);
        }
      });
    });
  }

  /**
   * Resolves callout position using live DOM dimensions normalized from current stage pixel size back into DSL coordinate units.
   */
  _positionCalloutElement(
    cardEl,
    callout,
    boxes = this.dsl?.elements?.boxes || [],
    stageEl = this.viewportEl,
  ) {
    if (!cardEl || !callout) return;
    const baseW = this.viewportWidth || this.dsl?.meta?.viewport?.width || 1920;
    const baseH = this.viewportHeight || this.dsl?.meta?.viewport?.height || 1080;

    // In browser stage playback, .ff-callout renders in stageEl CSS pixel space,
    // whereas targetBox coordinates live in DSL space (baseW x baseH). Convert offsetWidth/Height into DSL units.
    const measuredStageW =
      !this.disableCamera && stageEl
        ? (stageEl.clientWidth > 0
            ? stageEl.clientWidth
            : parseFloat(stageEl.style?.width) || baseW)
        : baseW;
    const measuredStageH =
      !this.disableCamera && stageEl
        ? (stageEl.clientHeight > 0
            ? stageEl.clientHeight
            : parseFloat(stageEl.style?.height) || baseH)
        : baseH;
    const stageScaleX = measuredStageW > 0 && baseW > 0 ? measuredStageW / baseW : 1;
    const stageScaleY = measuredStageH > 0 && baseH > 0 ? measuredStageH / baseH : 1;

    const cardDims =
      cardEl.offsetWidth > 0 && cardEl.offsetHeight > 0
        ? {
            width: cardEl.offsetWidth / stageScaleX,
            height: cardEl.offsetHeight / stageScaleY,
          }
        : null;

    const resolvedPos = resolveCalloutPosition(callout, boxes, cardDims, baseW, baseH);
    cardEl.style.left = normalizeCoord(resolvedPos.x, baseW);
    cardEl.style.top = normalizeCoord(resolvedPos.y, baseH);
    cardEl.style.transformOrigin = resolveCalloutTransformOrigin(callout, baseW);
  }

  _repositionAllCallouts() {
    const boxes = this.dsl?.elements?.boxes || [];
    if (this.calloutsMap && this.calloutsMap.size > 0) {
      this.calloutsMap.forEach(({ data, dom }) => {
        if (data?.docking?.mode === 'relative') {
          this._positionCalloutElement(dom, data, boxes, this.viewportEl);
        }
      });
    }
    if (this.secondaryCalloutsMap && this.secondaryCalloutsMap.size > 0) {
      this.secondaryCalloutsMap.forEach(({ data, dom }) => {
        if (data?.docking?.mode === 'relative') {
          this._positionCalloutElement(dom, data, boxes, this.pipWrapEl || this.pipViewportEl);
        }
      });
    }
  }

  /**
   * Sliding window on-demand predecoding:
   * Only predecodes images appearing in [sceneIndex .. sceneIndex + 2].
   * Unseen images remain untouched to minimize initial memory footprint.
   */
  _predecodeWindowImages(sceneIndex) {
    if (!this.dsl.scenes || this.dsl.scenes.length === 0) return;
    const windowIndices = [sceneIndex, sceneIndex + 1, sceneIndex + 2];
    for (const idx of windowIndices) {
      if (idx >= 0 && idx < this.dsl.scenes.length) {
        const sc = this.dsl.scenes[idx];
        const imageIds = sc?.activeElements?.images || [];
        for (const imgId of imageIds) {
          if (!this._decodedImageIds.has(imgId)) {
            const meta = this.elementsMap.get(imgId);
            if (meta && meta.dom && typeof meta.dom.decode === 'function') {
              this._decodedImageIds.add(imgId);
              meta.dom.decode().catch(() => {});
            }
          }
        }
      }
    }
  }

  _cancelPendingActivations() {
    this._sceneTransitionToken++;
    if (this._activateRafOuter !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this._activateRafOuter);
      this._activateRafOuter = null;
    }
    if (this._activateRafInner !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this._activateRafInner);
      this._activateRafInner = null;
    }
  }

  _mergeSceneElements(baseElements = {}, extraBoxes = [], extraPaths = []) {
    const dedupe = (base = [], extra = []) => {
      const merged = new Set((base || []).filter(Boolean));
      for (const id of extra || []) {
        if (id) merged.add(id);
      }
      return Array.from(merged);
    };
    return {
      ...baseElements,
      boxes: dedupe(baseElements.boxes, extraBoxes),
      paths: dedupe(baseElements.paths, extraPaths),
    };
  }

  _applyBridgePulseClasses(bridgePathIds = []) {
    const activeSet = new Set(bridgePathIds || []);
    const syncMap = (map) => {
      if (!map) return;
      map.forEach((meta, id) => {
        if (meta?.type === 'path' && meta.dom) {
          if (activeSet.has(id)) {
            meta.dom.classList.add('ff-bridge-pulse');
          } else {
            meta.dom.classList.remove('ff-bridge-pulse');
          }
        }
      });
    };
    syncMap(this.elementsMap);
    syncMap(this.secondaryElementsMap);
  }

  _renderMultiFocusBridge(mfState, primaryCamState, secondaryCamState) {
    if (!this.mfBridgeSvgEl) return;
    if (!mfState?.enabled || !mfState.bridgePathIds || mfState.bridgePathIds.length === 0) {
      this.mfBridgeSvgEl.innerHTML = '';
      return;
    }

    const baseW = this.viewportWidth || 1920;
    const baseH = this.viewportHeight || 1080;
    const isSplit = mfState.layout === 'split-vertical';

    const pPt = CameraKinematics.projectPointToViewportPercent(
      mfState.primaryCenterPx || { x: baseW / 2, y: baseH / 2 },
      primaryCamState || mfState.primaryCamera || { zoom: 1, x: 0, y: 0 },
      baseW,
      baseH,
      isSplit ? 'split-left' : 'full',
    );

    let sPt;
    if (isSplit) {
      const sInner = CameraKinematics.projectPointToViewportPercent(
        mfState.secondaryCenterPx || { x: baseW / 2, y: baseH / 2 },
        secondaryCamState || mfState.secondaryCamera || { zoom: 1, x: 0, y: 0 },
        baseW,
        baseH,
        'split-right',
      );
      sPt = sInner;
    } else {
      // Connect cleanly to the nearest corner/left edge of the bottom-right PIP card (left ~ 63.5%, top ~ 62.5%..96.5%)
      sPt = {
        x: pPt.x <= 63.5 ? 63.5 : 80.5,
        y: pPt.y <= 62.5 ? 62.5 : 79.5,
      };
    }

    const midX = (pPt.x + sPt.x) / 2;
    const d = `M ${pPt.x.toFixed(2)} ${pPt.y.toFixed(2)} C ${midX.toFixed(2)} ${pPt.y.toFixed(2)}, ${midX.toFixed(2)} ${sPt.y.toFixed(2)}, ${sPt.x.toFixed(2)} ${sPt.y.toFixed(2)}`;
    this.mfBridgeSvgEl.innerHTML = `
      <path class="ff-mf-bridge-line" d="${d}" />
      <circle class="ff-mf-bridge-node" cx="${pPt.x.toFixed(2)}" cy="${pPt.y.toFixed(2)}" r="0.85" />
      <circle class="ff-mf-bridge-node" cx="${sPt.x.toFixed(2)}" cy="${sPt.y.toFixed(2)}" r="0.85" />
    `;
  }

  _syncMultiFocusStage(mfState, scene) {
    const enabled = Boolean(mfState?.enabled && !this.disableCamera);
    if (this.viewportEl) {
      this.viewportEl.setAttribute('data-multifocus', enabled ? 'true' : 'false');
      this.viewportEl.setAttribute('data-multifocus-layout', mfState?.layout || 'pip-corner');
      this.viewportEl.style?.setProperty?.('--ff-mf-blur', `${mfState?.glassBackdropBlurPx ?? 12}px`);
    }
    if (this.pipViewportEl) {
      this.pipViewportEl.setAttribute('aria-hidden', enabled ? 'false' : 'true');
      this.pipViewportEl.setAttribute('data-orthogonal', 'true');
    }
    if (this.pipBadgeEl) {
      const label =
        scene?.multiFocus?.secondaryFocus?.label ||
        scene?.multiFocus?.secondaryFocus?.boxId ||
        'PIP';
      this.pipBadgeEl.textContent = enabled ? String(label) : '';
    }
    if (!enabled) {
      this._applyBridgePulseClasses([]);
      if (this.mfBridgeSvgEl) {
        this.mfBridgeSvgEl.innerHTML = '';
      }
    }
  }

  /**
   * Apply Dual-State Simulation overrides strictly inside Z=0 SVG layer (ISSUE-16 Pillar 5).
   * Restores pristine baseline styles/attributes when activeVariant is null.
   */
  _applySimulationVariantToStack({ variant, elementsMap, svgEl }) {
    if (!elementsMap || !svgEl) return;

    // 1. Clean previous Z=0 simulation badges and circuit-breaker markers
    const staleNodes = Array.from(svgEl.children || []).filter(
      (child) =>
        child?.classList?.contains('ff-sim-badge') ||
        child?.classList?.contains('ff-sim-cut-marker'),
    );
    staleNodes.forEach((node) => node.remove?.());

    // 2. Restore baseline attributes and remove simulation classes
    const simClasses = [
      'ff-sim-effect-pulse',
      'ff-sim-effect-alert-flash',
      'ff-sim-effect-dim',
      'ff-sim-flow-stream',
      'ff-sim-flow-boost',
      'ff-sim-flow-cut',
      'ff-sim-flow-stalled',
    ];
    elementsMap.forEach((meta) => {
      const dom = meta?.dom;
      if (!dom) return;
      dom.removeAttribute?.('data-sim-tone');
      dom.removeAttribute?.('data-sim-flow');
      dom.classList?.remove(...simClasses);
      if (meta.type === 'box') {
        dom.setAttribute?.('stroke', meta.data?.style?.stroke || 'var(--ff-accent)');
      } else if (meta.type === 'path') {
        dom.setAttribute?.('stroke', meta.data?.style?.stroke || 'var(--ff-accent)');
        if (meta.data?.style?.flowSpeed) {
          dom.style.animationDuration = `${(1.5 / meta.data.style.flowSpeed).toFixed(2)}s`;
        } else {
          dom.style.animationDuration = '';
        }
      } else if (meta.type === 'dot') {
        dom.setAttribute?.('fill', meta.data?.style?.fill || 'var(--ff-accent)');
      }
    });

    if (!variant) return;

    const elemOverrideMap = new Map(
      (variant.elementOverrides || []).map((ov) => [ov.elementId, ov]),
    );
    const pathOverrideMap = new Map(
      (variant.pathOverrides || []).map((ov) => [ov.pathId, ov]),
    );

    const ns = 'http://www.w3.org/2000/svg';

    // 3. Apply node (box / dot) state overrides & Z=0 corner badges
    elementsMap.forEach((meta, id) => {
      if (meta.type !== 'box' && meta.type !== 'dot') return;
      const ov = elemOverrideMap.get(id);
      if (!ov || !meta.dom) return;

      const dom = meta.dom;
      const toneColor = ov.tone ? SIMULATION_TONE_COLORS[ov.tone] : undefined;
      if (ov.tone) {
        dom.setAttribute?.('data-sim-tone', ov.tone);
        if (toneColor) {
          dom.setAttribute?.(meta.type === 'box' ? 'stroke' : 'fill', toneColor);
        }
      }
      if (ov.effect && ov.effect !== 'none') {
        dom.classList?.add(`ff-sim-effect-${ov.effect}`);
      }
      // Ensure overridden nodes remain visible in simulation state
      dom.classList?.add('active');
      if (meta.type === 'box') {
        dom.style.strokeDasharray = 'none';
        dom.style.strokeDashoffset = '0';
      }
      if (ov.effect !== 'dim') {
        dom.style.opacity = '0.98';
      }

      if (ov.badge && typeof document !== 'undefined') {
        const group = document.createElementNS(ns, 'g');
        group.setAttribute('class', 'ff-sim-badge');
        group.setAttribute('data-element-id', id);
        if (ov.tone) group.setAttribute('data-sim-tone', ov.tone);
        if (toneColor) {
          group.style?.setProperty?.('--ff-sim-badge-color', toneColor);
        }

        const badgeText = String(ov.badge);
        const badgeW = Math.max(68, badgeText.length * 10 + 22);
        const badgeH = 26;
        const bx =
          meta.type === 'box'
            ? (Number(meta.data.x) || 0) + (Number(meta.data.width) || 0) - badgeW - 6
            : (Number(meta.data.cx) || 0) + 12;
        const by =
          meta.type === 'box'
            ? Math.max(4, (Number(meta.data.y) || 0) - badgeH / 2)
            : Math.max(4, (Number(meta.data.cy) || 0) - badgeH - 4);

        const bgRect = document.createElementNS(ns, 'rect');
        bgRect.setAttribute('class', 'ff-sim-badge-bg');
        bgRect.setAttribute('x', String(Math.round(bx)));
        bgRect.setAttribute('y', String(Math.round(by)));
        bgRect.setAttribute('width', String(Math.round(badgeW)));
        bgRect.setAttribute('height', String(badgeH));
        bgRect.setAttribute('rx', '8');
        if (toneColor) bgRect.setAttribute('stroke', toneColor);

        const labelEl = document.createElementNS(ns, 'text');
        labelEl.setAttribute('class', 'ff-sim-badge-text');
        labelEl.setAttribute('x', String(Math.round(bx + 11)));
        labelEl.setAttribute('y', String(Math.round(by + badgeH / 2)));
        labelEl.textContent = badgeText;
        if (toneColor) labelEl.setAttribute('fill', toneColor);

        group.appendChild(bgRect);
        group.appendChild(labelEl);
        svgEl.appendChild(group);
      }
    });

    // 4. Apply path flow overrides (stream / boost / cut / stalled) & midpoint circuit-breaker markers
    elementsMap.forEach((meta, id) => {
      if (meta.type !== 'path') return;
      const pov = pathOverrideMap.get(id);
      if (!pov || !meta.dom) return;

      const dom = meta.dom;
      const flowMode = pov.flowMode || 'stream';
      const toneColor = pov.tone
        ? SIMULATION_TONE_COLORS[pov.tone]
        : flowMode === 'cut'
          ? SIMULATION_TONE_COLORS.danger
          : flowMode === 'boost'
            ? SIMULATION_TONE_COLORS.positive
            : flowMode === 'stalled'
              ? SIMULATION_TONE_COLORS.warning
              : undefined;

      dom.setAttribute?.('data-sim-flow', flowMode);
      if (pov.tone) {
        dom.setAttribute?.('data-sim-tone', pov.tone);
      }
      if (toneColor) {
        dom.setAttribute?.('stroke', toneColor);
      }

      dom.classList?.remove('ff-stream', 'ff-path-pulse');
      dom.classList?.add('active', `ff-sim-flow-${flowMode}`);
      if (flowMode === 'stream') {
        dom.classList?.add('ff-stream');
      }
      dom.style.strokeDashoffset = '0';

      if (flowMode === 'cut' && typeof document !== 'undefined' && this.router) {
        const midpoint = this.router.resolvePathMidpoint(meta.data, dom);
        const markerGroup = document.createElementNS(ns, 'g');
        markerGroup.setAttribute('class', 'ff-sim-cut-marker');
        markerGroup.setAttribute('data-path-id', id);

        const circle = document.createElementNS(ns, 'circle');
        circle.setAttribute('class', 'ff-sim-cut-marker-bg');
        circle.setAttribute('cx', String(Math.round(midpoint.x)));
        circle.setAttribute('cy', String(Math.round(midpoint.y)));
        circle.setAttribute('r', '18');
        if (toneColor) circle.setAttribute('stroke', toneColor);

        const cross = document.createElementNS(ns, 'path');
        cross.setAttribute('class', 'ff-sim-cut-marker-cross');
        cross.setAttribute('d', this.router.buildCutBreakPath(midpoint, 9));
        if (toneColor) cross.setAttribute('stroke', toneColor);

        markerGroup.appendChild(circle);
        markerGroup.appendChild(cross);
        svgEl.appendChild(markerGroup);
      }
    });
  }

  _applySimulationVariantToScene(scene) {
    const variant = resolveActiveStateVariant(this.dsl?.meta, scene, this._runtimeVariantOverride);
    this._activeVariant = variant;

    if (this.viewportEl) {
      this.viewportEl.setAttribute('data-variant-id', variant ? variant.id : 'baseline');
    }
    this._applySimulationVariantToStack({
      variant,
      elementsMap: this.elementsMap,
      svgEl: this.svgEl,
    });
    if (this.pipSvgEl && this._activeMultiFocusState?.enabled) {
      this._applySimulationVariantToStack({
        variant,
        elementsMap: this.secondaryElementsMap,
        svgEl: this.pipSvgEl,
      });
    }
    return variant;
  }

  setActiveVariant(variantId) {
    this._runtimeVariantOverride = variantId === null ? 'baseline' : variantId;
    const curScene = this.stateMachine ? this.stateMachine.currentScene : this.dsl?.scenes?.[0];
    const resolved = this._applySimulationVariantToScene(curScene);
    this.emit('variantChange', resolved);
    return resolved;
  }

  getActiveVariant() {
    return this._activeVariant;
  }

  getVariants() {
    return Array.isArray(this.dsl?.meta?.variants) ? this.dsl.meta.variants : [];
  }

  applyScene(index, scene, animate = true) {
    // 0. Cancel any pending RAF activations from previous scene transitions
    this._cancelPendingActivations();
    const currentToken = this._sceneTransitionToken;

    // Trigger sliding-window predecoding for [index .. index + 2]
    this._predecodeWindowImages(index);

    const boxes = this.dsl?.elements?.boxes || [];
    const mfState = !this.disableCamera
      ? CameraKinematics.resolveMultiFocusCameras(scene, {
          boxes,
          baseWidth: this.viewportWidth,
          baseHeight: this.viewportHeight,
        })
      : { enabled: false, layout: 'pip-corner', glassBackdropBlurPx: 12, bridgePathIds: [] };

    this._activeMultiFocusState = mfState;
    this._syncMultiFocusStage(mfState, scene);

    const primaryCam = mfState.enabled && mfState.primaryCamera ? mfState.primaryCamera : scene.camera;
    const primaryElements = mfState.enabled
      ? this._mergeSceneElements(
          scene.activeElements,
          mfState.primaryFocus?.boxId ? [mfState.primaryFocus.boxId] : [],
          mfState.bridgePathIds,
        )
      : scene.activeElements;
    const secondaryElements = mfState.enabled
      ? this._mergeSceneElements(
          scene.activeElements,
          mfState.secondaryFocus?.boxId ? [mfState.secondaryFocus.boxId] : [],
          mfState.bridgePathIds,
        )
      : null;

    // 1. Camera Transition (primary + strictly orthogonal secondary)
    this.camera.apply(primaryCam, animate, scene);
    if (this.secondaryCamera && mfState.enabled && mfState.secondaryCamera) {
      this.secondaryCamera.apply(mfState.secondaryCamera, animate, null);
    }

    // 2. Reset Animated Elements (retain shared images & hold exiting images beneath cross-fade)
    const nextImageIds = new Set(scene?.activeElements?.images || []);
    this.animator.resetAll({
      keepImageIds: nextImageIds,
      deferExitingImages: animate,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    });
    if (this.secondaryAnimator) {
      this.secondaryAnimator.resetAll({
        keepImageIds: mfState.enabled ? nextImageIds : new Set(),
        deferExitingImages: mfState.enabled ? animate : false,
        viewportWidth: this.viewportWidth,
        viewportHeight: this.viewportHeight,
      });
    }

    // 3. Staggered Activation
    const activateBoth = (opts) => {
      this.animator.activate(primaryElements, opts);
      if (this.secondaryAnimator && secondaryElements) {
        this.secondaryAnimator.activate(secondaryElements, opts);
      }
      this._applyBridgePulseClasses(mfState.enabled ? mfState.bridgePathIds : []);
      if (mfState.enabled) {
        this._renderMultiFocusBridge(mfState, primaryCam, mfState.secondaryCamera);
      }
      this._applySimulationVariantToScene(scene);
    };

    if (!animate) {
      activateBoth({
        cameraDuration: 0,
        animate: false,
        viewportWidth: this.viewportWidth,
        viewportHeight: this.viewportHeight,
      });
    } else if (typeof requestAnimationFrame !== 'undefined') {
      this._activateRafOuter = requestAnimationFrame(() => {
        this._activateRafOuter = null;
        if (this._sceneTransitionToken !== currentToken) return;

        this._activateRafInner = requestAnimationFrame(() => {
          this._activateRafInner = null;
          if (this._sceneTransitionToken !== currentToken) return;

          const rawDuration = primaryCam?.duration !== undefined ? primaryCam.duration : 1.2;
          const cameraDuration = rawDuration > 0 ? rawDuration : 0;
          activateBoth({
            cameraDuration,
            animate: true,
            viewportWidth: this.viewportWidth,
            viewportHeight: this.viewportHeight,
          });
        });
      });
    } else {
      const rawDuration = primaryCam?.duration !== undefined ? primaryCam.duration : 1.2;
      const cameraDuration = rawDuration > 0 ? rawDuration : 0;
      activateBoth({
        cameraDuration,
        animate: false,
        viewportWidth: this.viewportWidth,
        viewportHeight: this.viewportHeight,
      });
    }

    // 4. Update UI Tab & Progress Bar
    this.updateControlsUI(index);

    if (this.options.onSceneChange) {
      this.options.onSceneChange(index, scene);
    }
  }

  updateControlsUI(activeIdx) {
    const total = this.dsl.scenes.length;
    const progress = total > 1 ? (activeIdx / (total - 1)) * 100 : 100;
    if (this.progressFillEl) {
      this.progressFillEl.style.width = `${progress}%`;
    }

    if (this.playbackIsland) {
      const activeScene = this.dsl.scenes?.[activeIdx];
      const dur = activeScene?.duration
        ? (activeScene.duration > 100 ? activeScene.duration : activeScene.duration * 1000)
        : this.autoplayInterval * 1000;
      this.playbackIsland.update({
        currentSceneIdx: activeIdx,
        totalScenes: total,
        currentSceneTitle: activeScene?.title || '',
        sceneElapsedMs: 0,
        sceneDurationMs: dur,
        elementCount: (activeScene?.activeElements?.boxes || []).length,
      });
    }
  }

  updatePlayButton(isPlaying) {
    if (this.playbackIsland) {
      this.playbackIsland.update({ isPlaying: !!isPlaying });
    }
  }

  // Event Bus APIs
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      for (const cb of this.listeners.get(event)) {
        try {
          cb(data);
        } catch (err) {
          console.error(`[FocusFlow] Error in event listener for "${event}":`, err);
        }
      }
    }
  }

  // Internal helper for audio track synchronization
  _syncAudioTime(timeMs) {
    if (!this.audioEl || isNaN(timeMs)) return;
    const targetSec = Math.max(0, timeMs / 1000);
    if (this.audioEl.readyState >= 1) {
      try {
        this.audioEl.currentTime = targetSec;
      } catch {}
      this._pendingSeekSec = undefined;
    } else {
      this._pendingSeekSec = targetSec;
    }
  }

  // Public APIs
  goToStep(index, animate = true) {
    this.stateMachine.goTo(index, animate);
    if (this.audioEl) {
      const timeMs = this.stateMachine.getSceneStartTime(index);
      this._syncAudioTime(timeMs);
    }
  }

  goTo(index, animate = true) {
    this.goToStep(index, animate);
  }

  goToScene(index, animate = true) {
    this.goToStep(index, animate);
  }

  seekTo(timeMs) {
    const res = this.stateMachine.seekTo(timeMs);
    this._syncAudioTime(timeMs);

    // 1. Synchronize frame-accurate camera interpolation (primary + orthogonal secondary MultiFocus)
    if (this.camera && !this.disableCamera && this.dsl.scenes && this.dsl.scenes.length > 0) {
      const curScene = this.dsl.scenes[res.index];
      const boxes = this.dsl?.elements?.boxes || [];
      const curMf = CameraKinematics.resolveMultiFocusCameras(curScene, {
        boxes,
        baseWidth: this.viewportWidth,
        baseHeight: this.viewportHeight,
      });
      const targetCam =
        curMf.enabled && curMf.primaryCamera
          ? curMf.primaryCamera
          : (curScene?.camera || { zoom: 1, x: 0, y: 0, duration: 1.2 });

      const prevScene = res.index > 0 ? this.dsl.scenes[res.index - 1] : null;
      const prevMf = prevScene
        ? CameraKinematics.resolveMultiFocusCameras(prevScene, {
            boxes,
            baseWidth: this.viewportWidth,
            baseHeight: this.viewportHeight,
          })
        : null;
      const prevCam = prevScene
        ? (prevMf?.enabled && prevMf.primaryCamera ? prevMf.primaryCamera : (prevScene.camera || { zoom: 1, x: 0, y: 0 }))
        : targetCam;
      const camDurMs = this.camera.resolveDurationMs(prevCam, targetCam);

      if (prevScene && camDurMs > 0 && res.localOffset < camDurMs) {
        const progress = Math.min(1, Math.max(0, res.localOffset / camDurMs));
        this.camera.applyInterpolated(prevCam, targetCam, progress, { scene: curScene });
      } else {
        this.camera.apply(targetCam, false, curScene);
      }

      if (curMf.enabled && this.secondaryCamera && curMf.secondaryCamera) {
        if (prevScene && prevMf?.enabled && prevMf.secondaryCamera && camDurMs > 0 && res.localOffset < camDurMs) {
          const progress = Math.min(1, Math.max(0, res.localOffset / camDurMs));
          this.secondaryCamera.applyInterpolated(prevMf.secondaryCamera, curMf.secondaryCamera, progress, {
            motionProfile: 'classic',
            cinematic3D: false,
          });
        } else {
          this.secondaryCamera.apply(curMf.secondaryCamera, false, null);
        }
        this._renderMultiFocusBridge(
          curMf,
          this.camera.getCurrentCamera(),
          this.secondaryCamera.getCurrentCamera(),
        );
      }
    }

    // 2. Offline deterministic Cross-Fade image interpolation (DESIGN-76 §4.6 / XFADE-05)
    this._interpolateCrossFadeImages(res);

    // 3. Deterministic Dual-State Simulation overrides at exact virtual timestamp
    const activeScene = this.dsl.scenes?.[res.index];
    this._applySimulationVariantToScene(activeScene);

    return res;
  }

  /**
   * Deterministic synchronous Cross-Fade frame interpolation for offline seekTo() / render-worker
   */
  _interpolateCrossFadeImages(res) {
    if (!this.dsl.scenes || this.dsl.scenes.length === 0 || !this.animator) return;

    const curIndex = res.index;
    const curScene = this.dsl.scenes[curIndex];
    const prevScene = curIndex > 0 ? this.dsl.scenes[curIndex - 1] : null;
    if (!curScene) return;

    const curImages = curScene.activeElements?.images || [];
    const prevImages = prevScene ? (prevScene.activeElements?.images || []) : [];

    // Find incoming cross-fade / backdrop images
    const incomingCrossFadeMetas = [];
    curImages.forEach((imgId, idx) => {
      const meta = this.elementsMap.get(imgId);
      if (meta && this.animator._isCrossFadeMode(meta, this.viewportWidth, this.viewportHeight)) {
        incomingCrossFadeMetas.push({ meta, index: idx });
      }
    });

    // When transitioning from prevScene and incoming cross-fade images exist
    if (prevScene && incomingCrossFadeMetas.length > 0) {
      const transitionDurationMs = 320;

      if (res.localOffset < transitionDurationMs) {
        const p = Math.min(1, Math.max(0, res.localOffset / transitionDurationMs));
        const alpha = 1 - Math.pow(1 - p, 3); // easeOutCubic

        // 1. Interpolate exiting images from previous scene
        prevImages.forEach((prevId) => {
          if (!curImages.includes(prevId)) {
            const prevMeta = this.elementsMap.get(prevId);
            if (prevMeta && prevMeta.dom) {
              const prevDom = prevMeta.dom;
              const isCovered = incomingCrossFadeMetas.some(({ meta: incMeta }) => {
                const isOpaque = (incMeta.data?.style?.opacity ?? 1.0) >= 0.95;
                const covers = this.animator._rectContainsOrCovers(incMeta.data, prevMeta.data, 0.9);
                return isOpaque && covers;
              });

              prevDom.style.transition = 'none';
              if (isCovered) {
                // Sits directly underneath incoming image
                prevDom.style.zIndex = '2';
                prevDom.style.opacity = '1';
                prevDom.classList.add('active');
              } else {
                // Not covered: fade out proportionally
                prevDom.style.zIndex = '1';
                const baseOpacity = prevMeta.data?.style?.opacity ?? 1.0;
                prevDom.style.opacity = ((1 - alpha) * baseOpacity).toFixed(4);
                if (alpha >= 0.99) {
                  prevDom.classList.remove('active');
                } else {
                  prevDom.classList.add('active');
                }
              }
            }
          }
        });

        // 2. Interpolate incoming cross-fade images
        incomingCrossFadeMetas.forEach(({ meta, index }) => {
          const dom = meta.dom;
          const targetOpacity = meta.data?.style?.opacity ?? 1.0;
          const baseZ = meta.data?.style?.zIndex ?? (10 + index);

          dom.style.transition = 'none';
          dom.style.zIndex = `${baseZ}`;
          dom.style.opacity = (alpha * targetOpacity).toFixed(4);
          dom.classList.add('active');
        });
        return;
      }
    }

    // Outside transition window (localOffset >= 320): ensure any exiting images from prevScene are hidden
    if (prevImages.length > 0) {
      prevImages.forEach((prevId) => {
        if (!curImages.includes(prevId)) {
          const prevMeta = this.elementsMap.get(prevId);
          if (prevMeta && prevMeta.dom) {
            prevMeta.dom.style.opacity = '0';
            prevMeta.dom.style.zIndex = '';
            prevMeta.dom.classList.remove('active');
          }
        }
      });
    }

    // Ensure incoming cross-fade images reach full target opacity
    if (incomingCrossFadeMetas.length > 0) {
      incomingCrossFadeMetas.forEach(({ meta, index }) => {
        const dom = meta.dom;
        const targetOpacity = meta.data?.style?.opacity ?? 1.0;
        const baseZ = meta.data?.style?.zIndex ?? (10 + index);
        dom.style.transition = 'none';
        dom.style.zIndex = `${baseZ}`;
        dom.style.opacity = `${targetOpacity}`;
        dom.classList.add('active');
      });
    }
  }

  get isPlaying() {
    return this.stateMachine ? this.stateMachine.isPlaying : false;
  }

  getCurrentScene() {
    return this.stateMachine ? this.stateMachine.currentScene : null;
  }

  getCurrentIndex() {
    return this.stateMachine ? this.stateMachine.currentIndex : 0;
  }

  getSceneCount() {
    return this.stateMachine ? this.stateMachine.totalScenes : (this.dsl.scenes || []).length;
  }

  getSceneDuration(index) {
    return this.stateMachine ? this.stateMachine.getSceneDuration(index) : this.autoplayInterval;
  }

  getTotalDuration() {
    return this.stateMachine ? this.stateMachine.getTotalDuration() : 0;
  }

  next() {
    this.stateMachine.next();
    if (this.audioEl) {
      const timeMs = this.stateMachine.getSceneStartTime(this.stateMachine.currentIndex);
      this._syncAudioTime(timeMs);
    }
  }

  prev() {
    this.stateMachine.prev();
    if (this.audioEl) {
      const timeMs = this.stateMachine.getSceneStartTime(this.stateMachine.currentIndex);
      this._syncAudioTime(timeMs);
    }
  }

  play() {
    this.stateMachine.play();
  }

  pause() {
    this.stateMachine.pause();
  }

  togglePlay() {
    this.stateMachine.togglePlay();
  }

  toggleDebugMode(forceState) {
    if (this.hud) {
      this.hud.toggle(forceState);
    }
  }

  setShowControls(show) {
    this.showControls = !!show;
    if (this.showControls) {
      if (!this.playbackIsland) {
        this._initPlaybackIsland();
      }
      if (this.playbackIsland?.rootEl) {
        this.playbackIsland.rootEl.style.display = 'block';
      }
    } else {
      if (this.playbackIsland?.rootEl) {
        this.playbackIsland.rootEl.style.display = 'none';
      }
    }
    const controls = this.container.querySelector('.focusflow-controls');
    if (controls) {
      controls.style.display = this.showControls ? 'flex' : 'none';
    }
  }

  _updateMicroProgress(elapsedMs, durationMs) {
    if (!this.progressFillEl || !this.dsl.scenes || this.dsl.scenes.length === 0) return;
    const total = this.dsl.scenes.length;
    if (total <= 1) {
      this.progressFillEl.style.width = '100%';
      return;
    }
    const curIdx = this.stateMachine ? this.stateMachine.currentIndex : 0;
    const sceneFraction = durationMs > 0 ? Math.min(1, Math.max(0, elapsedMs / durationMs)) : 0;
    const overallProgress = Math.min(100, Math.max(0, ((curIdx + sceneFraction) / (total - 1)) * 100));
    this.progressFillEl.style.width = `${overallProgress.toFixed(2)}%`;
  }

  updateStageLayout() {
    if (!this.container || !this.wrapEl) return;
    if (this.disableCamera) {
      // In studio mode, wrap occupies 100% of container so infinite canvas controls absolute coordinates
      if (this.viewportEl) {
        this.viewportEl.style.width = '100%';
        this.viewportEl.style.height = '100%';
        this.viewportEl.style.left = '0px';
        this.viewportEl.style.top = '0px';
      }
      this.wrapEl.style.width = '100%';
      this.wrapEl.style.height = '100%';
      this.wrapEl.style.left = '0px';
      this.wrapEl.style.top = '0px';
      return;
    }

    const host = this.stageEl || this.container;
    const stageW = host.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1920);
    const stageH = host.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 1080);
    const natW = this.viewportWidth || this.dsl.meta?.viewport?.width || 1920;
    const natH = this.viewportHeight || this.dsl.meta?.viewport?.height || 1080;

    if (stageW <= 0 || stageH <= 0 || natW <= 0 || natH <= 0) return;

    // 解析目标画幅比例 (默认 16:9)
    const aspectStr = this.dsl.meta?.viewport?.aspectRatio;
    let targetAspect = 16 / 9;
    if (aspectStr === '16:10') targetAspect = 16 / 10;
    else if (aspectStr === '4:3') targetAspect = 4 / 3;
    else if (aspectStr === '9:16') targetAspect = 9 / 16;
    else if (natW > 0 && natH > 0 && !aspectStr) targetAspect = natW / natH;

    const stageAspect = stageW / stageH;
    let fitW, fitH, offsetX, offsetY;
    if (stageAspect > targetAspect) {
      fitH = stageH;
      fitW = Math.round(stageH * targetAspect);
      offsetX = Math.round((stageW - fitW) / 2);
      offsetY = 0;
    } else {
      fitW = stageW;
      fitH = Math.round(stageW / targetAspect);
      offsetX = 0;
      offsetY = Math.round((stageH - fitH) / 2);
    }

    // 1. 将 16:9 目标画幅硬锁在 .focusflow-viewport 裁切容器上，阻断宽屏运镜溢流
    if (this.viewportEl) {
      this.viewportEl.style.width = `${fitW}px`;
      this.viewportEl.style.height = `${fitH}px`;
      this.viewportEl.style.left = `${offsetX}px`;
      this.viewportEl.style.top = `${offsetY}px`;
    }

    // 2. 内部 .focusflow-wrap 恒定填满 100% 视口，并在视口边界内由 CameraKinematics 放缩
    this.wrapEl.style.width = '100%';
    this.wrapEl.style.height = '100%';
    this.wrapEl.style.left = '0px';
    this.wrapEl.style.top = '0px';

    if (this.imgEl) {
      this.imgEl.style.width = '100%';
      this.imgEl.style.height = '100%';
    }
    if (this.svgEl) {
      this.svgEl.style.width = '100%';
      this.svgEl.style.height = '100%';
    }
    if (this.pipImgEl) {
      this.pipImgEl.style.width = '100%';
      this.pipImgEl.style.height = '100%';
    }
    if (this.pipSvgEl) {
      this.pipSvgEl.style.width = '100%';
      this.pipSvgEl.style.height = '100%';
    }

    if (this.camera && !this.disableCamera) {
      this.camera.apply(this.camera.getCurrentCamera(), false, this.stateMachine?.currentScene || null);
    }
    if (this.secondaryCamera && !this.disableCamera && this._activeMultiFocusState?.enabled) {
      this.secondaryCamera.apply(this.secondaryCamera.getCurrentCamera(), false, null);
    }
    this._repositionAllCallouts();
  }

  clearElements() {
    if (this.animator) {
      this.animator.clearAllTimers();
    }
    if (this.secondaryAnimator) {
      this.secondaryAnimator.clearAllTimers();
    }
    if (this._decodedImageIds) {
      this._decodedImageIds.clear();
    }
    const clearSvg = (svg) => {
      if (!svg) return;
      const children = Array.from(svg.children);
      children.forEach(child => {
        if (child.tagName.toLowerCase() !== 'defs') {
          child.remove();
        }
      });
    };
    clearSvg(this.svgEl);
    clearSvg(this.pipSvgEl);
    if (this.mfBridgeSvgEl) {
      this.mfBridgeSvgEl.innerHTML = '';
    }
    if (this.overlayImagesLayerEl) {
      this.overlayImagesLayerEl.innerHTML = '';
    }
    if (this.pipOverlayImagesLayerEl) {
      this.pipOverlayImagesLayerEl.innerHTML = '';
    }
    if (this.calloutLayerEl) {
      this.calloutLayerEl.innerHTML = '';
    }
    if (this.pipCalloutLayerEl) {
      this.pipCalloutLayerEl.innerHTML = '';
    }
    this.elementsMap.clear();
    this.calloutsMap.clear();
    this.secondaryElementsMap.clear();
    this.secondaryCalloutsMap.clear();
  }

  setLanguage(lang) {
    if (!lang || this.lang === lang) return;
    this.lang = lang;
    this.clearElements();
    this.renderElements();
    const curIdx = this.stateMachine ? this.stateMachine.currentIndex : 0;
    const curScene = this.dsl.scenes?.[curIdx] || this.dsl.scenes?.[0];
    if (curScene) {
      this.applyScene(curIdx, curScene, false);
    }
  }

  updateDSL(newDSL, options = {}) {
    if (!newDSL) return;
    if (options.lang) {
      this.lang = options.lang;
    }
    this._cancelPendingActivations();
    if (this.animator) {
      this.animator.clearAllTimers();
    }
    if (this.secondaryAnimator) {
      this.secondaryAnimator.clearAllTimers();
    }
    if (this._decodedImageIds) {
      this._decodedImageIds.clear();
    }
    this.dsl = newDSL;
    this.applyBackdrop();
    if (this.camera) {
      this.camera.setMeta(newDSL?.meta);
      this.camera.setElementBoxes(newDSL?.elements?.boxes || []);
    }
    if (this.secondaryCamera) {
      this.secondaryCamera.setElementBoxes(newDSL?.elements?.boxes || []);
    }
    this.audioTracks = newDSL.audio?.tracks || [];
    this.initAudio();
    if (this.stateMachine) {
      this.stateMachine.scenes = newDSL.scenes || [];
    }
    this.clearElements();
    this.renderElements();
    const curIdx = this.stateMachine ? this.stateMachine.currentIndex : 0;
    const curScene = this.dsl.scenes?.[curIdx] || this.dsl.scenes?.[0];
    if (curScene) {
      this.applyScene(curIdx, curScene, false);
    }
  }

  destroy() {
    this._cancelPendingActivations();
    if (this.animator) {
      this.animator.clearAllTimers();
    }
    if (this.secondaryAnimator) {
      this.secondaryAnimator.clearAllTimers();
    }
    if (this._decodedImageIds) {
      this._decodedImageIds.clear();
    }
    if (this.playbackIsland) {
      this.playbackIsland.destroy();
      this.playbackIsland = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (typeof window !== 'undefined' && this._onWindowResize) {
      window.removeEventListener('resize', this._onWindowResize);
      window.removeEventListener('orientationchange', this._onWindowResize);
      this._onWindowResize = null;
    }
    this.events.unbind();
    this.stateMachine.destroy();
    if (this.hud) this.hud.destroy();
    if (this.camera?.destroy) this.camera.destroy();
    if (this.secondaryCamera?.destroy) this.secondaryCamera.destroy();
    if (this.audioEl) {
      this._pendingSeekSec = undefined;
      this.audioEl.pause();
      this.audioEl = null;
    }
    this.listeners.clear();
    this.container.innerHTML = '';
  }
}
