import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  CameraKinematics,
  FocusFlowPlayer,
  computeCalloutParallaxOffset,
  resolveCinematic3DConfig,
} from '../src/index.js';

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

async function testCinematicConfigAndCalloutParallaxContract() {
  assert.strictEqual(resolveCinematic3DConfig(undefined).enabled, false);
  assert.strictEqual(resolveCinematic3DConfig({ motionProfile: 'classic' }).enabled, false);
  assert.strictEqual(resolveCinematic3DConfig({ motionProfile: 'smooth' }).enabled, false);
  assert.strictEqual(resolveCinematic3DConfig({ motionProfile: 'cinematic' }).enabled, true);

  const customCfg = resolveCinematic3DConfig(
    { motionProfile: 'cinematic', cinematic3D: { enabled: true, maxTiltAngle: 4.0, parallaxStrength: 1.2 } },
    { maxTiltAngle: 3.0, parallaxStrength: 0.75 },
  );
  assert.strictEqual(customCfg.enabled, true);
  assert.strictEqual(customCfg.maxTiltAngle, 3.0);
  assert.strictEqual(customCfg.parallaxStrength, 0.75);

  const disabledScene = resolveCinematic3DConfig({ motionProfile: 'cinematic' }, { cinematic3D: false });
  assert.strictEqual(disabledScene.enabled, false);

  // Static dwell Callout parallax MUST be strictly { 0, 0, 0 } for 1:1 WYSIWYG parity
  assert.deepStrictEqual(computeCalloutParallaxOffset(30, 10, 0, 1.0), { x: 0, y: 0, z: 0 });
  assert.deepStrictEqual(computeCalloutParallaxOffset(30, 10, 0.8, 0), { x: 0, y: 0, z: 0 });

  const activeLead = computeCalloutParallaxOffset(30, -10, 1.0, 1.0);
  assert.strictEqual(activeLead.z, 60);
  assert.ok(activeLead.x < 0 && activeLead.y > 0);
}

async function testGimbalAnglesDofAndCriticallyDampedLeveling() {
  const fromCam = { zoom: 1.2, x: -25, y: 10 };
  const toCam = { zoom: 2.6, x: 25, y: -12 };
  const opts = { motionProfile: 'cinematic' };

  const t0 = CameraKinematics.interpolate(fromCam, toCam, 0, opts);
  const tMid = CameraKinematics.interpolate(fromCam, toCam, 0.4, opts);
  const tTail = CameraKinematics.interpolate(fromCam, toCam, 0.85, opts);
  const t1 = CameraKinematics.interpolate(fromCam, toCam, 1.0, opts);

  // At rest (t=0, t=1): zero tilt, zero blur, zero callout parallax, zero sheen
  for (const rest of [t0, t1]) {
    assert.strictEqual(rest.pitch, 0);
    assert.strictEqual(rest.yaw, 0);
    assert.strictEqual(rest.roll, 0);
    assert.strictEqual(rest.dofBlurPx, 0);
    assert.strictEqual(rest.calloutParallaxX, 0);
    assert.strictEqual(rest.calloutParallaxY, 0);
    assert.strictEqual(rest.calloutParallaxZ, 0);
    assert.strictEqual(rest.sheenOpacity, 0);
  }

  // Mid-flight (t=0.4): clamped pitch/yaw/roll, DoF <= 3px, Z-parallax active, sheen active
  assert.strictEqual(tMid.cinematic3D, true);
  assert.ok(Math.abs(tMid.pitch) > 0 && Math.abs(tMid.pitch) <= 4.5, `Expected |pitch| in (0, 4.5], got ${tMid.pitch}`);
  assert.ok(Math.abs(tMid.roll) > 0 && Math.abs(tMid.roll) <= 3.0, `Expected |roll| in (0, 3.0], got ${tMid.roll}`);
  assert.ok(Math.abs(tMid.yaw) > 0 && Math.abs(tMid.yaw) <= 3.0, `Expected |yaw| in (0, 3.0], got ${tMid.yaw}`);
  assert.ok(tMid.dofBlurPx > 0 && tMid.dofBlurPx <= 3.0, `Expected DoF blur in (0, 3.0], got ${tMid.dofBlurPx}`);
  assert.ok(tMid.calloutParallaxZ > 0 && tMid.calloutParallaxZ <= 60);
  assert.ok(tMid.sheenOpacity > 0);

  // Pull Focus finishes before landing (t=0.85 has blur=0) and spring tail decays toward 0
  assert.strictEqual(tTail.dofBlurPx, 0, 'Pull Focus must snap sharp before touchdown');
  assert.ok(Math.abs(tTail.roll) < Math.abs(tMid.roll), 'Critically damped tail must decay toward 0');
  assert.ok(Math.abs(tTail.pitch) < Math.abs(tMid.pitch));
}

