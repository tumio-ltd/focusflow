/**
 * Deterministic Headless Render Stepper & Resolution Parity Utilities
 * Shared single source of truth for offline headless frame capture across
 * CLI render pipelines and worker services.
 */

/**
 * Compute Scheme D callout and playback island scale factors for a given viewport width.
 * @param {number} viewportWidth
 * @returns {{ calloutScale: number, controlsScale: number }}
 */
export function computeRenderScaleFactors(viewportWidth = 1920) {
  const safeWidth = typeof viewportWidth === 'number' && viewportWidth > 0 ? viewportWidth : 1920;
  return {
    calloutScale: Number(((safeWidth / 1920) * 1.35).toFixed(3)),
    controlsScale: Number((safeWidth / 1920).toFixed(3)),
  };
}

/**
 * Build resolution-compensated CSS and disable asynchronous CSS transitions/animations
 * so offline frame stepping is 100% deterministic.
 * @param {number} [calloutScale=1.35]
 * @param {number} [controlsScale=1]
 * @returns {string}
 */
export function buildHeadlessRenderParityCss(calloutScale = 1.35, controlsScale = 1) {
  const safeCallout = typeof calloutScale === 'number' && !isNaN(calloutScale) && calloutScale > 0
    ? calloutScale
    : 1.35;
  const safeControls = typeof controlsScale === 'number' && !isNaN(controlsScale) && controlsScale > 0
    ? controlsScale
    : 1;

  return `
      :root {
        --ff-callout-res-scale: ${safeCallout.toFixed(3)};
        --ff-island-res-scale: ${safeControls.toFixed(3)};
      }
      .ff-callout {
        transform: translateY(12px) scale(calc(var(--ff-callout-res-scale, 1) * 0.96 / var(--ff-camera-zoom, 1))) !important;
      }
      .ff-callout.active {
        transform: translateY(0) scale(calc(var(--ff-callout-res-scale, 1) / var(--ff-camera-zoom, 1))) !important;
      }
      .ff-island-full {
        transform-origin: bottom center !important;
        transform: translateX(-50%) scale(var(--ff-island-res-scale, 1)) !important;
        bottom: calc(24px * var(--ff-island-res-scale, 1)) !important;
      }
      .ff-watermark-badge {
        transform-origin: bottom right !important;
        transform: scale(var(--ff-island-res-scale, 1)) !important;
        bottom: calc(24px * var(--ff-island-res-scale, 1)) !important;
        right: calc(24px * var(--ff-island-res-scale, 1)) !important;
        opacity: 0.9 !important;
      }
      /* Disable CSS transitions & asynchronous keyframes so seekTo + virtual clock drive deterministic frames */
      *,
      *::before,
      *::after,
      .focusflow-progress-fill,
      .focusflow-stage,
      .focusflow-viewport,
      .focusflow-wrap,
      .focusflow-pip-wrap,
      .focusflow-backdrop-layer,
      .focusflow-pip-viewport,
      .focusflow-vignette-overlay,
      .focusflow-specular-sheen,
      .ff-box,
      .ff-path,
      .ff-dot,
      .ff-callout,
      .ff-overlay-img {
        transition: none !important;
        transition-delay: 0s !important;
        transition-duration: 0s !important;
      }
      .ff-island-dot,
      .ff-dot.active,
      .ff-stream,
      .ff-path.ff-path-pulse,
      .ff-mf-bridge-line,
      .ff-path.ff-bridge-pulse,
      .ff-sim-effect-alert-flash,
      .ff-sim-effect-pulse,
      .ff-path.ff-sim-flow-boost,
      .ff-path.ff-sim-flow-stalled {
        animation: none !important;
      }
  `;
}

