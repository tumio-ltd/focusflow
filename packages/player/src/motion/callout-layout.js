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

function measureWeightedTextLength(text) {
  const str = String(text || '');
  let weight = 0;
  for (let i = 0; i < str.length; i++) {
    weight += str.charCodeAt(i) > 0x2e7f ? 1.0 : 0.54;
  }
  return weight;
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
  const descWeight = measureWeightedTextLength(callout?.desc);
  const titleWeight = measureWeightedTextLength(callout?.title);

  const usableWidth = Math.max(120, maxWidth - 36);
  const charsPerLine = Math.max(10, usableWidth / Math.max(8, fontSize));
  const lines = Math.max(1, Math.min(8, Math.ceil(descWeight / charsPerLine) || 1));

  const estDescWidth = descWeight > 0 ? Math.min(maxWidth, descWeight * fontSize + 44) : 220;
  const estTitleWidth = titleWeight > 0 ? Math.min(maxWidth, titleWeight * titleFontSize + 64) : 200;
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

function normalizeRect(rect) {
  if (!rect) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  const left = Number(rect.left ?? rect.x ?? 0) || 0;
  const top = Number(rect.top ?? rect.y ?? 0) || 0;
  const width =
    rect.width !== undefined
      ? Math.max(0, Number(rect.width) || 0)
      : Math.max(0, (Number(rect.right) || left) - left);
  const height =
    rect.height !== undefined
      ? Math.max(0, Number(rect.height) || 0)
      : Math.max(0, (Number(rect.bottom) || top) - top);
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

/**
 * Clamps camera zoom and translation percentages identically to CameraKinematics.clampCamera.
 * @param {{ zoom?: number, x?: number, y?: number }|undefined} camera
 * @returns {{ zoom: number, x: number, y: number }}
 */
export function clampCameraState(camera) {
  const rawZoom = Number(camera?.zoom);
  const zoom = Math.max(1.0, Math.min(3.5, Number.isFinite(rawZoom) && rawZoom > 0 ? rawZoom : 1.0));
  if (zoom <= 1.0) {
    return { zoom: 1.0, x: 0, y: 0 };
  }
  const maxOffset = ((zoom - 1.0) / (2.0 * zoom)) * 100;
  const safeLimit = maxOffset * 1.15;
  const rawX = Number(camera?.x) || 0;
  const rawY = Number(camera?.y) || 0;
  const clampedX = Math.max(-safeLimit, Math.min(safeLimit, rawX));
  const clampedY = Math.max(-safeLimit, Math.min(safeLimit, rawY));
  return {
    zoom,
    x: Math.round(clampedX * 10) / 10,
    y: Math.round(clampedY * 10) / 10,
  };
}

/**
 * Projects a canvas-space rectangle into screen viewport coordinates matching
 * `.focusflow-wrap` (`transform-origin: center center` + `scale(Z) translate(-x%, -y%)`).
 * @param {Object} rect
 * @param {{ zoom?: number, x?: number, y?: number }} [camera]
 * @param {number} [baseWidth]
 * @param {number} [baseHeight]
 * @returns {{ left: number, top: number, right: number, bottom: number, width: number, height: number }}
 */
export function projectCanvasRectToViewport(
  rect,
  camera = { zoom: 1, x: 0, y: 0 },
  baseWidth = 1920,
  baseHeight = 1080,
) {
  const r = normalizeRect(rect);
  const W = baseWidth > 0 ? baseWidth : 1920;
  const H = baseHeight > 0 ? baseHeight : 1080;
  const cam = clampCameraState(camera);
  const cx = W / 2;
  const cy = H / 2;
  const dx = -(cam.x / 100) * W;
  const dy = -(cam.y / 100) * H;

  const projectX = (x) => cx + cam.zoom * (x - cx + dx);
  const projectY = (y) => cy + cam.zoom * (y - cy + dy);

  const left = projectX(r.left);
  const top = projectY(r.top);
  const right = projectX(r.right);
  const bottom = projectY(r.bottom);
  return {
    left,
    top,
    right,
    bottom,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

/**
 * Inverse-projects a viewport-space coordinate back to logical canvas pixels.
 * @param {number} vx
 * @param {number} vy
 * @param {{ zoom?: number, x?: number, y?: number }} [camera]
 * @param {number} [baseWidth]
 * @param {number} [baseHeight]
 * @returns {{ x: number, y: number }}
 */
export function viewportPointToCanvas(
  vx,
  vy,
  camera = { zoom: 1, x: 0, y: 0 },
  baseWidth = 1920,
  baseHeight = 1080,
) {
  const W = baseWidth > 0 ? baseWidth : 1920;
  const H = baseHeight > 0 ? baseHeight : 1080;
  const cam = clampCameraState(camera);
  const cx = W / 2;
  const cy = H / 2;
  const dx = -(cam.x / 100) * W;
  const dy = -(cam.y / 100) * H;

  return {
    x: (vx - cx) / cam.zoom + cx - dx,
    y: (vy - cy) / cam.zoom + cy - dy,
  };
}

/**
 * Computes axis-aligned intersection metrics between two rectangles with optional obstacle padding.
 * @param {Object} rectA
 * @param {Object} rectB
 * @param {number} [padding]
 * @returns {{ intersects: boolean, overlapX: number, overlapY: number, area: number, rawIntersects: boolean, rawArea: number }}
 */
export function computeRectIntersection(rectA, rectB, padding = 0) {
  const a = normalizeRect(rectA);
  const b = normalizeRect(rectB);
  const pad = Math.max(0, Number(padding) || 0);

  const rawOverlapX = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const rawOverlapY = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const rawArea = rawOverlapX * rawOverlapY;

  const overlapX = Math.max(0, Math.min(a.right, b.right + pad) - Math.max(a.left, b.left - pad));
  const overlapY = Math.max(0, Math.min(a.bottom, b.bottom + pad) - Math.max(a.top, b.top - pad));
  const area = overlapX * overlapY;

  return {
    intersects: overlapX > 0 && overlapY > 0,
    overlapX,
    overlapY,
    area,
    rawIntersects: rawOverlapX > 0 && rawOverlapY > 0,
    rawArea,
  };
}

/**
 * Checks whether a rectangle extends beyond viewport bounds.
 * @param {Object} rect
 * @param {number} [viewportWidth]
 * @param {number} [viewportHeight]
 * @param {number} [padding]
 * @returns {{ clipped: boolean, left: number, top: number, right: number, bottom: number, maxOverflow: number }}
 */
export function computeViewportClipping(
  rect,
  viewportWidth = 1920,
  viewportHeight = 1080,
  padding = 0,
) {
  const r = normalizeRect(rect);
  const pad = Math.max(0, Number(padding) || 0);
  const minX = pad;
  const minY = pad;
  const maxX = Math.max(minX, viewportWidth - pad);
  const maxY = Math.max(minY, viewportHeight - pad);

  const left = Math.max(0, minX - r.left);
  const top = Math.max(0, minY - r.top);
  const right = Math.max(0, r.right - maxX);
  const bottom = Math.max(0, r.bottom - maxY);
  const maxOverflow = Math.max(left, top, right, bottom);

  return {
    clipped: maxOverflow > 0,
    left,
    top,
    right,
    bottom,
    maxOverflow,
  };
}

/**
 * Resolves a callout's exact screen-viewport bounding rectangle under a camera state and resScale.
 * @param {Object} callout
 * @param {Array} [boxes]
 * @param {{ zoom?: number, x?: number, y?: number }} [camera]
 * @param {{ width: number, height: number }|null} [cardDims]
 * @param {number} [baseWidth]
 * @param {number} [baseHeight]
 * @param {number} [resScale]
 */
export function resolveCalloutScreenRect(
  callout,
  boxes = [],
  camera = { zoom: 1, x: 0, y: 0 },
  cardDims = null,
  baseWidth = 1920,
  baseHeight = 1080,
  resScale = 1,
) {
  const resolved = resolveCalloutPosition(callout, boxes, cardDims, baseWidth, baseHeight);
  const origin = resolveCalloutTransformOrigin(callout, baseWidth);
  const cam = clampCameraState(camera);
  const rScale = Number(resScale) > 0 ? Number(resScale) : 1;
  const scaleFactor = rScale / cam.zoom;
  const scaled = resolveScaledCalloutAnchorPoint(
    resolved.x,
    resolved.y,
    resolved.cardDims,
    origin,
    scaleFactor,
  );
  const screenRect = projectCanvasRectToViewport(scaled.rect, cam, baseWidth, baseHeight);

  return {
    ...screenRect,
    canvasRect: scaled.rect,
    transformOrigin: origin,
    scaleFactor,
    isRelative: resolved.isRelative,
    cardDims: resolved.cardDims,
  };
}

/**
 * Identifies broad structural/quadrant wrapper boxes so collision auditing does not falsely flag
 * callouts placed intentionally inside large background containers.
 * @param {Array} boxes
 * @param {number} [baseWidth]
 * @param {number} [baseHeight]
 * @param {number} [areaThreshold]
 * @returns {Set<string>}
 */
export function identifyContainerBoxIds(
  boxes = [],
  baseWidth = 1920,
  baseHeight = 1080,
  areaThreshold = 0.35,
) {
  const containerIds = new Set();
  if (!Array.isArray(boxes) || boxes.length === 0) return containerIds;

  const viewportArea = Math.max(1, (baseWidth || 1920) * (baseHeight || 1080));
  for (let i = 0; i < boxes.length; i++) {
    const outer = boxes[i];
    if (!outer || !outer.id) continue;
    const outerArea = Math.max(0, (outer.width || 0) * (outer.height || 0));
    if (outerArea / viewportArea >= areaThreshold) {
      containerIds.add(outer.id);
      continue;
    }

    for (let j = 0; j < boxes.length; j++) {
      if (i === j) continue;
      const inner = boxes[j];
      if (!inner) continue;
      const innerArea = Math.max(0, (inner.width || 0) * (inner.height || 0));
      const encloses =
        inner.x >= outer.x + 2 &&
        inner.y >= outer.y + 2 &&
        inner.x + inner.width <= outer.x + outer.width - 2 &&
        inner.y + inner.height <= outer.y + outer.height - 2;
      if (encloses && outerArea > innerArea * 2.2) {
        containerIds.add(outer.id);
        break;
      }
    }
  }

  return containerIds;
}

/**
 * Scans viewport negative space via a 2D prefix-sum occupancy grid to recommend zero-collision
 * callout positions nearest to `currentScreenPos`, returning normalized DSL `{ left, top }` coords.
 * @param {Object} viewportBounds
 * @param {Array} occupiedRects
 * @param {{ width: number, height: number }} calloutScreenDims
 * @param {{ left?: number, top?: number, x?: number, y?: number }|null} [currentScreenPos]
 * @param {Object} [options]
 */
export function findSafeCalloutPositions(
  viewportBounds,
  occupiedRects = [],
  calloutScreenDims = { width: 320, height: 110 },
  currentScreenPos = null,
  options = {},
) {
  const baseWidth = Number(options.baseWidth) > 0 ? Number(options.baseWidth) : 1920;
  const baseHeight = Number(options.baseHeight) > 0 ? Number(options.baseHeight) : 1080;
  const margin = options.margin !== undefined ? Math.max(0, Number(options.margin)) : 16;
  const bounds = viewportBounds
    ? normalizeRect(viewportBounds)
    : {
        left: margin,
        top: margin,
        right: baseWidth - margin,
        bottom: baseHeight - margin,
        width: baseWidth - margin * 2,
        height: baseHeight - margin * 2,
      };

  const step = Math.max(6, Math.round(Number(options.step) || 12));
  const padding = options.padding !== undefined ? Math.max(0, Number(options.padding)) : 8;
  const limit = Math.max(1, Math.round(Number(options.limit) || 3));
  const minSeparation = Math.max(step, Number(options.minSeparation) || 64);

  const cw = Math.max(20, Number(calloutScreenDims?.width) || 320);
  const ch = Math.max(20, Number(calloutScreenDims?.height) || 110);

  const usableW = bounds.right - bounds.left;
  const usableH = bounds.bottom - bounds.top;
  if (cw > usableW || ch > usableH) return [];

  const cols = Math.floor(usableW / step);
  const rows = Math.floor(usableH / step);
  const needCols = Math.ceil(cw / step);
  const needRows = Math.ceil(ch / step);
  if (cols < needCols || rows < needRows) return [];

  // Flat occupancy grid (rows x cols) + 2D prefix sum ((rows + 1) x (cols + 1))
  const grid = new Uint8Array(rows * cols);
  for (const rawObs of occupiedRects) {
    const obs = normalizeRect(rawObs);
    const cStart = Math.max(0, Math.floor((obs.left - padding - bounds.left) / step));
    const cEnd = Math.min(cols - 1, Math.floor((obs.right + padding - bounds.left - 0.001) / step));
    const rStart = Math.max(0, Math.floor((obs.top - padding - bounds.top) / step));
    const rEnd = Math.min(rows - 1, Math.floor((obs.bottom + padding - bounds.top - 0.001) / step));
    for (let r = rStart; r <= rEnd; r++) {
      const rowOffset = r * cols;
      for (let c = cStart; c <= cEnd; c++) {
        grid[rowOffset + c] = 1;
      }
    }
  }

  const stride = cols + 1;
  const pref = new Int32Array((rows + 1) * stride);
  for (let r = 1; r <= rows; r++) {
    let rowSum = 0;
    const gridRowOffset = (r - 1) * cols;
    const prefRowOffset = r * stride;
    const prevPrefRowOffset = (r - 1) * stride;
    for (let c = 1; c <= cols; c++) {
      rowSum += grid[gridRowOffset + (c - 1)];
      pref[prefRowOffset + c] = pref[prevPrefRowOffset + c] + rowSum;
    }
  }

  const refX =
    currentScreenPos && (currentScreenPos.left !== undefined || currentScreenPos.x !== undefined)
      ? Number(currentScreenPos.left ?? currentScreenPos.x)
      : bounds.left + (usableW - cw) / 2;
  const refY =
    currentScreenPos && (currentScreenPos.top !== undefined || currentScreenPos.y !== undefined)
      ? Number(currentScreenPos.top ?? currentScreenPos.y)
      : bounds.top + (usableH - ch) / 2;

  const cam = clampCameraState(options.camera || { zoom: 1, x: 0, y: 0 });
  const resScale = Number(options.resScale) > 0 ? Number(options.resScale) : 1;
  const scaleFactor = resScale / cam.zoom;
  const unscaledCardW = Number(options.unscaledCardWidth) > 0 ? Number(options.unscaledCardWidth) : cw / scaleFactor;

  const candidates = [];
  for (let r = 0; r <= rows - needRows; r++) {
    for (let c = 0; c <= cols - needCols; c++) {
      const r2 = r + needRows;
      const c2 = c + needCols;
      const sum =
        pref[r2 * stride + c2] -
        pref[r * stride + c2] -
        pref[r2 * stride + c] +
        pref[r * stride + c];
      if (sum !== 0) continue;

      const vx = bounds.left + c * step;
      const vy = bounds.top + r * step;
      if (vx + cw > bounds.right || vy + ch > bounds.bottom) continue;

      const dx = vx - refX;
      const dy = vy - refY;
      const dist = Math.hypot(dx, dy);

      candidates.push({ vx, vy, dist });
    }
  }

  candidates.sort((a, b) => a.dist - b.dist);

  const selected = [];
  for (const cand of candidates) {
    const tooClose = selected.some(
      (s) => Math.hypot(cand.vx - s.screenRect.left, cand.vy - s.screenRect.top) < minSeparation,
    );
    if (tooClose) continue;

    const canvasCorner = viewportPointToCanvas(cand.vx, cand.vy, cam, baseWidth, baseHeight);
    let cssX = canvasCorner.x;
    const cssY = canvasCorner.y;
    // Compensate for resolveCalloutTransformOrigin switching to "top right" above 70% canvas width
    const candidateRightAlignedX = cssX - unscaledCardW * (1 - scaleFactor);
    if ((candidateRightAlignedX / baseWidth) * 100 > 70) {
      cssX = candidateRightAlignedX;
    }

    const leftPctNum = Math.max(0, Math.min(100, (cssX / baseWidth) * 100));
    const topPctNum = Math.max(0, Math.min(100, (cssY / baseHeight) * 100));

    selected.push({
      distancePx: Math.round(cand.dist),
      screenRect: {
        left: Math.round(cand.vx),
        top: Math.round(cand.vy),
        width: Math.round(cw),
        height: Math.round(ch),
      },
      canvasPos: {
        left: `${leftPctNum.toFixed(1)}%`,
        top: `${topPctNum.toFixed(1)}%`,
        leftPx: Math.round(cssX),
        topPx: Math.round(cssY),
      },
    });

    if (selected.length >= limit) break;
  }

  return selected;
}

/**
 * Selects optimal docking direction for a targetBox while avoiding both viewport clipping
 * and collisions with sibling non-container boxes.
 * @param {Object} targetBox
 * @param {Array} [boxes]
 * @param {{ width: number, height: number }|null} [cardDims]
 * @param {number} [baseWidth]
 * @param {number} [baseHeight]
 * @param {number} [padding]
 * @returns {'top'|'right'|'bottom'|'left'}
 */
export function pickNonOverlappingDockingAnchor(
  targetBox,
  boxes = [],
  cardDims = null,
  baseWidth = 1920,
  baseHeight = 1080,
  padding = 8,
) {
  const dims = cardDims || { width: 280, height: 100 };
  const anchors = ['top', 'right', 'bottom', 'left'];
  const containerIds = identifyContainerBoxIds(boxes, baseWidth, baseHeight);
  const obstacles = Array.isArray(boxes)
    ? boxes.filter((b) => b && b.id !== targetBox?.id && !containerIds.has(b.id))
    : [];

  let bestAnchor = pickBestDockingAnchor(targetBox, dims, baseWidth, baseHeight);
  let bestScore = Infinity;

  for (const anchor of anchors) {
    const update = computeSmartDockingUpdate(
      { id: '__probe__' },
      targetBox,
      anchor,
      dims,
      baseWidth,
      baseHeight,
    );
    const x = parseCalloutCoord(update.position.left, baseWidth);
    const y = parseCalloutCoord(update.position.top, baseHeight);
    const rect = { left: x, top: y, width: dims.width, height: dims.height };

    const clip = computeViewportClipping(rect, baseWidth, baseHeight, 20);
    let overlapArea = 0;
    for (const obs of obstacles) {
      const hit = computeRectIntersection(rect, obs, padding);
      if (hit.intersects) {
        overlapArea += hit.area;
      }
    }

    const score = (clip.clipped ? 1_000_000 + clip.maxOverflow * 1000 : 0) + overlapArea;
    if (score === 0) {
      return anchor;
    }
    if (score < bestScore) {
      bestScore = score;
      bestAnchor = anchor;
    }
  }

  return bestAnchor;
}

/**
 * Computes transient Z=+60px parallax lead offset for foreground Callout layer during camera flight.
 * Strictly returns zero { x: 0, y: 0, z: 0 } at static rest (energy <= 0) to guarantee 1:1 WYSIWYG anchor parity (ISSUE-02 / ISS-PH4-DEC).
 * @param {number} deltaX - Horizontal camera delta (%)
 * @param {number} deltaY - Vertical camera delta (%)
 * @param {number} energy - Critically-damped motion energy [0, 1]
 * @param {number} [parallaxStrength=1.0] - Global/scene parallax multiplier [0, 1.5]
 * @returns {{ x: number, y: number, z: number }}
 */
export function computeCalloutParallaxOffset(deltaX = 0, deltaY = 0, energy = 0, parallaxStrength = 1.0) {
  const e = Math.max(0, Math.min(1, Number(energy) || 0));
  const strength = Math.max(0, Math.min(1.5, Number(parallaxStrength) || 0));
  if (e <= 0.0001 || strength <= 0.0001) {
    return { x: 0, y: 0, z: 0 };
  }
  const leadScale = 0.22 * strength * e;
  return {
    x: Math.round(-(Number(deltaX) || 0) * leadScale * 100) / 100,
    y: Math.round(-(Number(deltaY) || 0) * leadScale * 100) / 100,
    z: Math.round(60 * strength * e * 100) / 100,
  };
}
