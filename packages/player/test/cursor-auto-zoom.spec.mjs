import assert from 'node:assert';
import { describe, it } from 'node:test';
import { CameraKinematics } from '../src/index.js';

async function testCursorLookAtTargetResolution() {
  const boxes = [
    { id: 'box-auth', x: 1400, y: 700, width: 300, height: 180 },
  ];

  // 1. High-speed sweep without dwell -> falls back to overview 1.0x
  const sweepTarget = CameraKinematics.resolveCursorLookAtTarget(
    { canvasX: 1500, canvasY: 780, velocityPxPerSec: 1200, dwellMs: 80, isPointerDown: false },
    boxes,
    1920,
    1080,
  );
  assert.strictEqual(sweepTarget.zoom, 1.0);
  assert.strictEqual(sweepTarget.x, 0);
  assert.strictEqual(sweepTarget.y, 0);

  // 2. Dwell > 400ms over Box -> snaps toward Box center with zoom in [1.0, 1.5]
  const dwellBoxTarget = CameraKinematics.resolveCursorLookAtTarget(
    { canvasX: 1450, canvasY: 740, velocityPxPerSec: 40, dwellMs: 480, isPointerDown: false },
    boxes,
    1920,
    1080,
  );
  assert.ok(dwellBoxTarget.zoom > 1.0 && dwellBoxTarget.zoom <= 1.5);
  assert.strictEqual(dwellBoxTarget.targetBoxId, 'box-auth');
  assert.ok(dwellBoxTarget.x > 0 && dwellBoxTarget.y > 0);

  // 3. Click burst -> zooms to 1.5x clamped safely
  const clickTarget = CameraKinematics.resolveCursorLookAtTarget(
    { canvasX: 1550, canvasY: 790, velocityPxPerSec: 100, dwellMs: 120, isPointerDown: true },
    boxes,
    1920,
    1080,
  );
  assert.strictEqual(clickTarget.zoom, 1.5);

  // 4. Outside safe boundary -> returns overview 1.0x
  const outTarget = CameraKinematics.resolveCursorLookAtTarget(
    { canvasX: 2200, canvasY: 500, velocityPxPerSec: 50, dwellMs: 600, isOutside: true },
    boxes,
    1920,
    1080,
  );
  assert.strictEqual(outTarget.zoom, 1.0);
  assert.strictEqual(outTarget.x, 0);
}

async function testCriticallyDampedSpringConvergence() {
  let state = { zoom: 1.0, x: 0, y: 0, vZoom: 0, vx: 0, vy: 0 };
  const target = { zoom: 1.5, x: 18, y: 12 };

  for (let i = 0; i < 45; i++) {
    state = CameraKinematics.stepSpringCamera(state, target, 1 / 60);
    assert.ok(state.zoom >= 1.0 && state.zoom <= 1.5, `Zoom must stay clamped in [1.0, 1.5], got ${state.zoom}`);
  }

  assert.ok(Math.abs(state.zoom - 1.5) < 0.05, `Expected spring zoom near 1.5, got ${state.zoom}`);
  assert.ok(Math.abs(state.x - 18) < 1.0, `Expected spring x near 18, got ${state.x}`);
  assert.ok(Math.abs(state.y - 12) < 1.0, `Expected spring y near 12, got ${state.y}`);
}

async function testMidFlightInterruptibleRetargeting() {
  // 1. Mid-flight click retargeting preserves position & velocity continuity
  let state = { zoom: 1.0, x: 0, y: 0, vZoom: 0, vx: 0, vy: 0 };
  const targetA = { zoom: 1.45, x: -12, y: -6 };
  const targetB = { zoom: 1.45, x: 14, y: 8 };

  for (let i = 0; i < 12; i++) {
    state = CameraKinematics.stepSpringCamera(state, targetA, 1 / 60);
  }
  const midZoom = state.zoom;
  const midX = state.x;
  const midVx = state.vx;
  assert.ok(midZoom > 1.1 && midZoom < 1.45, `Expected mid-flight zoom toward A, got ${midZoom}`);
  assert.ok(midX < 0 && midVx < 0, `Expected moving left toward A before interrupt, got x=${midX}, vx=${midVx}`);

  // Immediately interrupt mid-flight toward B
  const firstStepAfterInterrupt = CameraKinematics.stepSpringCamera(state, targetB, 1 / 60);
  assert.ok(
    Math.abs(firstStepAfterInterrupt.x - midX) < 1.5,
    `Interrupt must stay position-continuous without jump (${midX} -> ${firstStepAfterInterrupt.x})`,
  );
  assert.ok(
    firstStepAfterInterrupt.vx > midVx,
    `Acceleration toward B must immediately counteract leftward velocity (${midVx} -> ${firstStepAfterInterrupt.vx})`,
  );

  state = firstStepAfterInterrupt;
  for (let i = 0; i < 90; i++) {
    state = CameraKinematics.stepSpringCamera(state, targetB, 1 / 60);
    assert.ok(state.zoom >= 1.0 && state.zoom <= 1.5, `Zoom must stay clamped during interrupt, got ${state.zoom}`);
  }
  assert.ok(Math.abs(state.x - targetB.x) < 0.25, `Expected convergence to B.x, got ${state.x}`);
  assert.ok(Math.abs(state.y - targetB.y) < 0.25, `Expected convergence to B.y, got ${state.y}`);
}