async function testPlayerSeekToCompositorLayersAndPerSceneOverride() {
  const restoreDom = setupMockDomEnvironment();

  try {
    const dsl = {
      schemaVersion: '1.0.0',
      meta: {
        title: '2.5D Compositor Parity Test',
        viewport: { width: 5120, height: 2880, aspectRatio: '16:9' },
        motionProfile: 'cinematic',
        cinematic3D: { enabled: true, maxTiltAngle: 4.5, parallaxStrength: 1.0 },
      },
      asset: { url: 'https://assets.focusflow.io/mock/base.png' },
      elements: {
        boxes: [
          { id: 'b1', type: 'rect', x: 400, y: 800, width: 320, height: 180 },
          { id: 'b2', type: 'rect', x: 3800, y: 1400, width: 320, height: 180 },
        ],
        paths: [],
        dots: [],
        images: [],
      },
      scenes: [
        {
          id: 's1',
          title: 'Overview Left',
          duration: 3000,
          camera: { zoom: 1.3, x: -20, y: 0, duration: 1.0 },
          activeElements: { boxes: ['b1'] },
        },
        {
          id: 's2',
          title: 'Detail Right 2.5D',
          duration: 3000,
          camera: { zoom: 2.4, x: 24, y: -8, duration: 1.0 },
          activeElements: { boxes: ['b2'] },
        },
        {
          id: 's3',
          title: 'Flat Override Scene',
          duration: 3000,
          cinematic3D: false,
          camera: { zoom: 1.5, x: 0, y: 0, duration: 1.0 },
          activeElements: { boxes: ['b1'] },
        },
      ],
    };

    const container = createMockElement('cinematic-player');
    const player = new FocusFlowPlayer({ container, dsl, autoplay: false });

    assert.strictEqual(player.viewportEl.getAttribute('data-cinematic-3d'), 'true');
    assert.ok(player.sheenEl, 'Specular sheen overlay element must be mounted');

    // Mid-flight Scene 1 (t=3400ms -> progress = 0.4)
    player.seekTo(3400);
    const midTransform = player.wrapEl.style.transform;
    const midFilter = player.wrapEl.style.filter;
    const midCalloutZ = player.calloutLayerEl.style.getPropertyValue('--ff-callout-parallax-z');
    const midBgShift = player.backdropLayerEl.style.getPropertyValue('--ff-bg-parallax-x');

    assert.ok(midTransform.includes('rotateX(') && midTransform.includes('rotateY(') && midTransform.includes('rotateZ('));
    assert.ok(midFilter.startsWith('blur('));
    assert.notStrictEqual(midCalloutZ, '0px');
    assert.notStrictEqual(midBgShift, '0px');
    assert.ok(Number(player.sheenEl.style.opacity) > 0);

    // Deterministic re-seek to exact timestamp yields identical output
    player.seekTo(0);
    player.seekTo(3400);
    assert.strictEqual(player.wrapEl.style.transform, midTransform);
    assert.strictEqual(player.wrapEl.style.filter, midFilter);

    // Static dwell after landing (t=4200ms -> localOffset=1200ms >= 1000ms) returns completely flat & sharp
    player.seekTo(4200);
    assert.ok(!player.wrapEl.style.transform.includes('rotate'));
    assert.strictEqual(player.wrapEl.style.filter, 'none');
    assert.strictEqual(player.calloutLayerEl.style.getPropertyValue('--ff-callout-parallax-z'), '0px');
    assert.strictEqual(player.sheenEl.style.opacity, '0');

    // Per-scene cinematic3D=false override disables 3D mid-flight for Scene 2
    player.seekTo(6400);
    assert.strictEqual(player.viewportEl.getAttribute('data-cinematic-3d'), 'false');
    assert.ok(!player.wrapEl.style.transform.includes('rotate'));
    assert.strictEqual(player.wrapEl.style.filter, 'none');

    player.destroy();
  } finally {
    restoreDom();
  }
}

