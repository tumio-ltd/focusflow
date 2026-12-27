import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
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
  MotionAnimator,
  FocusFlowPlayer,
} from '../src/index.js';

function createMockElement(id = '', tagName = 'div', dims = { width: 260, height: 92 }) {
  const classes = new Set();
  const attributes = new Map();
  const children = [];
  const styleObj = {};
  const style = new Proxy(styleObj, {
    get(target, prop) {
      if (prop === 'setProperty') return (k, v) => { target[k] = String(v); };
      if (prop === 'removeProperty') return (k) => { delete target[k]; };
      return target[prop];
    },
    set(target, prop, val) {
      target[prop] = val;
      return true;
    },
  });

  return {
    id,
    tagName: tagName.toUpperCase(),
    style,
    classList: {
      add: (...cls) => cls.forEach((c) => classes.add(c)),
      remove: (...cls) => cls.forEach((c) => classes.delete(c)),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (force !== undefined) {
          if (force) classes.add(c);
          else classes.delete(c);
          return force;
        }
        if (classes.has(c)) {
          classes.delete(c);
          return false;
        }
        classes.add(c);
        return true;
      },
      get length() {
        return classes.size;
      },
      toString: () => Array.from(classes).join(' '),
    },
    setAttribute: (name, val) => attributes.set(name, String(val)),
    getAttribute: (name) => attributes.get(name) || null,
    removeAttribute: (name) => attributes.delete(name),
    appendChild: (child) => {
      children.push(child);
      return child;
    },
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => createMockElement('', 'div', dims),
    querySelectorAll: () => [],
    children,
    get innerHTML() {
      return '';
    },
    set innerHTML(_val) {},
    get offsetWidth() {
      return dims.width;
    },
    get offsetHeight() {
      return dims.height;
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: dims.width, height: dims.height }),
    decode: async () => {},
  };
}

function setupMockDom(dims = { width: 260, height: 92 }) {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;

  globalThis.document = {
    createElement: (tag) => createMockElement('', tag, dims),
    createElementNS: (_ns, tag) => createMockElement('', tag, dims),
    querySelector: () => createMockElement('', 'div', dims),
    querySelectorAll: () => [],
    documentElement: { lang: 'en' },
  };
  globalThis.window = {
    location: { search: '' },
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };
  globalThis.requestAnimationFrame = globalThis.window.requestAnimationFrame;
  globalThis.cancelAnimationFrame = globalThis.window.cancelAnimationFrame;

  return () => {
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
  };
}