async function testCameraApplyCancelsStaleLiveTweenWithoutJump() {
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;
  const scheduled = new Map();
  const canceled = [];
  let nextId = 1;

  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    scheduled.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    canceled.push(id);
    scheduled.delete(id);
  };

  try {
    const props = new Map();
    const wrap = {
      style: {
        transition: '',
        transform: '',
        filter: '',
        setProperty: (k, v) => props.set(k, String(v)),
        getPropertyValue: (k) => props.get(k) || '',
      },
      setAttribute: () => {},
    };
    const cam = new CameraKinematics(wrap, 1920, 1080, { motionProfile: 'smooth' });
    // Seed mid-flight position via applyInterpolated (simulates live RAF frame mid-W-Curve)
    cam.apply({ zoom: 1.45, x: -20, y: -10, duration: 1.0, transitionCurve: 'parabolic' }, true);
    assert.strictEqual(scheduled.size, 1, 'Expected active parabolic live tween RAF');
    const firstRafId = Array.from(scheduled.keys())[0];

    // Simulate halfway live interpolated camera state before clicking a new target
    cam._applyInterpolatedInternal(
      { zoom: 1.0, x: 0, y: 0 },
      { zoom: 1.45, x: -20, y: -10, transitionCurve: 'parabolic' },
      0.5,
      { motionProfile: 'smooth', baseWidth: 1920, baseHeight: 1080 },
    );
    const midCamBeforeInterrupt = cam.getCurrentCamera();

    // Interrupt with a new parabolic target
    cam.apply({ zoom: 1.45, x: 22, y: 12, duration: 0.9, transitionCurve: 'parabolic' }, true);
    assert.ok(canceled.includes(firstRafId), 'Stale live tween RAF must be canceled on mid-flight click');
    const startAfterInterrupt = cam.getCurrentCamera();
    assert.ok(
      Math.abs(startAfterInterrupt.x - midCamBeforeInterrupt.x) < 0.05 &&
        Math.abs(startAfterInterrupt.y - midCamBeforeInterrupt.y) < 0.05 &&
        Math.abs(startAfterInterrupt.zoom - midCamBeforeInterrupt.zoom) < 0.01,
      `Next apply() must resume from live interrupted camera, got ${JSON.stringify(startAfterInterrupt)} vs ${JSON.stringify(midCamBeforeInterrupt)}`,
    );
    cam.destroy();
  } finally {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
  }
}

async function testEdgeClampPreventsVelocityWindup() {
  // Drive aggressively into maxZoom (1.5) and top-right clamp boundary
  let state = { zoom: 1.49, x: 16.5, y: 16.5, vZoom: 3.0, vx: 80, vy: 80 };
  const edgeTarget = { zoom: 1.5, x: 40, y: 40 };

  for (let i = 0; i < 10; i++) {
    state = CameraKinematics.stepSpringCamera(state, edgeTarget, 1 / 60, { maxZoom: 1.5 });
  }
  assert.ok(state.zoom <= 1.5, `Zoom must remain clamped at <= 1.5, got ${state.zoom}`);
  assert.ok(
    state.vZoom <= 0,
    `Positive zoom velocity must be cleared at upper zoom clamp to avoid windup, got vZoom=${state.vZoom}`,
  );
  assert.ok(
    state.vx <= 0 && state.vy <= 0,
    `Outward pan velocity must be cleared at clamp boundary to avoid windup, got vx=${state.vx}, vy=${state.vy}`,
  );
}

describe('Cursor-Driven Auto-Zoom Spring Physics (ISS-16-F)', () => {
  it('resolves dwell/click LookAt targets in [1.0, 1.5] and returns to overview on sweep or boundary exit', async () => {
    await testCursorLookAtTargetResolution();
  });

  it('converges smoothly toward LookAt targets under critically damped spring integration', async () => {
    await testCriticallyDampedSpringConvergence();
  });

  it('preserves position and velocity continuity when interrupted mid-flight toward a new target', async () => {
    await testMidFlightInterruptibleRetargeting();
  });

  it('cancels stale live tween RAF and resumes from mid-flight camera on re-click', async () => {
    await testCameraApplyCancelsStaleLiveTweenWithoutJump();
  });

  it('clears outward velocity windup when hitting zoom or viewport clamp boundaries', async () => {
    await testEdgeClampPreventsVelocityWindup();
  });
});