function createCubicBezierSolver(x1, y1, x2, y2) {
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
    let t0 = 0.0;
    let t1 = 1.0;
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

function sineWave01(timeMs, periodMs) {
  return (Math.sin((timeMs / periodMs) * 2 * Math.PI - Math.PI / 2) + 1) / 2;
}

function parseStreamStyle(style = {}) {
  const flowSpeed = typeof style.flowSpeed === 'number' && style.flowSpeed > 0 ? style.flowSpeed : 1.0;
  const delayMs = typeof style.delay === 'number' ? style.delay * 1000 : 0;
  const targetOpacity = typeof style.opacity === 'number' ? style.opacity : 0.95;
  let dashArray = '14, 10';
  let period = 24;
  if (Array.isArray(style.dashArray) && style.dashArray.length >= 2) {
    dashArray = `${style.dashArray[0]}, ${style.dashArray[1]}`;
    period = Number(style.dashArray[0]) + Number(style.dashArray[1]);
  } else if (typeof style.dashArray === 'string') {
    dashArray = style.dashArray;
    const parts = style.dashArray.split(/[\s,]+/).map(Number);
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      period = parts[0] + parts[1];
    }
  }
  return { flowSpeed, delayMs, targetOpacity, dashArray, period };
}

function stepSimulationPathFlow(dom, simFlow, targetTimeMs, pathData) {
  dom.style.transition = 'none';
  if (simFlow === 'cut') {
    dom.style.strokeDasharray = '';
    dom.style.strokeDashoffset = '0';
    dom.style.opacity = '';
    return;
  }
  if (simFlow === 'boost') {
    const offset = -((targetTimeMs * (48 / 650)) % 26);
    dom.style.strokeDasharray = '18, 8';
    dom.style.strokeDashoffset = `${offset.toFixed(2)}`;
    dom.style.opacity = '1';
    return;
  }
  if (simFlow === 'stalled') {
    const offset = -((targetTimeMs * (48 / 4200)) % 18);
    dom.style.strokeDasharray = '6, 12';
    dom.style.strokeDashoffset = `${offset.toFixed(2)}`;
    dom.style.opacity = '0.62';
    return;
  }
  const flowSpeed = typeof pathData?.style?.flowSpeed === 'number' && pathData.style.flowSpeed > 0
    ? pathData.style.flowSpeed
    : 1.0;
  const offset = -((targetTimeMs * (24 / 750) * flowSpeed) % 24);
  dom.style.strokeDasharray = '14, 10';
  dom.style.strokeDashoffset = `${offset.toFixed(2)}`;
  dom.style.opacity = '0.95';
}

/**
 * Create a deterministic Phase 3 + Phase 4 offline frame stepper bound to a FocusFlowPlayer instance.
 * @param {any} player
 */