describe('callout-layout shared geometry & docking engine', () => {
  it('parses px, %, and numeric coordinates accurately', () => {
    assert.equal(parseCalloutCoord('50%', 1920), 960);
    assert.equal(parseCalloutCoord('480px', 1920), 480);
    assert.equal(parseCalloutCoord(320, 1920), 320);
    assert.equal(parseCalloutCoord(undefined, 1920), 0);
  });

  it('scales adaptive dock gap across 1080P and 4K viewports', () => {
    assert.equal(resolveAdaptiveDockGap(1920, 1080), 23);
    assert.equal(resolveAdaptiveDockGap(3840, 2160), 46);
  });

  it('resolves unified edge-anchored transformOrigin for relative docking and horizontal threshold for absolute cards', () => {
    assert.equal(
      resolveCalloutTransformOrigin({ docking: { mode: 'relative', anchor: 'top' }, position: { left: '100px', top: '100px' } }, 1920),
      'left bottom',
    );
    assert.equal(
      resolveCalloutTransformOrigin({ docking: { mode: 'relative', anchor: 'bottom' }, position: { left: '100px', top: '100px' } }, 1920),
      'left top',
    );
    assert.equal(
      resolveCalloutTransformOrigin({ docking: { mode: 'relative', anchor: 'left' }, position: { left: '100px', top: '100px' } }, 1920),
      'right top',
    );
    assert.equal(
      resolveCalloutTransformOrigin({ docking: { mode: 'relative', anchor: 'right' }, position: { left: '100px', top: '100px' } }, 1920),
      'left top',
    );
    assert.equal(
      resolveCalloutTransformOrigin({ position: { left: '200px', top: '100px' } }, 1920),
      'top left',
    );
    assert.equal(
      resolveCalloutTransformOrigin({ position: { left: '1500px', top: '100px' } }, 1920),
      'top right',
    );
    assert.equal(
      resolveCalloutTransformOrigin({ position: { left: '200px', top: '100px' }, style: { transformOrigin: 'center center' } }, 1920),
      'center center',
    );
  });

  it('computes non-overlapping smart docking updates for all 4 anchors using live card dimensions', () => {
    const box = { id: 'box-1', x: 600, y: 400, width: 300, height: 140 };
    const cardDims = { width: 260, height: 100 };
    const gap = resolveAdaptiveDockGap(1920, 1080); // 23

    const topDock = computeSmartDockingUpdate({ id: 'c1' }, box, 'top', cardDims, 1920, 1080);
    assert.equal(topDock.position.left, '600px');
    assert.equal(topDock.position.top, `${400 - gap - 100}px`);
    assert.equal(topDock.style.transformOrigin, 'left bottom');
    assert.deepEqual(topDock.docking, { mode: 'relative', anchor: 'top', offset: { x: 0, y: -gap } });

    const bottomDock = computeSmartDockingUpdate({ id: 'c1' }, box, 'bottom', cardDims, 1920, 1080);
    assert.equal(bottomDock.position.top, `${400 + 140 + gap}px`);
    assert.equal(bottomDock.style.transformOrigin, 'left top');

    const leftDock = computeSmartDockingUpdate({ id: 'c1' }, box, 'left', cardDims, 1920, 1080);
    assert.equal(leftDock.position.left, `${600 - gap - 260}px`);
    assert.equal(leftDock.style.transformOrigin, 'right top');

    const rightDock = computeSmartDockingUpdate({ id: 'c1' }, box, 'right', cardDims, 1920, 1080);
    assert.equal(rightDock.position.left, `${600 + 300 + gap}px`);
    assert.equal(rightDock.style.transformOrigin, 'left top');
  });

  it('picks best docking anchor avoiding top viewport clipping', () => {
    const nearTopBox = { id: 'top-box', x: 500, y: 30, width: 320, height: 100 };
    assert.equal(pickBestDockingAnchor(nearTopBox, { width: 280, height: 100 }, 1920, 1080), 'right');

    const roomAboveBox = { id: 'mid-box', x: 500, y: 350, width: 320, height: 100 };
    assert.equal(pickBestDockingAnchor(roomAboveBox, { width: 280, height: 100 }, 1920, 1080), 'top');
  });

  it('computes scaled bounding rect and closest leader endpoint while keeping edge-docked corner pinned', () => {
    const cardDims = { width: 280, height: 100 };
    // Docked above box at y=200 with transformOrigin="left bottom" and scaleFactor=0.5 (zoomed in)
    // Top edge shifts down by 100 * (1 - 0.5) = 50px, bottom edge stays pinned at y + 100 = 300!
    const res = resolveScaledCalloutAnchorPoint(500, 200, cardDims, 'left bottom', 0.5, { x: 570, y: 360 });
    assert.equal(res.rect.left, 500);
    assert.equal(res.rect.top, 250);
    assert.equal(res.rect.width, 140);
    assert.equal(res.rect.height, 50);
    assert.equal(res.rect.top + res.rect.height, 300);
    // Closest midpoint on bottom edge is (570, 300)
    assert.equal(res.x, 570);
    assert.equal(res.y, 300);
  });

  it('synchronizes MotionAnimator and FocusFlowPlayer using live offsetWidth/offsetHeight measurement', () => {
    const cleanup = setupMockDom({ width: 280, height: 110 });
    try {
      const dsl = {
        version: '1.0',
        meta: { viewport: { width: 1920, height: 1080 } },
        elements: {
          boxes: [{ id: 'target-1', x: 700, y: 400, width: 240, height: 120 }],
        },
        scenes: [
          {
            id: 'scene-1',
            duration: 3000,
            camera: { x: 0, y: 0, width: 1920, height: 1080, zoom: 1.5 },
            activeElements: {
              callouts: [
                {
                  id: 'callout-rel-top',
                  targetBoxId: 'target-1',
                  position: { left: '100px', top: '100px' }, // stale absolute coords should be overridden by relative docking
                  docking: { mode: 'relative', anchor: 'top', offset: { x: 0, y: -23 } },
                  title: 'Dock Test',
                  desc: 'Relative dock body',
                },
                {
                  id: 'callout-abs-right',
                  position: { left: '1600px', top: '180px' },
                  title: 'Right Edge',
                  desc: 'Absolute right-anchored card',
                },
              ],
            },
          },
        ],
      };

      const container = createMockElement('player-root', 'div', { width: 280, height: 110 });
      const player = new FocusFlowPlayer({ container, dsl });
      const relMeta = player.calloutsMap.get('callout-rel-top');
      const absMeta = player.calloutsMap.get('callout-abs-right');

      // 400 - 23 - 110 (measured height) = 267 -> (267 / 1080 * 100) = 24.72%
      assert.equal(relMeta.dom.style.left, `${((700 / 1920) * 100).toFixed(2)}%`);
      assert.equal(relMeta.dom.style.top, `${((267 / 1080) * 100).toFixed(2)}%`);
      assert.equal(relMeta.dom.style.transformOrigin, 'left bottom');

      assert.equal(absMeta.dom.style.transformOrigin, 'top right');

      const animator = new MotionAnimator(new Map(), player.calloutsMap, { viewportWidth: 1920, viewportHeight: 1080 });
      animator.activate(dsl.scenes[0].activeElements, { animate: false });
      assert.equal(relMeta.dom.style.transformOrigin, 'left bottom');
      assert.equal(absMeta.dom.style.transformOrigin, 'top right');

      player.destroy();
    } finally {
      cleanup();
    }
  });

  it('converts measured screen card dimensions into DSL units when stage fit width differs from 4K DSL viewport', () => {
    const cleanup = setupMockDom({ width: 420, height: 90 });
    try {
      const stageRoot = createMockElement('player-stage-root', 'div', { width: 420, height: 90 });
      stageRoot.clientWidth = 1440;
      stageRoot.clientHeight = 900;
      const mockViewport = createMockElement('_ff_viewport', 'div', { width: 420, height: 90 });
      mockViewport.clientWidth = 1440;
      mockViewport.clientHeight = 810;

      const dsl4k = {
        version: '1.0',
        meta: { viewport: { width: 3840, height: 2160, aspectRatio: '16:9' } },
        elements: {
          boxes: [{ id: 'box-4k', x: 1400, y: 1000, width: 700, height: 400 }],
        },
        scenes: [
          {
            id: 'scene-4k',
            duration: 3000,
            camera: { zoom: 1, x: 0, y: 0 },
            activeElements: {
              callouts: [
                {
                  id: 'co-4k-top',
                  targetBoxId: 'box-4k',
                  position: { left: '0px', top: '0px' },
                  docking: { mode: 'relative', anchor: 'top', offset: { x: 0, y: -46 } },
                  title: '4K Top Dock',
                  desc: 'Screen card dims should convert into DSL coordinates',
                },
              ],
            },
          },
        ],
      };

      const player = new FocusFlowPlayer({ container: stageRoot, dsl: dsl4k });
      player.viewportEl = mockViewport;
      player.viewportEl.style.width = '1440px';
      player.viewportEl.style.height = '810px';
      player._repositionAllCallouts();

      const meta = player.calloutsMap.get('co-4k-top');
      // 90px CSS height on 810px stage height = 90 / (810/2160) = 240 DSL units!
      // Top = 1000 - 46 - 240 = 714 -> 714 / 2160 * 100 = 33.06%
      assert.equal(meta.dom.style.top, `${((714 / 2160) * 100).toFixed(2)}%`);
      assert.equal(meta.dom.style.transformOrigin, 'left bottom');

      player.destroy();
    } finally {
      cleanup();
    }
  });

  it('projects canvas rectangles accurately with center-origin camera and inverse-projects round-trip', () => {
    const cam = { zoom: 2.0, x: -24.5, y: -20.1 };
    const q1Rect = { x: 32, y: 108, width: 916, height: 430 };
    const vpRect = projectCanvasRectToViewport(q1Rect, cam, 1920, 1080);

    // 960 + 2 * (32 - 960 + 470.4) = 44.8
    assert.ok(Math.abs(vpRect.left - 44.8) < 0.01);
    assert.ok(Math.abs(vpRect.width - 1832) < 0.01);
    assert.ok(Math.abs(vpRect.height - 860) < 0.01);

    const roundTrip = viewportPointToCanvas(vpRect.left, vpRect.top, cam, 1920, 1080);
    assert.ok(Math.abs(roundTrip.x - 32) < 0.01);
    assert.ok(Math.abs(roundTrip.y - 108) < 0.01);

    // Also verifies camera clamping at zoom=1.0 and 2560x1560 non-1080p baseline
    assert.deepEqual(clampCameraState({ zoom: 1.0, x: 25, y: -25 }), { zoom: 1.0, x: 0, y: 0 });
    const wideVp = projectCanvasRectToViewport({ x: 48, y: 36, width: 2464, height: 108 }, { zoom: 1.7, x: 36.3, y: 37.2 }, 2560, 1560);
    assert.ok(wideVp.width > 2464);
  });

  it('computes screen bounding rect with anti-scale, intersection padding, and viewport clipping', () => {
    const cam = { zoom: 2.0, x: -24.5, y: -20.1 };
    const callout = {
      id: 'c-abs',
      position: { left: '6.5%', top: '44.8%' },
      title: 'Test',
      desc: 'Body',
    };
    const playbackRect = resolveCalloutScreenRect(callout, [], cam, { width: 420, height: 120 }, 1920, 1080, 1.0);
    // scaleFactor = 0.5 -> canvas width = 210 -> projected width at zoom=2 is 420
    assert.ok(Math.abs(playbackRect.width - 420) < 0.01);
    assert.ok(Math.abs(playbackRect.height - 120) < 0.01);

    const renderRect = resolveCalloutScreenRect(callout, [], cam, { width: 420, height: 120 }, 1920, 1080, 1.35);
    assert.ok(Math.abs(renderRect.width - 420 * 1.35) < 0.01);

    const hit = computeRectIntersection(
      { left: 100, top: 100, width: 200, height: 100 },
      { left: 295, top: 150, width: 100, height: 100 },
      8,
    );
    assert.equal(hit.intersects, true);
    assert.equal(hit.rawIntersects, true);
    assert.equal(hit.rawArea, 5 * 50);

    const clip = computeViewportClipping({ left: -10, top: 20, width: 200, height: 100 }, 1920, 1080, 0);
    assert.equal(clip.clipped, true);
    assert.equal(clip.left, 10);

    // Weighted CJK vs ASCII callout size estimation + fallback absolute position check
    const enDims = estimateCalloutDimensions({
      title: 'Kernel Decoupling',
      desc: 'Ops cut from 377 to 42 (-89%), 1.8ms zero GC overhead.',
      style: { fontSize: 17, titleFontSize: 15, maxWidth: 420 },
    });
    assert.ok(enDims.width <= 420 && enDims.height >= 90 && enDims.height <= 150);
    const absPos = resolveCalloutPosition({ position: { left: '50%', top: '25%' } }, [], enDims, 1920, 1080);
    assert.equal(absPos.x, 960);
    assert.equal(absPos.y, 270);
  });

  it('identifies container boxes, recommends collision-free safe callout positions, and docks without overlapping siblings', () => {
    const boxes = [
      { id: 'box-q1', x: 32, y: 108, width: 916, height: 430 }, // container enclosing children
      { id: 'box-target', x: 500, y: 300, width: 220, height: 100 },
      { id: 'box-above-blocker', x: 480, y: 160, width: 260, height: 110 },
    ];
    const containers = identifyContainerBoxIds(boxes, 1920, 1080);
    assert.equal(containers.has('box-q1'), true);
    assert.equal(containers.has('box-target'), false);

    // Top anchor is blocked by box-above-blocker -> should avoid top and pick right
    const anchor = pickNonOverlappingDockingAnchor(boxes[1], boxes, { width: 260, height: 100 }, 1920, 1080);
    assert.equal(anchor, 'right');

    // Find safe callout positions avoiding occupied center band
    const occupied = [
      { left: 400, top: 300, width: 600, height: 300 },
    ];
    const safeCandidates = findSafeCalloutPositions(
      { left: 16, top: 16, right: 1904, bottom: 1064 },
      occupied,
      { width: 320, height: 120 },
      { left: 500, top: 350 },
      { baseWidth: 1920, baseHeight: 1080, padding: 8, limit: 3 },
    );
    assert.ok(safeCandidates.length > 0);
    for (const cand of safeCandidates) {
      const hit = computeRectIntersection(cand.screenRect, occupied[0], 0);
      assert.equal(hit.intersects, false);
      assert.ok(cand.canvasPos.left.endsWith('%'));
      assert.ok(cand.canvasPos.top.endsWith('%'));
    }
  });
});
