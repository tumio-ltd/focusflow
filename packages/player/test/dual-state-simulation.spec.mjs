import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  BezierRouter,
  FocusFlowPlayer,
  SIMULATION_TONE_COLORS,
  resolveActiveStateVariant,
} from '../src/index.js';

function createMockElement(id = '', tagName = 'div') {
  const classes = new Set();
  const attributes = new Map();
  const children = [];
  const styleObj = {};
  const namedDescendants = new Map();
  let _innerHTML = '';

  const style = new Proxy(styleObj, {
    get(target, prop) {
      if (prop === 'setProperty') {
        return (k, v) => {
          target[k] = String(v);
        };
      }
      if (prop === 'removeProperty') {
        return (k) => {
          delete target[k];
        };
      }
      if (prop === 'getPropertyValue') {
        return (k) => target[k] || '';
      }
      return target[prop];
    },
    set(target, prop, val) {
      target[prop] = val;
      return true;
    },
  });

  const el = {
    id,
    tagName: tagName.toUpperCase(),
    style,
    textContent: '',
    complete: true,
    naturalWidth: 1920,
    naturalHeight: 1080,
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
    },
    setAttribute: (name, val) => {
      if (name === 'id') el.id = String(val);
      if (name === 'class') {
        classes.clear();
        String(val)
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classes.add(c));
      }
      attributes.set(name, String(val));
    },
    getAttribute: (name) => attributes.get(name) ?? null,
    removeAttribute: (name) => attributes.delete(name),
    appendChild: (child) => {
      children.push(child);
      if (child.id) namedDescendants.set(`#${child.id}`, child);
      return child;
    },
    remove: () => {
      const parent = el._parent;
      if (parent && Array.isArray(parent.children)) {
        const idx = parent.children.indexOf(el);
        if (idx >= 0) parent.children.splice(idx, 1);
      }
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    getTotalLength: () => 500,
    querySelector: (selector) => {
      if (!namedDescendants.has(selector)) {
        namedDescendants.set(selector, createMockElement(selector.replace(/^#/, '')));
      }
      return namedDescendants.get(selector);
    },
    querySelectorAll: () => [],
    children,
    set innerHTML(val) {
      _innerHTML = String(val || '');
    },
    get innerHTML() {
      return _innerHTML;
    },
    get offsetWidth() {
      return 180;
    },
    get offsetHeight() {
      return 72;
    },
    get clientWidth() {
      return 1920;
    },
    get clientHeight() {
      return 1080;
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
    decode: async () => {},
  };

  // Track parent pointer for SVG cleanup in Node DOM tests
  const origAppend = el.appendChild;
  el.appendChild = (child) => {
    child._parent = el;
    return origAppend(child);
  };
  return el;
}

function setupMockDomEnvironment() {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;

  globalThis.document = {
    createElement: (tag) => createMockElement('', tag),
    createElementNS: (_ns, tag) => createMockElement('', tag),
    querySelector: () => createMockElement(),
    querySelectorAll: () => [],
    documentElement: { lang: 'en-US' },
  };

  globalThis.window = {
    location: { search: '' },
    innerWidth: 1920,
    innerHeight: 1080,
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };

  return () => {
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
  };
}

async function testBezierRouterMidpointAndCutMarker() {
  const elementsMap = new Map([
    ['box-a', { data: { id: 'box-a', x: 100, y: 200, width: 200, height: 100 } }],
    ['box-b', { data: { id: 'box-b', x: 900, y: 200, width: 200, height: 100 } }],
  ]);
  const router = new BezierRouter(elementsMap);
  const d = router.route('box-a.right', 'box-b.left');
  const midpoint = router.resolvePathMidpoint({ from: 'box-a.right', to: 'box-b.left', d }, null);
  assert.strictEqual(midpoint.x, 600);
  assert.strictEqual(midpoint.y, 250);

  const crossPath = router.buildCutBreakPath(midpoint, 10);
  assert.strictEqual(crossPath, 'M 590 240 L 610 260 M 610 240 L 590 260');
}

async function testDualStateSimulationOverridesAndSeekParity() {
  const restoreDom = setupMockDomEnvironment();
  try {
    const container = createMockElement('player-root');
    const dsl = {
      meta: {
        title: 'Dual-State Simulation Engine Test',
        viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
        variants: [
          {
            id: 'failover-drill',
            name: 'AZ1 Failover Drill',
            preset: 'failover-drill',
            elementOverrides: [
              { elementId: 'box-primary', tone: 'danger', effect: 'alert-flash', badge: 'DOWN' },
              { elementId: 'box-standby', tone: 'positive', effect: 'pulse', badge: 'ACTIVE' },
            ],
            pathOverrides: [
              { pathId: 'path-primary', flowMode: 'cut', tone: 'danger' },
              { pathId: 'path-bypass', flowMode: 'boost', tone: 'positive' },
            ],
          },
          {
            id: 'before-after',
            name: 'After Optimization',
            preset: 'before-after',
            elementOverrides: [
              { elementId: 'box-primary', tone: 'accent', effect: 'none', badge: 'P99: 12ms' },
            ],
            pathOverrides: [
              { pathId: 'path-primary', flowMode: 'stalled', tone: 'warning' },
            ],
          },
        ],
      },
      asset: { url: 'data:image/png;base64,iVBORw0KGgo=' },
      elements: {
        boxes: [
          { id: 'box-primary', type: 'rect', x: 180, y: 200, width: 280, height: 160, style: { stroke: '#38bdf8' } },
          { id: 'box-standby', type: 'rect', x: 1120, y: 520, width: 280, height: 160, style: { stroke: '#38bdf8' } },
        ],
        paths: [
          { id: 'path-primary', from: 'box-primary.right', to: 'box-standby.left', style: { stroke: '#38bdf8', mode: 'stream' } },
          { id: 'path-bypass', from: 'box-primary.bottom', to: 'box-standby.left', style: { stroke: '#38bdf8', mode: 'stream' } },
        ],
      },
      scenes: [
        {
          id: 'scene-baseline',
          title: 'Baseline State',
          duration: 1000,
          camera: { zoom: 1.0, x: 0, y: 0 },
          activeElements: { boxes: ['box-primary'], paths: ['path-primary'] },
        },
        {
          id: 'scene-drill',
          title: 'Failover Drill State',
          duration: 1000,
          variantId: 'failover-drill',
          camera: { zoom: 1.4, x: 0, y: 0 },
          activeElements: { boxes: ['box-primary', 'box-standby'], paths: ['path-primary', 'path-bypass'] },
        },
      ],
    };

    const player = new FocusFlowPlayer({ container, dsl, showControls: false, autoplay: false });

    // 1. Scene 0 defaults cleanly to baseline (null variant)
    assert.strictEqual(player.getActiveVariant(), null);
    assert.strictEqual(player.viewportEl.getAttribute('data-variant-id'), 'baseline');
    assert.strictEqual(player.elementsMap.get('box-primary').dom.getAttribute('stroke'), '#38bdf8');

    // 2. Deterministic seekTo into Scene 1 activates bound variant 'failover-drill'
    player.seekTo(1200);
    assert.strictEqual(player.getActiveVariant()?.id, 'failover-drill');
    assert.strictEqual(player.viewportEl.getAttribute('data-variant-id'), 'failover-drill');

    const primaryBoxDom = player.elementsMap.get('box-primary').dom;
    assert.strictEqual(primaryBoxDom.getAttribute('data-sim-tone'), 'danger');
    assert.strictEqual(primaryBoxDom.getAttribute('stroke'), SIMULATION_TONE_COLORS.danger);
    assert.strictEqual(primaryBoxDom.classList.contains('ff-sim-effect-alert-flash'), true);

    const primaryPathDom = player.elementsMap.get('path-primary').dom;
    assert.strictEqual(primaryPathDom.getAttribute('data-sim-flow'), 'cut');
    assert.strictEqual(primaryPathDom.classList.contains('ff-sim-flow-cut'), true);

    const bypassPathDom = player.elementsMap.get('path-bypass').dom;
    assert.strictEqual(bypassPathDom.classList.contains('ff-sim-flow-boost'), true);

    // Z=0 SVG badges and circuit-breaker cut markers are mounted directly inside #_ff_svg
    const badges = player.svgEl.children.filter((c) => c.classList.contains('ff-sim-badge'));
    const cutMarkers = player.svgEl.children.filter((c) => c.classList.contains('ff-sim-cut-marker'));
    assert.strictEqual(badges.length, 2);
    assert.strictEqual(cutMarkers.length, 1);
    assert.strictEqual(cutMarkers[0].getAttribute('data-path-id'), 'path-primary');

    // 3. Runtime one-click toggle to 'before-after' and back to 'baseline'
    player.setActiveVariant('before-after');
    assert.strictEqual(player.viewportEl.getAttribute('data-variant-id'), 'before-after');
    assert.strictEqual(primaryPathDom.classList.contains('ff-sim-flow-stalled'), true);
    assert.strictEqual(player.svgEl.children.filter((c) => c.classList.contains('ff-sim-cut-marker')).length, 0);

    player.setActiveVariant('baseline');
    assert.strictEqual(player.getActiveVariant(), null);
    assert.strictEqual(player.viewportEl.getAttribute('data-variant-id'), 'baseline');
    assert.strictEqual(primaryBoxDom.getAttribute('stroke'), '#38bdf8');
    assert.strictEqual(primaryBoxDom.classList.contains('ff-sim-effect-alert-flash'), false);
    assert.strictEqual(player.svgEl.children.filter((c) => c.classList.contains('ff-sim-badge')).length, 0);

    assert.strictEqual(resolveActiveStateVariant(undefined, undefined), null);
    player.destroy();
  } finally {
    restoreDom();
  }
}

describe('Dual-State Simulation View Engine (ISS-16-E)', () => {
  it('computes deterministic Bezier midpoints and Z=0 circuit-breaker cut paths', async () => {
    await testBezierRouterMidpointAndCutMarker();
  });

  it('applies element tones, Z=0 badges, cut/boost/stalled flows, and clean baseline restoration across seekTo & toggle', async () => {
    await testDualStateSimulationOverridesAndSeekParity();
  });
});
