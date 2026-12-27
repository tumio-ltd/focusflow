import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  CameraKinematics,
  FocusFlowPlayer,
  resolveMultiFocusConfig,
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
      attributes.set(name, String(val));
    },
    getAttribute: (name) => attributes.get(name) ?? null,
    removeAttribute: (name) => attributes.delete(name),
    appendChild: (child) => {
      children.push(child);
      if (child.id) {
        namedDescendants.set(`#${child.id}`, child);
      }
      return child;
    },
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    getTotalLength: () => 420,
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
      return 220;
    },
    get offsetHeight() {
      return 84;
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

async function testMultiFocusConfigDefaultsAndClamping() {
  const disabled = resolveMultiFocusConfig(undefined);
  assert.strictEqual(disabled.enabled, false);
  assert.strictEqual(disabled.layout, 'pip-corner');
  assert.strictEqual(disabled.glassBackdropBlurPx, 12);
  assert.deepStrictEqual(disabled.bridgePathIds, []);

  const explicitSplit = resolveMultiFocusConfig({
    multiFocus: {
      enabled: true,
      layout: 'split-vertical',
      secondaryFocus: {
        boxId: 'box-db',
        glassBackdropBlurPx: 99,
      },
      bridgePathIds: ['path-a', 'path-a', ' ', 'path-b'],
    },
  });

  assert.strictEqual(explicitSplit.enabled, true);
  assert.strictEqual(explicitSplit.layout, 'split-vertical');
  assert.strictEqual(explicitSplit.glassBackdropBlurPx, 32);
  assert.deepStrictEqual(explicitSplit.bridgePathIds, ['path-a', 'path-b']);
}

async function testIndependentZoomClampingWithoutCalloutClipping() {
  const boxes = [
    { id: 'box-edge', x: 1580, y: 80, width: 260, height: 150 },
    { id: 'box-dr', x: 140, y: 780, width: 300, height: 180 },
  ];
  const callouts = [
    {
      id: 'callout-edge',
      targetBoxId: 'box-edge',
      position: { left: '70%', top: '12%' },
      docking: { mode: 'relative', anchor: 'left' },
      title: 'Gateway',
      desc: 'Edge callout note',
    },
  ];

  const mf = CameraKinematics.resolveMultiFocusCameras(
    {
      camera: { zoom: 1.4, x: 0, y: 0 },
      activeElements: { callouts },
      multiFocus: {
        enabled: true,
        primaryFocus: { boxId: 'box-edge' },
        secondaryFocus: { boxId: 'box-dr' },
      },
    },
    { boxes, callouts, baseWidth: 1920, baseHeight: 1080 },
  );

  assert.strictEqual(mf.enabled, true);
  assert.strictEqual(mf.layout, 'pip-corner');
  assert.ok(mf.primaryCamera.zoom >= 1.0 && mf.primaryCamera.zoom <= 2.6);
  assert.ok(mf.secondaryCamera.zoom >= 1.0 && mf.secondaryCamera.zoom <= 2.6);

  // Verify independent edge clamping
  const expectedPrimaryBounds = CameraKinematics.clampCameraBounds(
    mf.primaryCamera.zoom,
    mf.primaryCamera.x,
    mf.primaryCamera.y,
  );
  const expectedSecondaryBounds = CameraKinematics.clampCameraBounds(
    mf.secondaryCamera.zoom,
    mf.secondaryCamera.x,
    mf.secondaryCamera.y,
  );
  assert.strictEqual(mf.primaryCamera.x, expectedPrimaryBounds.x);
  assert.strictEqual(mf.secondaryCamera.x, expectedSecondaryBounds.x);

  // Verify primary rect was expanded to keep the left-docked callout unclipped inside [0..100%]
  const projectedCalloutLeft = CameraKinematics.projectPointToViewportPercent(
    { x: 1320, y: 120 },
    mf.primaryCamera,
    1920,
    1080,
    'full',
  );
  assert.ok(projectedCalloutLeft.x >= 2 && projectedCalloutLeft.x <= 98);
}

async function testFocusFlowPlayerDualViewportIsolationAndBridgeSync() {
  const restoreDom = setupMockDomEnvironment();
  try {
    const container = createMockElement('player-root');
    const dsl = {
      meta: {
        title: 'Liquid MultiFocus Player Isolation Test',
        viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
        motionProfile: 'cinematic',
      },
      asset: { url: 'data:image/png;base64,iVBORw0KGgo=' },
      elements: {
        boxes: [
          { id: 'box-gateway', type: 'rect', x: 140, y: 120, width: 320, height: 180 },
          { id: 'box-dr-db', type: 'rect', x: 1420, y: 760, width: 320, height: 180 },
        ],
        paths: [
          { id: 'path-sync', from: 'box-gateway.right', to: 'box-dr-db.left', style: { mode: 'stream' } },
        ],
      },
      scenes: [
        {
          id: 'scene-single-overview',
          title: 'Overview',
          duration: 1000,
          camera: { zoom: 1.0, x: 0, y: 0, duration: 0.4 },
          activeElements: { boxes: ['box-gateway'] },
        },
        {
          id: 'scene-pip-multifocus',
          title: 'Dual Focus PIP',
          duration: 1500,
          camera: { zoom: 2.2, x: -30, y: -25, duration: 1.0 },
          multiFocus: {
            enabled: true,
            primaryFocus: { boxId: 'box-gateway' },
            secondaryFocus: {
              boxId: 'box-dr-db',
              glassBackdropBlurPx: 14,
              label: 'DR Replica',
            },
            bridgePathIds: ['path-sync'],
          },
          activeElements: {
            boxes: ['box-gateway'],
            paths: ['path-sync'],
          },
        },
        {
          id: 'scene-split-multifocus',
          title: 'Split Vertical',
          duration: 1500,
          camera: { zoom: 1.8, x: -20, y: 0, duration: 0.8 },
          multiFocus: {
            enabled: true,
            layout: 'split-vertical',
            primaryFocus: { boxId: 'box-gateway' },
            secondaryFocus: { boxId: 'box-dr-db', label: 'DB Node' },
            bridgePathIds: ['path-sync'],
          },
          activeElements: {
            boxes: ['box-gateway', 'box-dr-db'],
            paths: ['path-sync'],
          },
        },
      ],
    };

    const player = new FocusFlowPlayer({ container, dsl, showControls: false, autoplay: false });

    // 1. Mid-flight into Scene 1 (pip-corner) under cinematic3D:
    // primary wrap gets 3D tilt + blur while secondary PIP viewport stays strictly orthogonal & sharp.
    player.seekTo(1350);
    assert.strictEqual(player.viewportEl.getAttribute('data-multifocus'), 'true');
    assert.strictEqual(player.viewportEl.getAttribute('data-multifocus-layout'), 'pip-corner');
    assert.strictEqual(player.viewportEl.style.getPropertyValue('--ff-mf-blur'), '14px');
    assert.strictEqual(player.pipViewportEl.getAttribute('data-orthogonal'), 'true');
    assert.strictEqual(player.pipBadgeEl.textContent, 'DR Replica');

    const primaryTransform = player.wrapEl.style.transform || '';
    assert.ok(
      primaryTransform.includes('rotateX(') || primaryTransform.includes('rotateZ('),
      'Primary wrap must carry cinematic 3D tilt during flight',
    );

    const pipWrapTransform = player.pipWrapEl.style.transform || '';
    assert.ok(
      !pipWrapTransform.includes('rotateX(') &&
        !pipWrapTransform.includes('rotateY(') &&
        !pipWrapTransform.includes('rotateZ('),
      'Secondary PIP wrap must stay strictly orthogonal with zero 3D rotation',
    );
    assert.ok(
      !player.pipWrapEl.style.filter || player.pipWrapEl.style.filter === 'none',
      'Secondary PIP wrap must stay immune to primary DoF filter blur',
    );

    // Bridge SVG guide and dual path pulse highlighting must be populated
    assert.ok(player.mfBridgeSvgEl.innerHTML.includes('ff-mf-bridge-line'));
    assert.strictEqual(player.elementsMap.get('path-sync').dom.classList.contains('ff-bridge-pulse'), true);
    assert.strictEqual(player.secondaryElementsMap.get('path-sync').dom.classList.contains('ff-bridge-pulse'), true);

    // 2. Switch to Scene 2 (split-vertical) and check layout + bridge anchor range
    player.seekTo(2800);
    assert.strictEqual(player.viewportEl.getAttribute('data-multifocus'), 'true');
    assert.strictEqual(player.viewportEl.getAttribute('data-multifocus-layout'), 'split-vertical');
    assert.ok(player.mfBridgeSvgEl.innerHTML.includes('ff-mf-bridge-line'));

    // 3. Return to Scene 0 (single overview) -> MultiFocus cleanly resets
    player.seekTo(100);
    assert.strictEqual(player.viewportEl.getAttribute('data-multifocus'), 'false');
    assert.strictEqual(player.mfBridgeSvgEl.innerHTML, '');
    assert.strictEqual(player.elementsMap.get('path-sync').dom.classList.contains('ff-bridge-pulse'), false);

    player.destroy();
  } finally {
    restoreDom();
  }
}

describe('Liquid MultiFocus Dual-Viewport Engine (ISS-16-G)', () => {
  it('resolves pip-corner defaults, blur clamping, and deduplicated bridgePathIds', async () => {
    await testMultiFocusConfigDefaultsAndClamping();
  });

  it('computes independent bounded focus cameras without clipping box callouts', async () => {
    await testIndependentZoomClampingWithoutCalloutClipping();
  });

  it('isolates orthogonal secondary PIP/split viewports from primary 3D tilt/DoF blur and syncs bridge paths', async () => {
    await testFocusFlowPlayerDualViewportIsolationAndBridgeSync();
  });
});
