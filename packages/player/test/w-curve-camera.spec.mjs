import assert from 'node:assert';
import { describe, it } from 'node:test';
import { CameraKinematics, FocusFlowPlayer } from '../src/index.js';

function createMockElement(id = '', tagName = 'div') {
  const classes = new Set();
  const attributes = new Map();
  const children = [];
  const styleObj = {};
  const namedDescendants = new Map();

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
    },
    setAttribute: (name, val) => attributes.set(name, String(val)),
    getAttribute: (name) => attributes.get(name) ?? null,
    removeAttribute: (name) => attributes.delete(name),
    appendChild: (child) => {
      children.push(child);
      return child;
    },
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (selector) => {
      if (!namedDescendants.has(selector)) {
        namedDescendants.set(selector, createMockElement(selector));
      }
      return namedDescendants.get(selector);
    },
    querySelectorAll: () => [],
    children,
    set innerHTML(_val) {},
    get innerHTML() {
      return '';
    },
    get offsetWidth() {
      return 100;
    },
    get offsetHeight() {
      return 100;
    },
    get clientWidth() {
      return 1920;
    },
    get clientHeight() {
      return 1080;
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 100, height: 100 }),
    decode: async () => {},
  };
}

function setupMockDomEnvironment() {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;

  globalThis.document = {
    createElement: (tag) => createMockElement('', tag),
    createElementNS: (_ns, tag) => createMockElement('', tag),
    querySelector: () => createMockElement(),
    querySelectorAll: () => [],
    documentElement: { lang: 'zh-CN' },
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

async function testWCurveActivationAndOverrides() {
  const farA = { zoom: 2.0, x: -24, y: 0 };
  const farB = { zoom: 2.0, x: 24, y: 0 }; // normDist = 0.48 > 0.35
  const nearB = { zoom: 2.0, x: -10, y: 0 }; // normDist = 0.14 <= 0.35

  // 1. Legacy classic profile stays linear even on long jumps unless forced parabolic
  assert.strictEqual(
    CameraKinematics.shouldUseWCurve(farA, farB, { motionProfile: 'classic' }),
    false,
  );
  assert.strictEqual(
    CameraKinematics.shouldUseWCurve(farA, farB, {}),
    false,
  );

  // 2. Smooth & cinematic activate W-Curve when normDist > 0.35
  assert.strictEqual(
    CameraKinematics.shouldUseWCurve(farA, farB, { motionProfile: 'smooth' }),
    true,
  );
  assert.strictEqual(
    CameraKinematics.shouldUseWCurve(farA, nearB, { motionProfile: 'smooth' }),
    false,
  );

  // 3. Per-scene transitionCurve overrides work in both directions
  assert.strictEqual(
    CameraKinematics.shouldUseWCurve(farA, { ...farB, transitionCurve: 'linear' }, { motionProfile: 'smooth' }),
    false,
  );
  assert.strictEqual(
    CameraKinematics.shouldUseWCurve(farA, { ...nearB, transitionCurve: 'parabolic' }, { motionProfile: 'classic' }),
    true,
  );

  // 4. Adaptive duration model scales cleanly in [0.6s, 2.0s] when omitted, preserves explicit duration
  const autoDur = CameraKinematics.resolveTransitionDurationSec(farA, farB, { motionProfile: 'smooth' });
  assert.ok(autoDur >= 0.6 && autoDur <= 2.0, `Expected adaptive duration in [0.6, 2.0], got ${autoDur}`);
  assert.strictEqual(
    CameraKinematics.resolveTransitionDurationSec(farA, { ...farB, duration: 0.9 }, { motionProfile: 'smooth' }),
    0.9,
  );
}

async function testWCurveMathPhasesZeroRollAndMonotonicPan() {
  const fromCam = { zoom: 2.2, x: -24, y: -12 };
  const toCam = { zoom: 2.0, x: 24, y: 12 };

  const start = CameraKinematics.interpolate(fromCam, toCam, 0, { motionProfile: 'smooth' });
  const liftEnd = CameraKinematics.interpolate(fromCam, toCam, 0.3, { motionProfile: 'smooth' });
  const mid = CameraKinematics.interpolate(fromCam, toCam, 0.5, { motionProfile: 'smooth' });
  const glideEnd = CameraKinematics.interpolate(fromCam, toCam, 0.7, { motionProfile: 'smooth' });
  const end = CameraKinematics.interpolate(fromCam, toCam, 1.0, { motionProfile: 'smooth' });

  // Exact endpoints & zero roll everywhere
  assert.strictEqual(start.zoom, 2.2);
  assert.strictEqual(start.x, -24);
  assert.strictEqual(end.zoom, 2.0);
  assert.strictEqual(end.x, 24);
  assert.strictEqual(start.vignetteOpacity, 0);
  assert.strictEqual(end.vignetteOpacity, 0);

  for (const state of [start, liftEnd, mid, glideEnd, end]) {
    assert.strictEqual(state.curve, 'parabolic');
    assert.strictEqual(state.roll, 0, 'Roll velocity/angle must remain strictly 0');
  }

  // Parabolic dip: mid-flight holds zoomApex strictly lower than min(fromZoom, toZoom) and >= 1.0
  assert.ok(mid.zoom >= 1.0 && mid.zoom < 1.8, `Expected parabolic dip zoom in [1.0, 1.8), got ${mid.zoom}`);
  assert.ok(Math.abs(liftEnd.zoom - mid.zoom) < 1e-9 && Math.abs(glideEnd.zoom - mid.zoom) < 1e-9);

  // Visual anchor dimming peaks <= 0.15 mid-flight
  assert.ok(mid.vignetteOpacity > 0 && mid.vignetteOpacity <= 0.15);

  // Pan is strictly monotonic and puts majority of travel in 30%..70% glide stage
  let prevPan = -1;
  for (let i = 0; i <= 20; i++) {
    const p = CameraKinematics.evaluateWCurvePan(i / 20);
    assert.ok(p >= prevPan, `Pan must be monotonic at step ${i}: ${p} < ${prevPan}`);
    prevPan = p;
  }
  assert.ok(
    Math.abs(CameraKinematics.evaluateWCurvePan(0.3) - 0.18) < 1e-6,
    'Lift-off covers first 18% of pan before glide',
  );
  assert.ok(
    Math.abs(CameraKinematics.evaluateWCurvePan(0.7) - 0.82) < 1e-6,
    'Touchdown takes final 18% after 64% glide travel',
  );
}

async function testPlayerSeekToDeterminismAndCalloutParity() {
  const restoreDom = setupMockDomEnvironment();

  try {
    const dsl = {
      schemaVersion: '1.0.0',
      meta: {
        title: 'W-Curve SeekTo Parity Test',
        viewport: { width: 5120, height: 2880, aspectRatio: '16:9' },
        motionProfile: 'smooth',
      },
      asset: { url: 'https://assets.focusflow.io/mock/base.png' },
      elements: {
        boxes: [
          { id: 'b1', type: 'rect', x: 500, y: 1000, width: 400, height: 200 },
          { id: 'b2', type: 'rect', x: 4000, y: 1000, width: 400, height: 200 },
        ],
        paths: [],
        dots: [],
        images: [],
      },
      scenes: [
        {
          id: 's1',
          title: 'Left Cluster',
          duration: 3000,
          camera: { zoom: 2.2, x: -24, y: 0, duration: 1.0 },
          activeElements: { boxes: ['b1'] },
        },
        {
          id: 's2',
          title: 'Right Cluster',
          duration: 3000,
          camera: { zoom: 2.2, x: 24, y: 0, duration: 1.0 },
          activeElements: { boxes: ['b2'] },
        },
      ],
    };

    const container = createMockElement('wcurve-player');
    const player = new FocusFlowPlayer({ container, dsl, autoplay: false });

    // Seek mid-flight at Scene 1 + 500ms (progress = 0.5) twice and compare determinism
    player.seekTo(3500);
    const firstMidTransform = player.wrapEl.style.transform;
    const firstMidZoomVar = player.wrapEl.style.getPropertyValue('--ff-camera-zoom');
    const firstDimVar = player.wrapEl.style.getPropertyValue('--ff-wcurve-dim');
    const firstCamState = player.camera.getCurrentCamera();

    // Seek backward then re-seek exact timestamp
    player.seekTo(0);
    player.seekTo(3500);
    assert.strictEqual(player.wrapEl.style.transform, firstMidTransform);
    assert.strictEqual(player.wrapEl.style.getPropertyValue('--ff-camera-zoom'), firstMidZoomVar);
    assert.strictEqual(player.wrapEl.style.getPropertyValue('--ff-wcurve-dim'), firstDimVar);

    // Mid-flight must zoom out below 2.2 and have zero rotate() in transform
    assert.ok(firstCamState.zoom >= 1.0 && firstCamState.zoom < 1.8);
    assert.ok(!firstMidTransform.includes('rotate'));
    assert.strictEqual(Number(firstMidZoomVar).toFixed(3), firstCamState.zoom.toFixed(3));
    assert.strictEqual(firstDimVar, '0.150');

    // Landing at Scene 1 + 1200ms restores exact target zoom and 0 dimming
    player.seekTo(4200);
    assert.strictEqual(player.wrapEl.style.getPropertyValue('--ff-wcurve-dim'), '0.000');
    assert.strictEqual(player.camera.getCurrentCamera().zoom, 2.2);

    player.destroy();
  } finally {
    restoreDom();
  }
}

describe('Parabolic W-Curve Camera Kinematics (ISS-15-B)', () => {
  it('activates W-Curve on normDist > 0.35 under smooth/cinematic and honors classic/linear overrides', async () => {
    await testWCurveActivationAndOverrides();
  });

  it('produces C1 monotonic 3-stage lift-off/glide/touchdown curves with zero roll', async () => {
    await testWCurveMathPhasesZeroRollAndMonotonicPan();
  });

  it('guarantees deterministic seekTo(timeMs) state and Z=0 zoom parity in FocusFlowPlayer', async () => {
    await testPlayerSeekToDeterminismAndCalloutParity();
  });
});
