/**
 * FocusFlow Shared Callout Geometry, Transform-Origin & Relative Docking Engine
 * Guarantees 1:1 WYSIWYG parity between Studio Design Mode and Player/Render Playback Mode (ISS-01 + ISS-02)
 */

/**
 * Parses a CSS length coordinate ("34.5%", "440px", or number) into canvas pixels
 * @param {string|number|undefined} coord
 * @param {number} base
 * @returns {number}
 */
export function parseCalloutCoord(coord, base = 1920) {
  if (coord === undefined || coord === null) return 0;
  if (typeof coord === 'number' && Number.isFinite(coord)) return coord;
  const str = String(coord).trim();
  if (!str) return 0;
  if (str.endsWith('%')) {
    const pct = parseFloat(str);
    return Number.isFinite(pct) ? (pct / 100) * (base || 1920) : 0;
  }
  const num = parseFloat(str);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Computes responsive margin gap between a target box and its docked callout across 1080P/4K/5K viewports
 * @param {number} viewportWidth
 * @param {number} viewportHeight
 * @returns {number}
 */
export function resolveAdaptiveDockGap(viewportWidth = 1920, viewportHeight = 1080) {
  const maxDim = Math.max(Number(viewportWidth) || 1920, Number(viewportHeight) || 1080);
  return Math.round(Math.max(16, Math.min(48, maxDim * 0.012)));
}

/**
 * Estimates fallback card dimensions when live DOM offsetWidth/offsetHeight are unavailable
 * @param {Object} callout
 * @returns {{ width: number, height: number }}
 */
export function estimateCalloutDimensions(callout) {
  const maxWidth = Number(callout?.style?.maxWidth) || 320;
  const fontSize = Number(callout?.style?.fontSize) || 12;
  const titleFontSize = Number(callout?.style?.titleFontSize) || 11;
  const descLen = String(callout?.desc || '').length;
  const titleLen = String(callout?.title || '').length;

  const usableWidth = Math.max(120, maxWidth - 36);
  const charsPerLine = Math.max(12, Math.floor(usableWidth / (fontSize * 0.78)));
  const lines = Math.max(1, Math.min(8, Math.ceil(descLen / charsPerLine) || 1));

  const estDescWidth = descLen > 0 ? Math.min(maxWidth, descLen * fontSize * 0.72 + 44) : 220;
  const estTitleWidth = titleLen > 0 ? Math.min(maxWidth, titleLen * titleFontSize * 0.82 + 64) : 200;
  const width = Math.round(Math.min(maxWidth, Math.max(220, estDescWidth, estTitleWidth)));
  const height = Math.round(24 + titleFontSize * 1.45 + lines * fontSize * 1.45 + 14);

  return { width, height };
}

/**
 * Resolves unified CSS transform-origin across Studio Design Overlay and Player MotionAnimator.
 * Uses edge-anchored origins for docked callouts so anti-scale adjustments never drift across target edges.
 * @param {Object} callout
 * @param {number} baseWidth
 * @returns {string}
 */
export function resolveCalloutTransformOrigin(callout, baseWidth = 1920) {
  const explicitOrigin = callout?.style?.transformOrigin;
  if (typeof explicitOrigin === 'string' && explicitOrigin.trim()) {
    return explicitOrigin.trim();
  }

  if (callout?.docking?.mode === 'relative' && callout?.docking?.anchor) {
    switch (callout.docking.anchor) {
      case 'top':
        return 'left bottom';
      case 'bottom':
        return 'left top';
      case 'left':
        return 'right top';
      case 'right':
        return 'left top';
      default:
        break;
    }
  }

  const leftPx = parseCalloutCoord(callout?.position?.left, baseWidth);
  const effectiveBaseW = baseWidth > 0 ? baseWidth : 1920;
  const leftPercent = (leftPx / effectiveBaseW) * 100;
  return leftPercent > 70 ? 'top right' : 'top left';
}

/**
 * Resolves callout canvas pixel coordinates from either relative target-box docking or absolute fallback position.
 * @param {Object} callout
 * @param {Array} boxes
 * @param {{ width: number, height: number }|null} cardDims
 * @param {number} baseWidth
 * @param {number} baseHeight
 * @returns {{ x: number, y: number, isRelative: boolean, anchor: string|null, cardDims: { width: number, height: number } }}
 */
export function resolveCalloutPosition(
  callout,
  boxes = [],
  cardDims = null,
  baseWidth = 1920,
  baseHeight = 1080,
) {
  const dims =
    cardDims && cardDims.width > 0 && cardDims.height > 0
      ? cardDims
      : estimateCalloutDimensions(callout);

  const effectiveBaseW = baseWidth > 0 ? baseWidth : 1920;
  const effectiveBaseH = baseHeight > 0 ? baseHeight : 1080;

  if (callout?.docking?.mode === 'relative' && callout?.targetBoxId && Array.isArray(boxes)) {
    const targetBox = boxes.find((b) => b.id === callout.targetBoxId);
    if (targetBox) {
      const gap = resolveAdaptiveDockGap(effectiveBaseW, effectiveBaseH);
      const anchor = callout.docking.anchor || 'top';
      const offsetX = Number(callout.docking.offset?.x);
      const offsetY = Number(callout.docking.offset?.y);

      let rawX = targetBox.x;
      let rawY = targetBox.y;

      switch (anchor) {
        case 'top':
          rawX = targetBox.x + (Number.isFinite(offsetX) ? offsetX : 0);
          rawY = targetBox.y + (Number.isFinite(offsetY) ? offsetY : -gap) - dims.height;
          break;
        case 'bottom':
          rawX = targetBox.x + (Number.isFinite(offsetX) ? offsetX : 0);
          rawY = targetBox.y + targetBox.height + (Number.isFinite(offsetY) ? offsetY : gap);
          break;
        case 'left':
          rawX = targetBox.x + (Number.isFinite(offsetX) ? offsetX : -gap) - dims.width;
          rawY = targetBox.y + (Number.isFinite(offsetY) ? offsetY : 0);
          break;
        case 'right':
          rawX = targetBox.x + targetBox.width + (Number.isFinite(offsetX) ? offsetX : gap);
          rawY = targetBox.y + (Number.isFinite(offsetY) ? offsetY : 0);
          break;
        default:
          break;
      }

      const maxLeft = Math.max(12, effectiveBaseW - 60);
      const maxTop = Math.max(12, effectiveBaseH - 40);
      const clampedX = Math.max(12, Math.min(maxLeft, rawX));
      const clampedY = Math.max(12, Math.min(maxTop, rawY));

      return {
        x: Math.round(clampedX),
        y: Math.round(clampedY),
        isRelative: true,
        anchor,
        cardDims: dims,
      };
    }
  }

  return {
    x: parseCalloutCoord(callout?.position?.left, effectiveBaseW),
    y: parseCalloutCoord(callout?.position?.top, effectiveBaseH),
    isRelative: false,
    anchor: null,
    cardDims: dims,
  };
}

/**
 * Computes a complete Callout update payload when snapping/docking to a target box anchor.
 * @param {Object} callout
 * @param {Object} targetBox
 * @param {'top'|'bottom'|'left'|'right'} anchor
 * @param {{ width: number, height: number }|null} cardDims
 * @param {number} baseWidth
 * @param {number} baseHeight
 */
export function computeSmartDockingUpdate(
  callout,
  targetBox,
  anchor = 'top',
  cardDims = null,
  baseWidth = 1920,
  baseHeight = 1080,
) {
  const effectiveBaseW = baseWidth > 0 ? baseWidth : 1920;
  const effectiveBaseH = baseHeight > 0 ? baseHeight : 1080;
  const gap = resolveAdaptiveDockGap(effectiveBaseW, effectiveBaseH);

  let defaultOffset = { x: 0, y: -gap };
  if (anchor === 'bottom') defaultOffset = { x: 0, y: gap };
  else if (anchor === 'left') defaultOffset = { x: -gap, y: 0 };
  else if (anchor === 'right') defaultOffset = { x: gap, y: 0 };

  const docking = {
    mode: 'relative',
    anchor,
    offset: defaultOffset,
  };

  const virtualCallout = {
    ...(callout || {}),
    targetBoxId: targetBox.id,
    docking,
    style: {
      ...(callout?.style || {}),
      transformOrigin: undefined,
    },
  };

  const resolved = resolveCalloutPosition(
    virtualCallout,
    [targetBox],
    cardDims,
    effectiveBaseW,
    effectiveBaseH,
  );
  const transformOrigin = resolveCalloutTransformOrigin(virtualCallout, effectiveBaseW);

  return {
    targetBoxId: targetBox.id,
    position: {
      left: `${resolved.x}px`,
      top: `${resolved.y}px`,
    },
    docking,
    style: {
      ...(callout?.style || {}),
      transformOrigin,
    },
  };
}

/**
 * Selects optimal docking direction for newly created callouts attached to a targetBox,
 * preventing out-of-bounds top clipping when box is near top edge.
 * @param {Object} targetBox
 * @param {{ width: number, height: number }|null} cardDims
 * @param {number} baseWidth
 * @param {number} baseHeight
 * @returns {'top'|'bottom'|'left'|'right'}
 */
export function pickBestDockingAnchor(
  targetBox,
  cardDims = null,
  baseWidth = 1920,
  baseHeight = 1080,
) {
  const dims = cardDims || { width: 280, height: 100 };
  const gap = resolveAdaptiveDockGap(baseWidth, baseHeight);
  if (targetBox.y - gap - dims.height >= 20) return 'top';
  if (targetBox.x + targetBox.width + gap + dims.width <= baseWidth - 20) return 'right';
  if (targetBox.y + targetBox.height + gap + dims.height <= baseHeight - 20) return 'bottom';
  if (targetBox.x - gap - dims.width >= 20) return 'left';
  return 'bottom';
}

/**
 * Computes the screen-space scaled bounding rectangle and optimal leader-line endpoint toward targetBox center.
 * @param {number} x
 * @param {number} y
 * @param {{ width: number, height: number }} cardDims
 * @param {string} transformOrigin
 * @param {number} scaleFactor
 * @param {{ x: number, y: number }} targetCenter
 * @returns {{ x: number, y: number, rect: { left: number, top: number, width: number, height: number } }}
 */
export function resolveScaledCalloutAnchorPoint(
  x,
  y,
  cardDims,
  transformOrigin = 'top left',
  scaleFactor = 1,
  targetCenter = { x: 0, y: 0 },
) {
  const W = cardDims?.width || 280;
  const H = cardDims?.height || 96;
  const S = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;

  const parts = String(transformOrigin || 'top left')
    .trim()
    .toLowerCase()
    .split(/\s+/);
  let ox = 0;
  let oy = 0;

  // Handle CSS keyword order where vertical keyword appears first (e.g., "bottom left" or "top right")
  if (parts.includes('right')) ox = W;
  else if (parts.includes('left')) ox = 0;
  else if (parts.includes('center')) ox = W / 2;

  if (parts.includes('bottom')) oy = H;
  else if (parts.includes('top')) oy = 0;
  else if (parts.includes('center') && !parts.includes('top') && !parts.includes('bottom')) oy = H / 2;

  const screenLeft = x + ox * (1 - S);
  const screenTop = y + oy * (1 - S);
  const screenWidth = W * S;
  const screenHeight = H * S;

  const candidates = [
    { x: screenLeft + screenWidth / 2, y: screenTop },
    { x: screenLeft + screenWidth / 2, y: screenTop + screenHeight },
    { x: screenLeft, y: screenTop + screenHeight / 2 },
    { x: screenLeft + screenWidth, y: screenTop + screenHeight / 2 },
  ];

  let best = candidates[0];
  let bestDist = Infinity;
  for (const pt of candidates) {
    const dx = pt.x - targetCenter.x;
    const dy = pt.y - targetCenter.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = pt;
    }
  }

  return {
    x: best.x,
    y: best.y,
    rect: {
      left: screenLeft,
      top: screenTop,
      width: screenWidth,
      height: screenHeight,
    },
  };
}
