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

    this.initialSceneIndex = typeof options.initialSceneIndex === 'number' && options.initialSceneIndex >= 0
      ? options.initialSceneIndex
      : 0;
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
    this.camera = new CameraKinematics(this.wrapEl, this.viewportWidth, this.viewportHeight, { disabled: this.disableCamera });
    this.geometry = new GeometryCalculator(this.svgEl, this.viewportWidth, this.viewportHeight);
    this.router = new BezierRouter(this.elementsMap, { debug: this.debug });
    this.animator = new MotionAnimator(this.elementsMap, this.calloutsMap, {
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
            if (this.geometry) {
              this.geometry.viewportWidth = natW;
              this.geometry.viewportHeight = natH;
            }
            if (this.camera) {
              this.camera.baseWidth = natW;
              this.camera.baseHeight = natH;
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
        </div>
      </div>
    `;

    this.stageEl = this.container.querySelector('.focusflow-stage');
    this.viewportEl = this.container.querySelector('#_ff_viewport');
    this.wrapEl = this.container.querySelector('#_ff_wrap');
    this.imgEl = this.container.querySelector('#_ff_img');
    this.overlayImagesLayerEl = this.container.querySelector('#_ff_overlay_images');
    this.svgEl = this.container.querySelector('#_ff_svg');
    this.calloutLayerEl = this.container.querySelector('#_ff_callouts');
    this.progressFillEl = this.container.querySelector('#_ff_progress');

    if (!this.showProgress) {
      const progressTrack = this.container.querySelector('.focusflow-progress-track');
      if (progressTrack) progressTrack.style.display = 'none';
    }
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
    const elements = this.dsl.elements || { boxes: [], paths: [], dots: [] };

    // 1. Render Boxes (<rect>)
    (elements.boxes || []).forEach(box => {
      const rectEl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rectEl.setAttribute('id', box.id);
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
        rectEl.setAttribute('filter', 'url(#ff-glow)');
      }

      this.svgEl.appendChild(rectEl);

      // Compute precise perimeter & set initial dash offset
      const perimeter = this.geometry.getBoxPerimeter(box);
      rectEl.style.strokeDasharray = `${perimeter}`;
      rectEl.style.strokeDashoffset = `${perimeter}`;

      this.elementsMap.set(box.id, { data: box, dom: rectEl, type: 'box', perimeter });
    });

    // 2. Render Paths (<path>)
    (elements.paths || []).forEach(pathData => {
      const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pathEl.setAttribute('id', pathData.id);
      pathEl.setAttribute('class', 'ff-path');

      // Auto-compute Bézier route if 'from' and 'to' are given without explicit 'd'
      const d = pathData.d || this.router.route(pathData.from, pathData.to);
      pathEl.setAttribute('d', d);

      const stroke = pathData.style?.stroke || 'var(--ff-accent)';
      const strokeWidth = pathData.style?.strokeWidth || 5;
      pathEl.setAttribute('stroke', stroke);
      pathEl.setAttribute('stroke-width', strokeWidth);

      if (pathData.style?.glow !== false) {
        pathEl.setAttribute('filter', 'url(#ff-glow)');
      }

      if (pathData.style?.flowSpeed) {
        pathEl.style.animationDuration = `${(1.5 / pathData.style.flowSpeed).toFixed(2)}s`;
      }

      this.svgEl.appendChild(pathEl);

      // Auto measure path length
      const length = Math.ceil(pathEl.getTotalLength()) + 20;
      pathEl.style.strokeDasharray = `${length}`;
      pathEl.style.strokeDashoffset = `${length}`;

      this.elementsMap.set(pathData.id, { data: pathData, dom: pathEl, type: 'path', length, d });
    });

    // 3. Render Dots (<circle>)
    (elements.dots || []).forEach(dotData => {
      const circleEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circleEl.setAttribute('id', dotData.id);
      circleEl.setAttribute('class', 'ff-dot');
      circleEl.setAttribute('cx', dotData.cx);
      circleEl.setAttribute('cy', dotData.cy);
      circleEl.setAttribute('r', dotData.r || 10);
      circleEl.setAttribute('fill', dotData.style?.fill || 'var(--ff-accent)');

      if (dotData.style?.glow !== false) {
        circleEl.setAttribute('filter', 'url(#ff-glow)');
      }

      if (dotData.style?.pulse === false) {
        circleEl.style.animation = 'none';
      }

      this.svgEl.appendChild(circleEl);
      this.elementsMap.set(dotData.id, { data: dotData, dom: circleEl, type: 'dot' });
    });

    // 4. Render Dynamic Overlay Images (<img>)
    (elements.images || []).forEach(imgData => {
      const overlayImg = document.createElement('img');
      overlayImg.setAttribute('id', imgData.id);
      overlayImg.setAttribute('class', `ff-overlay-img ${imgData.style?.animation || 'zoom-fade'}`);
      overlayImg.decoding = 'async';
      overlayImg.src = this.getAssetUrl(imgData.url);
      overlayImg.alt = imgData.id;

      // Coordinate mapping relative to logical viewport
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

      this.overlayImagesLayerEl.appendChild(overlayImg);
      this.elementsMap.set(imgData.id, { data: imgData, dom: overlayImg, type: 'image' });
    });

    // 5. Render Callouts
    const baseW = this.viewportWidth || this.dsl.meta?.viewport?.width || 1920;
    const baseH = this.viewportHeight || this.dsl.meta?.viewport?.height || 1080;
    const boxes = this.dsl.elements?.boxes || [];

    (this.dsl.scenes || []).forEach(scene => {
      (scene.activeElements?.callouts || []).forEach(callout => {
        if (!this.calloutsMap.has(callout.id)) {
          const cardEl = document.createElement('div');
          cardEl.setAttribute('id', callout.id);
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

          this.calloutLayerEl.appendChild(cardEl);
          this.calloutsMap.set(callout.id, { data: callout, dom: cardEl });
          this._positionCalloutElement(cardEl, callout, boxes);
        }
      });
    });

    // 6. Sliding window on-demand predecode for initial scenes [0..2]
    const curIdx = this.stateMachine ? this.stateMachine.currentIndex : (this.initialSceneIndex || 0);
    this._predecodeWindowImages(curIdx);
  }

  /**
   * Resolves callout position using live DOM dimensions normalized from current stage pixel size back into DSL coordinate units.
   */
  _positionCalloutElement(cardEl, callout, boxes = this.dsl?.elements?.boxes || []) {
    if (!cardEl || !callout) return;
    const baseW = this.viewportWidth || this.dsl?.meta?.viewport?.width || 1920;
    const baseH = this.viewportHeight || this.dsl?.meta?.viewport?.height || 1080;

    // In browser stage playback, .ff-callout renders in viewportEl CSS pixel space (fitW x fitH),
    // whereas targetBox coordinates live in DSL space (baseW x baseH). Convert offsetWidth/Height into DSL units.
    const measuredStageW =
      !this.disableCamera && this.viewportEl
        ? (this.viewportEl.clientWidth > 0
            ? this.viewportEl.clientWidth
            : parseFloat(this.viewportEl.style?.width) || baseW)
        : baseW;
    const measuredStageH =
      !this.disableCamera && this.viewportEl
        ? (this.viewportEl.clientHeight > 0
            ? this.viewportEl.clientHeight
            : parseFloat(this.viewportEl.style?.height) || baseH)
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
    if (!this.calloutsMap || this.calloutsMap.size === 0) return;
    const boxes = this.dsl?.elements?.boxes || [];
    this.calloutsMap.forEach(({ data, dom }) => {
      if (data?.docking?.mode === 'relative') {
        this._positionCalloutElement(dom, data, boxes);
      }
    });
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

  applyScene(index, scene, animate = true) {
    // 0. Cancel any pending RAF activations from previous scene transitions
    this._cancelPendingActivations();
    const currentToken = this._sceneTransitionToken;

    // Trigger sliding-window predecoding for [index .. index + 2]
    this._predecodeWindowImages(index);

    // 1. Camera Transition
    this.camera.apply(scene.camera, animate);

    // 2. Reset Animated Elements (retain shared images & hold exiting images beneath cross-fade)
    const nextImageIds = new Set(scene?.activeElements?.images || []);
    this.animator.resetAll({
      keepImageIds: nextImageIds,
      deferExitingImages: animate,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    });

    // 3. Staggered Activation
    // If animate is false (e.g. headless deterministic frame stepping or seek), activate immediately without RAF delay
    if (!animate) {
      this.animator.activate(scene.activeElements, {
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

          // If animate is true, or if camera has a defined duration > 0, wait for camera stabilization
          const rawDuration = scene.camera?.duration !== undefined ? scene.camera.duration : 1.2;
          const cameraDuration = rawDuration > 0 ? rawDuration : 0;
          this.animator.activate(scene.activeElements, {
            cameraDuration,
            animate: true,
            viewportWidth: this.viewportWidth,
            viewportHeight: this.viewportHeight,
          });
        });
      });
    } else {
      const rawDuration = scene.camera?.duration !== undefined ? scene.camera.duration : 1.2;
      const cameraDuration = rawDuration > 0 ? rawDuration : 0;
      this.animator.activate(scene.activeElements, {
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

    // 1. Synchronize frame-accurate camera interpolation
    if (this.camera && !this.disableCamera && this.dsl.scenes && this.dsl.scenes.length > 0) {
      const curScene = this.dsl.scenes[res.index];
      const targetCam = curScene?.camera || { zoom: 1, x: 0, y: 0, duration: 1.2 };
      const prevScene = res.index > 0 ? this.dsl.scenes[res.index - 1] : null;
      const prevCam = prevScene ? (prevScene.camera || { zoom: 1, x: 0, y: 0 }) : targetCam;
      const camDurMs = (targetCam.duration !== undefined ? targetCam.duration : 1.2) * 1000;

      if (prevScene && camDurMs > 0 && res.localOffset < camDurMs) {
        const progress = Math.min(1, Math.max(0, res.localOffset / camDurMs));
        this.camera.applyInterpolated(prevCam, targetCam, progress);
      } else {
        this.camera.apply(targetCam, false);
      }
    }

    // 2. Offline deterministic Cross-Fade image interpolation (DESIGN-76 §4.6 / XFADE-05)
    this._interpolateCrossFadeImages(res);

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

    if (this.camera && !this.disableCamera) {
      this.camera.apply(this.camera.getCurrentCamera(), false);
    }
    this._repositionAllCallouts();
  }

  clearElements() {
    if (this.animator) {
      this.animator.clearAllTimers();
    }
    if (this._decodedImageIds) {
      this._decodedImageIds.clear();
    }
    if (this.svgEl) {
      const children = Array.from(this.svgEl.children);
      children.forEach(child => {
        if (child.tagName.toLowerCase() !== 'defs') {
          child.remove();
        }
      });
    }
    if (this.overlayImagesLayerEl) {
      this.overlayImagesLayerEl.innerHTML = '';
    }
    if (this.calloutLayerEl) {
      this.calloutLayerEl.innerHTML = '';
    }
    this.elementsMap.clear();
    this.calloutsMap.clear();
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
    if (this._decodedImageIds) {
      this._decodedImageIds.clear();
    }
    this.dsl = newDSL;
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
    if (this.audioEl) {
      this._pendingSeekSec = undefined;
      this.audioEl.pause();
      this.audioEl = null;
    }
    this.listeners.clear();
    this.container.innerHTML = '';
  }
}
