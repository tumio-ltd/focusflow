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
});