async function testDrillDownTargetOffsetPitchYawTilt() {
  // 1. Direct mathematical formula validation at 1920x1080 with active target box offset (+600px X, +300px Y from center)
  const overviewCam = { zoom: 1.0, x: 0, y: 0 };
  const closeupCam = { zoom: 2.0, x: 25, y: 20 };
  const targetBox = { id: 'svc-pay', x: 1460, y: 740, width: 200, height: 200 }; // center = (1560, 840) -> dx=+600, dy=+300
  const tilt = CameraKinematics.computeDrillDownTilt(overviewCam, closeupCam, {
    baseWidth: 1920,
    baseHeight: 1080,
    scene: { activeElements: { boxes: ['svc-pay'] } },
    elementBoxes: [targetBox],
  });
  assert.strictEqual(tilt.active, true);
  assert.strictEqual(tilt.pitch, 1.5); // 300 * 0.005 = 1.5deg <= 4.5deg
  assert.strictEqual(tilt.yaw, 1.8); // 600 * 0.003 = 1.8deg <= 3.0deg

  // 2. Clamping extremes within [-4.5, 4.5] and [-3, 3]
  const extremeBox = { id: 'svc-edge', x: 4800, y: 2700, width: 200, height: 150 };
  const clampedTilt = CameraKinematics.computeDrillDownTilt(overviewCam, closeupCam, {
    baseWidth: 5120,
    baseHeight: 2880,
    scene: { activeElements: { boxes: ['svc-edge'] } },
    elementBoxes: [extremeBox],
  });
  assert.strictEqual(clampedTilt.active, true);
  assert.ok(clampedTilt.pitch >= -4.5 && clampedTilt.pitch <= 4.5);
  assert.ok(clampedTilt.yaw >= -3.0 && clampedTilt.yaw <= 3.0);

  // 3. Inactive when target zoom < 1.5 or zooming out
  assert.strictEqual(
    CameraKinematics.computeDrillDownTilt(overviewCam, { zoom: 1.3, x: 20, y: 15 }, { baseWidth: 1920, baseHeight: 1080 }).active,
    false,
  );
  assert.strictEqual(
    CameraKinematics.computeDrillDownTilt({ zoom: 2.2, x: 0, y: 0 }, { zoom: 1.6, x: 20, y: 15 }, { baseWidth: 1920, baseHeight: 1080 }).active,
    false,
  );

  // 4. Deterministic Player seekTo() parity using scene.activeElements.boxes offset
  const restoreDom = setupMockDomEnvironment();
  try {
    const dsl = {
      schemaVersion: '1.0.0',
      meta: {
        title: 'DrillDown Pitch/Yaw Parity',
        viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
        motionProfile: 'cinematic',
      },
      asset: { url: 'https://assets.focusflow.io/mock/base.png' },
      elements: {
        boxes: [
          { id: 'svc-pay', type: 'rect', x: 1460, y: 740, width: 200, height: 200 },
        ],
        paths: [],
        dots: [],
        images: [],
      },
      scenes: [
        { id: 's0', title: 'Global Overview', duration: 2000, camera: { zoom: 1.0, x: 0, y: 0, duration: 0.8 }, activeElements: { boxes: [] } },
        { id: 's1', title: 'Drilldown Node', duration: 2000, camera: { zoom: 2.0, x: 25, y: 20, duration: 1.0 }, activeElements: { boxes: ['svc-pay'] } },
      ],
    };

    const player = new FocusFlowPlayer({ container: createMockElement('drill-player'), dsl, autoplay: false });
    player.seekTo(2400); // 40% into drilldown scene
    const midTransform = player.wrapEl.style.transform;
    assert.ok(midTransform.includes('rotateX(1.500deg)'));
    assert.ok(midTransform.includes('rotateY(1.800deg)'));

    // Re-seek produces identical deterministic transform, landing returns to 0deg
    player.seekTo(0);
    player.seekTo(2400);
    assert.strictEqual(player.wrapEl.style.transform, midTransform);
    player.seekTo(3100);
    assert.ok(!player.wrapEl.style.transform.includes('rotate'));
    player.destroy();
  } finally {
    restoreDom();
  }
}

describe('Restrained 2.5D Gimbal, Z-Parallax & GPU Compositor (ISS-15-D)', () => {
  it('resolves cinematic3D meta/scene config and strict static dwell zero callout parallax', async () => {
    await testCinematicConfigAndCalloutParallaxContract();
  });

  it('computes clamped Roll/Pitch/Yaw, DoF <= 3px Pull Focus, and critically damped leveling', async () => {
    await testGimbalAnglesDofAndCriticallyDampedLeveling();
  });

  it('synchronizes deterministic GPU compositor layers across seekTo(timeMs) and per-scene overrides', async () => {
    await testPlayerSeekToCompositorLayersAndPerSceneOverride();
  });

  it('computes target-offset drill-down Pitch/Yaw tilt (ISS-16-B) and levels to 0deg at dwell', async () => {
    await testDrillDownTargetOffsetPitchYawTilt();
  });
});