export function createHeadlessRenderStepper(player) {
  const ease = createCubicBezierSolver(0.4, 0.0, 0.2, 1.0);
  const scenes = player?.dsl?.scenes || [];
  const nominalWidth = player?.dsl?.meta?.viewport?.width || 1920;
  const nominalHeight = player?.viewportHeight || player?.dsl?.meta?.viewport?.height || 1080;

  function buildStackSceneMotionData(elementsMap, isSecondary) {
    const seenPathIds = new Set();
    const seenBoxIds = new Set();

    return scenes.map((s, idx) => {
      const mf = s.multiFocus;
      const mfOn = Boolean(mf && mf.enabled);
      if (isSecondary && !mfOn) {
        return {
          newDrawPaths: [],
          persistedDrawPaths: [],
          activeStreamPaths: [],
          pulsePathMetas: [],
          newBoxes: [],
          persistedBoxes: [],
          newImages: [],
          persistedImages: [],
        };
      }

      const isOverviewRecap = scenes.length > 1 && (idx === scenes.length - 1 || s.id === 'scene-5');
      const prevScene = idx > 0 ? scenes[idx - 1] : null;
      const prevMf = prevScene?.multiFocus;
      const prevMfOn = Boolean(prevMf && prevMf.enabled);

      const dedupe = (base = [], extra = []) => Array.from(new Set([...base, ...extra].filter(Boolean)));
      const activePathIds = dedupe(
        s.activeElements?.paths,
        mfOn && Array.isArray(mf.bridgePathIds) ? mf.bridgePathIds : [],
      );
      const prevPathIds = new Set(
        dedupe(
          prevScene?.activeElements?.paths,
          prevMfOn && Array.isArray(prevMf.bridgePathIds) ? prevMf.bridgePathIds : [],
        ),
      );

      const activeBoxIds = dedupe(
        s.activeElements?.boxes,
        mfOn ? [isSecondary ? mf.secondaryFocus?.boxId : mf.primaryFocus?.boxId] : [],
      );
      const prevBoxIds = new Set(
        dedupe(
          prevScene?.activeElements?.boxes,
          prevMfOn ? [isSecondary ? prevMf.secondaryFocus?.boxId : prevMf.primaryFocus?.boxId] : [],
        ),
      );

      const newDrawPaths = [];
      const persistedDrawPaths = [];
      const activeStreamPaths = [];
      const pulsePathMetas = [];

      activePathIds.forEach((id) => {
        let meta = elementsMap.get(id);
        if (!meta && typeof document !== 'undefined') {
          const dom = document.getElementById(isSecondary ? `${id}__pip` : id);
          if (dom) {
            const length = typeof dom.getTotalLength === 'function' ? Math.ceil(dom.getTotalLength()) + 20 : 1000;
            meta = { id, dom, length, data: { style: { mode: 'draw' } } };
          }
        }
        if (!meta || !meta.dom) return;
        const mode = meta.data?.style?.mode || 'draw';

        if (mode === 'stream') {
          activeStreamPaths.push({ id, dom: meta.dom, data: meta.data, ...parseStreamStyle(meta.data?.style) });
          return;
        }
        if (mode === 'pulse') {
          pulsePathMetas.push(meta);
          return;
        }
        if (mode !== 'draw') return;

        if (prevPathIds.has(id) || (isOverviewRecap && seenPathIds.has(id))) {
          persistedDrawPaths.push(meta);
        } else {
          newDrawPaths.push(meta);
        }
        seenPathIds.add(id);
      });

      const newBoxes = [];
      const persistedBoxes = [];
      activeBoxIds.forEach((id) => {
        let meta = elementsMap.get(id);
        if (!meta && typeof document !== 'undefined') {
          const dom = document.getElementById(isSecondary ? `${id}__pip` : id);
          if (dom) meta = { id, dom, perimeter: 1000, data: {} };
        }
        if (!meta || !meta.dom) return;

        if (prevBoxIds.has(id) || (isOverviewRecap && seenBoxIds.has(id))) {
          persistedBoxes.push(meta);
        } else {
          newBoxes.push(meta);
        }
        seenBoxIds.add(id);
      });

      const prevImageIds = new Set(prevScene?.activeElements?.images || []);
      const activeImageIds = s.activeElements?.images || [];
      const newImages = [];
      const persistedImages = [];

      activeImageIds.forEach((id) => {
        const meta = elementsMap.get(id);
        if (!meta || !meta.dom) return;
        const isCrossFade =
          meta.data?.style?.animation === 'cross-fade' ||
          Boolean(player?.animator?._isCrossFadeMode?.(meta, nominalWidth, nominalHeight));
        if (!isSecondary && isCrossFade) return;

        if (isOverviewRecap || prevImageIds.has(id)) {
          persistedImages.push(meta);
        } else {
          newImages.push(meta);
        }
      });

      return {
        newDrawPaths,
        persistedDrawPaths,
        activeStreamPaths,
        pulsePathMetas,
        newBoxes,
        persistedBoxes,
        newImages,
        persistedImages,
      };
    });
  }

  function stepStackElements(smd, zoomFactor, localElapsed, targetTimeMs) {
    if (!smd) return;

    for (let i = 0; i < smd.persistedDrawPaths.length; i++) {
      const p = smd.persistedDrawPaths[i];
      if (p.dom.hasAttribute('data-sim-flow') || p.dom.classList.contains('ff-bridge-pulse')) continue;
      const len = p.length || 1000;
      p.dom.style.transition = 'none';
      p.dom.style.strokeDasharray = `${len}`;
      p.dom.style.strokeDashoffset = '0';
      p.dom.style.opacity = '0.95';
    }

    const pathStartDelay = 350;
    const pathStagger = 150;
    const pathDuration = 1200;
    for (let i = 0; i < smd.newDrawPaths.length; i++) {
      const p = smd.newDrawPaths[i];
      if (p.dom.hasAttribute('data-sim-flow') || p.dom.classList.contains('ff-bridge-pulse')) continue;
      const len = p.length || 1000;
      const explicitDelayMs = typeof p.data?.style?.delay === 'number' ? p.data.style.delay * 1000 : null;
      const delay = explicitDelayMs !== null ? explicitDelayMs : (pathStartDelay + i * pathStagger);
      const u = Math.max(0, Math.min(1, (localElapsed - delay) / pathDuration));
      const eased = ease(u);
      p.dom.style.transition = 'none';
      p.dom.style.strokeDasharray = `${len}`;
      if (localElapsed < delay) {
        p.dom.style.strokeDashoffset = `${len}`;
        p.dom.style.opacity = '0';
      } else {
        p.dom.style.strokeDashoffset = `${(len * (1 - eased)).toFixed(2)}`;
        p.dom.style.opacity = '0.95';
      }
    }

    for (let i = 0; i < smd.activeStreamPaths.length; i++) {
      const sp = smd.activeStreamPaths[i];
      if (sp.dom.hasAttribute('data-sim-flow') || sp.dom.classList.contains('ff-bridge-pulse')) continue;
      const v = (sp.period / 750) * sp.flowSpeed;
      const offset = -((targetTimeMs * v) % sp.period);
      sp.dom.style.transition = 'none';
      sp.dom.style.strokeDasharray = sp.dashArray;
      sp.dom.style.strokeDashoffset = `${offset.toFixed(2)}`;
      sp.dom.style.opacity = localElapsed < sp.delayMs ? '0' : `${sp.targetOpacity}`;
    }

    const pulseU = sineWave01(targetTimeMs, 1800);
    const pathPulseOpacity = (0.40 + pulseU * 0.60).toFixed(3);
    for (let i = 0; i < smd.pulsePathMetas.length; i++) {
      const pm = smd.pulsePathMetas[i];
      if (pm.dom.hasAttribute('data-sim-flow') || pm.dom.classList.contains('ff-bridge-pulse')) continue;
      pm.dom.style.transition = 'none';
      pm.dom.style.strokeDasharray = 'none';
      pm.dom.style.strokeDashoffset = '0';
      pm.dom.style.opacity = pathPulseOpacity;
    }

    for (let i = 0; i < smd.persistedBoxes.length; i++) {
      const b = smd.persistedBoxes[i];
      b.dom.style.transition = 'none';
      b.dom.style.strokeDasharray = 'none';
      b.dom.style.strokeDashoffset = '0';
      if (!b.dom.classList.contains('ff-sim-effect-dim') && !b.dom.classList.contains('ff-sim-effect-alert-flash') && !b.dom.classList.contains('ff-sim-effect-pulse')) {
        b.dom.style.opacity = b.dom.hasAttribute('data-sim-tone') ? '0.98' : '0.95';
      }
    }

    const boxStartDelay = 200;
    const boxStagger = 120;
    const boxDuration = 1100;
    const resScale = ((typeof window !== 'undefined' && window.innerWidth) || 1920) / nominalWidth;
    for (let i = 0; i < smd.newBoxes.length; i++) {
      const b = smd.newBoxes[i];
      if (b.dom.hasAttribute('data-sim-tone') || b.dom.classList.contains('ff-sim-effect-dim')) {
        b.dom.style.transition = 'none';
        b.dom.style.strokeDasharray = 'none';
        b.dom.style.strokeDashoffset = '0';
        continue;
      }
      const perim = b.perimeter || 1000;
      const explicitDelayMs = typeof b.data?.style?.delay === 'number' ? b.data.style.delay * 1000 : null;
      const delay = explicitDelayMs !== null ? explicitDelayMs : (boxStartDelay + i * boxStagger);
      const effectivePerim = Math.ceil(perim * resScale * zoomFactor);

      b.dom.style.transition = 'none';
      if (localElapsed < delay) {
        b.dom.style.strokeDasharray = `${effectivePerim}`;
        b.dom.style.strokeDashoffset = `${effectivePerim}`;
        b.dom.style.opacity = '0';
      } else if (localElapsed >= delay + boxDuration) {
        b.dom.style.strokeDasharray = 'none';
        b.dom.style.strokeDashoffset = '0';
        b.dom.style.opacity = '0.95';
      } else {
        const u = Math.max(0, Math.min(1, (localElapsed - delay) / boxDuration));
        const eased = ease(u);
        b.dom.style.strokeDasharray = `${effectivePerim}`;
        b.dom.style.strokeDashoffset = `${(effectivePerim * (1 - eased)).toFixed(2)}`;
        b.dom.style.opacity = '0.95';
      }
    }

    for (let i = 0; i < smd.persistedImages.length; i++) {
      const m = smd.persistedImages[i];
      const el = m.dom;
      el.style.transition = 'none';
      el.style.opacity = `${m.data?.style?.opacity ?? 1}`;
      el.style.transform = 'none';
      el.style.clipPath = 'none';
      el.classList.add('active');
    }

    for (let i = 0; i < smd.newImages.length; i++) {
      const m = smd.newImages[i];
      const el = m.dom;
      const anim = m.data?.style?.animation || 'zoom-fade';
      const origin = m.data?.style?.origin || '50% 50%';
      const targetOpacity = m.data?.style?.opacity ?? 1;
      const delay = typeof m.data?.style?.delay === 'number' ? m.data.style.delay * 1000 : (250 + i * 150);
      const duration = typeof m.data?.style?.duration === 'number' ? m.data.style.duration * 1000 : 500;
      const isClipReveal = anim === 'radial-reveal' || anim === 'wipe-right' || anim === 'wipe-down';

      el.style.transition = 'none';
      if (localElapsed < delay) {
        el.style.opacity = '0';
        el.classList.remove('active');
        el.style.clipPath = '';
        el.style.transform = '';
      } else {
        const u = Math.max(0, Math.min(1, duration > 0 ? (localElapsed - delay) / duration : 1));
        const eased = ease(u);
        const opDur = isClipReveal ? Math.min(duration, 450) : duration;
        const opU = opDur > 0 ? Math.min(1, (localElapsed - delay) / opDur) : 1;
        el.classList.add('active');
        el.style.opacity = `${(targetOpacity * ease(opU)).toFixed(3)}`;

        if (anim === 'radial-reveal') {
          el.style.transform = 'none';
          el.style.clipPath = u >= 1 ? 'none' : `circle(${(eased * 150).toFixed(2)}% at ${origin})`;
        } else if (anim === 'wipe-right') {
          el.style.transform = 'none';
          el.style.clipPath = u >= 1 ? 'none' : `inset(0 ${((1 - eased) * 100).toFixed(2)}% 0 0)`;
        } else if (anim === 'wipe-down') {
          el.style.transform = 'none';
          el.style.clipPath = u >= 1 ? 'none' : `inset(0 0 ${((1 - eased) * 100).toFixed(2)}% 0)`;
        } else if (anim === 'shrink-fade') {
          el.style.clipPath = 'none';
          el.style.transform = u >= 1 ? 'none' : `scale(${(1.12 - 0.12 * eased).toFixed(4)})`;
        } else if (anim === 'grow-fade') {
          el.style.clipPath = 'none';
          el.style.transform = u >= 1 ? 'none' : `scale(${(0.86 + 0.14 * eased).toFixed(4)})`;
        } else if (anim === 'zoom-fade') {
          el.style.clipPath = 'none';
          el.style.transform = u >= 1 ? 'none' : `scale(${(0.94 + 0.06 * eased).toFixed(4)})`;
        } else if (anim === 'slide-up') {
          el.style.clipPath = 'none';
          el.style.transform = u >= 1 ? 'none' : `translateY(${((1 - eased) * 30).toFixed(2)}px) scale(${(0.96 + 0.04 * eased).toFixed(4)})`;
        } else {
          el.style.clipPath = 'none';
          el.style.transform = 'none';
        }
      }
    }
  }

  function stepPhase4DynamicCssEffects(targetTimeMs, st) {
    if (typeof document === 'undefined') return;

    const dotPulseU = sineWave01(targetTimeMs, 1800);
    const dotScale = (0.85 + dotPulseU * 0.40).toFixed(3);
    const dotOpacity = (0.65 + dotPulseU * 0.35).toFixed(3);
    const dots = document.querySelectorAll('.ff-island-dot, .ff-dot.active');
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      if (d.classList.contains('ff-sim-effect-alert-flash') || d.classList.contains('ff-sim-effect-pulse') || d.classList.contains('ff-sim-effect-dim')) {
        continue;
      }
      d.style.transform = `scale(${dotScale})`;
      d.style.opacity = dotOpacity;
    }

    const elementsMap = player?.animator?.elementsMap || player?.elementsMap;
    const secondaryMap = player?.secondaryElementsMap;
    const simPaths = document.querySelectorAll('.ff-path[data-sim-flow], .ff-path.ff-bridge-pulse.active');
    const bridgePulseOpacity = (0.45 + sineWave01(targetTimeMs, 1600) * 0.55).toFixed(3);
    for (let i = 0; i < simPaths.length; i++) {
      const el = simPaths[i];
      const rawId = el.id || '';
      const cleanId = rawId.endsWith('__pip') ? rawId.slice(0, -5) : rawId;
      const meta = elementsMap?.get(cleanId) || secondaryMap?.get(cleanId);
      const simFlow = el.getAttribute('data-sim-flow');
      if (simFlow) {
        stepSimulationPathFlow(el, simFlow, targetTimeMs, meta?.data);
      } else if (el.classList.contains('ff-bridge-pulse')) {
        const offset = -((targetTimeMs * (48 / 1200)) % 24);
        el.style.transition = 'none';
        el.style.strokeDasharray = '14, 10';
        el.style.strokeDashoffset = `${offset.toFixed(2)}`;
        el.style.opacity = bridgePulseOpacity;
      }
    }

    const mfLines = document.querySelectorAll('#_ff_mf_bridge .ff-mf-bridge-line');
    if (mfLines.length > 0) {
      const mfOffset = (-((targetTimeMs * (14.4 / 1400)) % 3.6)).toFixed(3);
      for (let i = 0; i < mfLines.length; i++) {
        mfLines[i].style.strokeDashoffset = mfOffset;
      }
    }

    const activeAlertSet = new Set();
    const alertU = sineWave01(targetTimeMs, 850);
    const alertNodes = document.querySelectorAll('.ff-sim-effect-alert-flash');
    for (let i = 0; i < alertNodes.length; i++) {
      const el = alertNodes[i];
      activeAlertSet.add(el);
      el.style.opacity = (0.42 + alertU * 0.56).toFixed(3);
      el.style.filter = `drop-shadow(0 0 ${(4 + alertU * 8).toFixed(2)}px rgba(244, 63, 94, ${(0.35 + alertU * 0.60).toFixed(3)}))`;
    }
    if (st?.alertStyledEls) {
      st.alertStyledEls.forEach((prevEl) => {
        if (!activeAlertSet.has(prevEl)) {
          prevEl.style.filter = '';
        }
      });
    }
    if (st) {
      st.alertStyledEls = activeAlertSet;
    }

    const simPulseU = sineWave01(targetTimeMs, 1500);
    const simPulseNodes = document.querySelectorAll('.ff-sim-effect-pulse');
    for (let i = 0; i < simPulseNodes.length; i++) {
      if (!simPulseNodes[i].hasAttribute('data-sim-flow')) {
        simPulseNodes[i].style.opacity = (0.40 + simPulseU * 0.60).toFixed(3);
      }
    }

    if (typeof document.getAnimations === 'function') {
      const anims = document.getAnimations();
      for (let i = 0; i < anims.length; i++) {
        try {
          const timing = anims[i].effect?.getComputedTiming?.();
          if (timing && timing.iterations === Infinity) {
            anims[i].pause();
            anims[i].currentTime = targetTimeMs;
          }
        } catch {}
      }
    }
  }

  const primarySceneMotionData = buildStackSceneMotionData(
    player?.animator?.elementsMap || player?.elementsMap || new Map(),
    false,
  );
  const secondarySceneMotionData = player?.secondaryElementsMap
    ? buildStackSceneMotionData(player.secondaryElementsMap, true)
    : [];

  const state = {
    primarySceneMotionData,
    secondarySceneMotionData,
    lastSceneIdx: -1,
    alertStyledEls: new Set(),
    ease,
  };

  function stepFrame(targetTimeMs, deltaMs = 0) {
    if (!player) return;

    if (typeof window !== 'undefined' && typeof window.__setVirtualTime === 'function') {
      window.__setVirtualTime(targetTimeMs);
    }

    const seekRes = typeof player.seekTo === 'function'
      ? player.seekTo(targetTimeMs)
      : { index: 0, localOffset: targetTimeMs, ended: false };

    const curSceneIdx = seekRes?.index ?? 0;
    const localElapsed = seekRes?.localOffset ?? targetTimeMs;
    const curScene = scenes[curSceneIdx];

    if (curSceneIdx !== state.lastSceneIdx) {
      if (typeof player.applyBackdrop === 'function') {
        player.applyBackdrop();
      }
      state.lastSceneIdx = curSceneIdx;
    }

    if (seekRes?.ended && typeof player._updateMicroProgress === 'function') {
      const curDur = player.stateMachine?.getSceneDuration?.(curSceneIdx) || curScene?.duration || 3800;
      player._updateMicroProgress(localElapsed, curDur);
    }

    const primaryZoom = player.camera?.getCurrentCamera?.()?.zoom || curScene?.camera?.zoom || 1;
    stepStackElements(state.primarySceneMotionData[curSceneIdx], primaryZoom, localElapsed, targetTimeMs);

    const mfState = player._activeMultiFocusState;
    if (mfState?.enabled && state.secondarySceneMotionData[curSceneIdx]) {
      const secZoom = player.secondaryCamera?.getCurrentCamera?.()?.zoom || 1;
      const pipRatio = mfState.layout === 'split-vertical' ? 0.5 : 0.34;
      stepStackElements(state.secondarySceneMotionData[curSceneIdx], secZoom * pipRatio, localElapsed, targetTimeMs);
    }

    stepPhase4DynamicCssEffects(targetTimeMs, state);

    if (typeof window !== 'undefined' && typeof window.__stepVirtualTime === 'function' && deltaMs > 0) {
      window.__stepVirtualTime(0);
    }
  }

  return { state, stepFrame };
}

/**
 * Install the deterministic headless frame stepper onto `window.__ffRenderStepper`
 * and `window.__stepFocusFlowFrame` for Playwright stepping loops.
 * @param {any} player
 */
export function installHeadlessRenderStepper(player) {
  const stepper = createHeadlessRenderStepper(player);
  if (typeof window !== 'undefined') {
    window.__ffRenderStepper = stepper.state;
    window.__stepFocusFlowFrame = stepper.stepFrame;
  }
  return stepper;
}
