import assert from 'node:assert';
import { describe, it } from 'node:test';
import { MotionAnimator } from '../src/motion/animator.js';
import { FocusFlowPlayer } from '../src/core/player.js';

/**
 * Creates a lightweight mock DOM element for Node.js unit testing
 */
function createMockElement(id = '', tagName = 'div') {
  const classes = new Set();
  const attributes = new Map();
  const children = [];
  const styleObj = {};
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
    querySelector: (selector) => {
      if (selector.includes('focusflow-progress-track')) {
        return createMockElement('track');
      }
      return createMockElement();
    },
    querySelectorAll: () => [],
    children,
    get innerHTML() {
      return '';
    },
    set innerHTML(_val) {},
    get offsetWidth() {
      return 100;
    },
    get offsetHeight() {
      return 100;
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, width: 100, height: 100 }),
    decode: async () => {},
  };

  return el;
}

/**
 * Sets up a minimal global mock environment for FocusFlowPlayer in Node.js
 */
function setupMockDomEnvironment() {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

  globalThis.document = {
    createElement: (tag) => createMockElement('', tag),
    createElementNS: (_ns, tag) => createMockElement('', tag),
    querySelector: () => createMockElement(),
    querySelectorAll: () => [],
    documentElement: { lang: 'zh-CN' },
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
    globalThis.document = originalDocument;
    globalThis.window = originalWindow;
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  };
}

/**
 * Extracted Test 1: Fullscreen Cross-Fade retention & 0s delay entry (Assertion 1)
 */
async function testFullscreenCrossFadeRetention() {
  const elementsMap = new Map();
  const calloutsMap = new Map();

  const dom1 = createMockElement('bg1', 'img');
  dom1.classList.add('active');
  dom1.style.opacity = '1';
  dom1.style.zIndex = '10';

  const dom2 = createMockElement('bg2', 'img');

  elementsMap.set('bg1', {
    id: 'bg1',
    type: 'image',
    dom: dom1,
    data: {
      id: 'bg1',
      x: 0,
      y: 0,
      width: 3840,
      height: 2160,
      style: { animation: 'cross-fade', opacity: 1 },
    },
  });

  elementsMap.set('bg2', {
    id: 'bg2',
    type: 'image',
    dom: dom2,
    data: {
      id: 'bg2',
      x: 0,
      y: 0,
      width: 3840,
      height: 2160,
      style: { animation: 'cross-fade', opacity: 1 },
    },
  });

  const animator = new MotionAnimator(elementsMap, calloutsMap, {
    viewportWidth: 3840,
    viewportHeight: 2160,
  });

  // Switch from bg1 to bg2
  animator.resetAll({
    keepImageIds: new Set(['bg2']),
    deferExitingImages: true,
    viewportWidth: 3840,
    viewportHeight: 2160,
  });

  // 1. bg1 should be held underneath at zIndex: 2
  assert.strictEqual(dom1.style.zIndex, '2', 'Exiting covered fullscreen image must sit at zIndex 2');
  assert.strictEqual(dom1.style.transition, 'none', 'Exiting covered fullscreen image must not abruptly transition to 0');
  assert.ok(animator._exitingImageIds.has('bg1'), 'bg1 must be tracked in _exitingImageIds');

  // 2. Activate bg2
  animator.activate({ images: ['bg2'] }, { animate: true, viewportWidth: 3840, viewportHeight: 2160 });

  assert.strictEqual(dom2.style.zIndex, '10', 'Incoming image must sit on top at zIndex 10 (10 + index)');
  assert.ok(dom2.classList.contains('active'), 'Incoming image must have active class');
  assert.ok(dom2.style.transition.includes('0s'), 'Cross-fade animation must have 0s delay');
  assert.ok(dom2.style.transition.includes('0.32s'), 'Cross-fade animation must have 0.32s duration');
  assert.strictEqual(dom2.style.opacity, '1', 'Target opacity must be 1');

  animator.clearAllTimers();
}

/**
 * Extracted Test 2: Local overlay instant fadeout zero ghosting (Assertion 2)
 */
async function testLocalOverlayInstantFadeoutZeroGhosting() {
  const elementsMap = new Map();
  const calloutsMap = new Map();

  const domLeft = createMockElement('img-left', 'img');
  domLeft.classList.add('active');
  domLeft.style.opacity = '1';

  const domRight = createMockElement('img-right', 'img');

  // Left thumbnail (x: 100) vs Right thumbnail (x: 1200) -> Not overlapping!
  elementsMap.set('img-left', {
    id: 'img-left',
    type: 'image',
    dom: domLeft,
    data: {
      id: 'img-left',
      x: 100,
      y: 100,
      width: 400,
      height: 300,
      style: { animation: 'zoom-fade' },
    },
  });

  elementsMap.set('img-right', {
    id: 'img-right',
    type: 'image',
    dom: domRight,
    data: {
      id: 'img-right',
      x: 1200,
      y: 100,
      width: 400,
      height: 300,
      style: { animation: 'zoom-fade' },
    },
  });

  const animator = new MotionAnimator(elementsMap, calloutsMap, {
    viewportWidth: 1920,
    viewportHeight: 1080,
  });

  // Switch from img-left to img-right
  animator.resetAll({
    keepImageIds: new Set(['img-right']),
    deferExitingImages: true,
    viewportWidth: 1920,
    viewportHeight: 1080,
  });

  // Since img-right does NOT cover img-left, img-left must immediately fade out
  assert.ok(domLeft.style.transition.includes('0.28s'), 'Uncovered local image must start 0.28s smooth fade-out immediately');
  assert.strictEqual(domLeft.style.opacity, '0', 'Uncovered local image must be immediately transitioning to opacity 0');
  assert.strictEqual(domLeft.classList.contains('active'), false, 'Active class must be immediately removed to prevent 750ms ghosting');
  assert.strictEqual(animator._exitingImageIds.has('img-left'), false, 'Uncovered local image must NOT be placed in long-hold exit queue');

  animator.clearAllTimers();
}

/**
 * Extracted Test 3: Multi-image stagger delay and preserved zIndex ordering (Assertion 3)
 */
async function testMultiImageStaggerAndZIndexOrdering() {
  const elementsMap = new Map();
  const calloutsMap = new Map();

  const domA = createMockElement('imgA', 'img');
  const domB = createMockElement('imgB', 'img');
  const domC = createMockElement('imgC', 'img');

  elementsMap.set('imgA', {
    id: 'imgA',
    type: 'image',
    dom: domA,
    data: { id: 'imgA', x: 100, y: 100, width: 300, height: 200, style: { animation: 'zoom-fade' } },
  });
  elementsMap.set('imgB', {
    id: 'imgB',
    type: 'image',
    dom: domB,
    data: { id: 'imgB', x: 450, y: 100, width: 300, height: 200, style: { animation: 'zoom-fade' } },
  });
  elementsMap.set('imgC', {
    id: 'imgC',
    type: 'image',
    dom: domC,
    data: { id: 'imgC', x: 800, y: 100, width: 300, height: 200, style: { animation: 'zoom-fade' } },
  });

  const animator = new MotionAnimator(elementsMap, calloutsMap, {
    viewportWidth: 1920,
    viewportHeight: 1080,
  });

  animator.activate({ images: ['imgA', 'imgB', 'imgC'] }, { animate: true });

  // Staggered delays: 0.25s, 0.40s, 0.55s
  assert.ok(domA.style.transition.includes('0.25s'), 'First local image must have 0.25s delay');
  assert.ok(domB.style.transition.includes('0.4s'), 'Second local image must have 0.4s delay');
  assert.ok(domC.style.transition.includes('0.55s'), 'Third local image must have 0.55s delay');

  // Base zIndex ordering: 10, 11, 12
  assert.strictEqual(domA.style.zIndex, '10', 'First image zIndex is 10');
  assert.strictEqual(domB.style.zIndex, '11', 'Second image zIndex is 11');
  assert.strictEqual(domC.style.zIndex, '12', 'Third image zIndex is 12');

  // Next scene: imgC is kept across scenes and placed after a new background
  const domBgNew = createMockElement('bgNew', 'img');
  elementsMap.set('bgNew', {
    id: 'bgNew',
    type: 'image',
    dom: domBgNew,
    data: { id: 'bgNew', x: 0, y: 0, width: 1920, height: 1080, style: { animation: 'cross-fade' } },
  });

  animator.resetAll({ keepImageIds: new Set(['bgNew', 'imgC']), deferExitingImages: true });
  animator.activate({ images: ['bgNew', 'imgC'] }, { animate: true });

  assert.strictEqual(domBgNew.style.zIndex, '10', 'New background zIndex is 10');
  assert.strictEqual(domC.style.zIndex, '11', 'Kept image must be assigned dynamic zIndex 11 (greater than background)');
  assert.strictEqual(domC.style.transition, 'none', 'Kept image must maintain transition: none without flicker');

  animator.clearAllTimers();
}

/**
 * Extracted Test 4: Rapid scene switching single-generation exit queue (Assertion 4)
 */
async function testRapidSceneSwitchingSingleGenerationExit() {
  const elementsMap = new Map();
  const calloutsMap = new Map();

  const domS1 = createMockElement('s1-img', 'img');
  domS1.classList.add('active');
  domS1.style.opacity = '1';

  const domS2 = createMockElement('s2-img', 'img');
  const domS3 = createMockElement('s3-img', 'img');

  elementsMap.set('s1-img', {
    id: 's1-img',
    type: 'image',
    dom: domS1,
    data: { id: 's1-img', x: 0, y: 0, width: 3840, height: 2160, style: { animation: 'cross-fade' } },
  });
  elementsMap.set('s2-img', {
    id: 's2-img',
    type: 'image',
    dom: domS2,
    data: { id: 's2-img', x: 0, y: 0, width: 3840, height: 2160, style: { animation: 'cross-fade' } },
  });
  elementsMap.set('s3-img', {
    id: 's3-img',
    type: 'image',
    dom: domS3,
    data: { id: 's3-img', x: 0, y: 0, width: 3840, height: 2160, style: { animation: 'cross-fade' } },
  });

  const animator = new MotionAnimator(elementsMap, calloutsMap, {
    viewportWidth: 3840,
    viewportHeight: 2160,
  });

  // S1 -> S2: S1 is held in exit queue
  animator.resetAll({ keepImageIds: new Set(['s2-img']), deferExitingImages: true });
  animator.activate({ images: ['s2-img'] }, { animate: true });
  assert.ok(animator._exitingImageIds.has('s1-img'), 'S1 must be in exit queue after S1->S2');

  // Immediately (< 100ms) trigger S2 -> S3 before S1 exit timer expires
  animator.resetAll({ keepImageIds: new Set(['s3-img']), deferExitingImages: true });

  // S1 must be terminated immediately!
  assert.strictEqual(domS1.style.opacity, '0', 'Grandparent S1 image must be immediately hidden upon rapid switch');
  assert.strictEqual(domS1.style.zIndex, '', 'S1 zIndex must be cleared');
  assert.strictEqual(domS1.classList.contains('active'), false, 'S1 active class must be removed');
  assert.strictEqual(animator._exitingImageIds.has('s1-img'), false, 'S1 must be evicted from _exitingImageIds');

  // S2 should now be the only recent exiting image
  assert.ok(animator._exitingImageIds.has('s2-img'), 'Parent S2 image should now be the only exiting backdrop');

  animator.clearAllTimers();
}

/**
 * Extracted Test 5: Sliding window on-demand predecoding across 20 scenes (Assertion 5)
 */
async function testSlidingWindowPredecoding20Scenes() {
  const restoreDom = setupMockDomEnvironment();

  try {
    const totalScenes = 20;
    const images = [];
    const scenes = [];

    for (let i = 0; i < totalScenes; i++) {
      const id = `img-scene-${i}`;
      images.push({
        id,
        url: `https://assets.focusflow.io/mock/slide-${i}.png`,
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
      });
      scenes.push({
        id: `scene-${i}`,
        title: `Scene ${i}`,
        camera: { x: 0, y: 0, zoom: 1.0, duration: 1.0 },
        activeElements: {
          boxes: [],
          paths: [],
          dots: [],
          images: [id],
          callouts: [],
        },
      });
    }

    const testDsl = {
      schemaVersion: '1.0.0',
      meta: {
        title: '20-Scene Long Project',
        viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
        theme: { mode: 'dark', bg: '#0b0f19', accent: '#3b82f6' },
      },
      asset: { url: 'https://assets.focusflow.io/mock/base.png' },
      elements: { boxes: [], paths: [], dots: [], images },
      scenes,
    };

    const container = createMockElement('player-container');
    const player = new FocusFlowPlayer({ container, dsl: testDsl, autoplay: false, disableCamera: true });

    // 1. Initial render at Scene 0: only [0, 1, 2] should be predecoded
    assert.strictEqual(player._decodedImageIds.has('img-scene-0'), true, 'img-scene-0 must be decoded in initial window');
    assert.strictEqual(player._decodedImageIds.has('img-scene-1'), true, 'img-scene-1 must be decoded in initial window');
    assert.strictEqual(player._decodedImageIds.has('img-scene-2'), true, 'img-scene-2 must be decoded in initial window');
    assert.strictEqual(player._decodedImageIds.has('img-scene-3'), false, 'img-scene-3 must NOT be decoded yet');
    assert.strictEqual(player._decodedImageIds.has('img-scene-19'), false, 'img-scene-19 must NOT be decoded yet');

    // 2. Advance to Scene 10: window [10, 11, 12] should be decoded on demand
    player.applyScene(10, testDsl.scenes[10], false);
    assert.strictEqual(player._decodedImageIds.has('img-scene-10'), true, 'img-scene-10 must be decoded upon reaching window');
    assert.strictEqual(player._decodedImageIds.has('img-scene-11'), true, 'img-scene-11 must be decoded upon reaching window');
    assert.strictEqual(player._decodedImageIds.has('img-scene-12'), true, 'img-scene-12 must be decoded upon reaching window');
    assert.strictEqual(player._decodedImageIds.has('img-scene-19'), false, 'img-scene-19 must still NOT be decoded');

    player.destroy();
  } finally {
    restoreDom();
  }
}

/**
 * Extracted Test 6: Zero lifecycle timer and state leakage (Assertion 6)
 */
async function testLifecycleZeroTimerLeakage() {
  const restoreDom = setupMockDomEnvironment();

  try {
    const testDsl = {
      schemaVersion: '1.0.0',
      meta: {
        title: 'Lifecycle Leak Test',
        viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
      },
      asset: { url: 'https://assets.focusflow.io/mock/base.png' },
      elements: {
        boxes: [],
        paths: [],
        dots: [],
        images: [
          { id: 'img-1', url: 'https://assets.focusflow.io/mock/1.png', x: 0, y: 0, width: 1920, height: 1080, style: { animation: 'cross-fade' } },
          { id: 'img-2', url: 'https://assets.focusflow.io/mock/2.png', x: 0, y: 0, width: 1920, height: 1080, style: { animation: 'cross-fade' } },
        ],
      },
      scenes: [
        { id: 's1', title: 'S1', camera: { x: 0, y: 0, zoom: 1.0 }, activeElements: { images: ['img-1'] } },
        { id: 's2', title: 'S2', camera: { x: 0, y: 0, zoom: 1.0 }, activeElements: { images: ['img-2'] } },
      ],
    };

    const container = createMockElement('player-container');
    const player = new FocusFlowPlayer({ container, dsl: testDsl, autoplay: false, disableCamera: true });

    // Transition from S1 to S2 with exit timers active
    player.applyScene(0, testDsl.scenes[0], false);
    player.applyScene(1, testDsl.scenes[1], true);

    assert.ok(player.animator._imageExitTimers.size > 0 || player.animator._exitingImageIds.size > 0, 'Exit timers must be registered during transition');

    // Destroy player
    player.destroy();

    assert.strictEqual(player.animator._imageExitTimers.size, 0, '_imageExitTimers must be 0 after destroy()');
    assert.strictEqual(player.animator._boxTimers.size, 0, '_boxTimers must be 0 after destroy()');
    assert.strictEqual(player.animator._exitingImageIds.size, 0, '_exitingImageIds must be 0 after destroy()');
    assert.strictEqual(player.animator._keptImageIds.size, 0, '_keptImageIds must be 0 after destroy()');
    assert.strictEqual(player._decodedImageIds.size, 0, '_decodedImageIds must be 0 after destroy()');
  } finally {
    restoreDom();
  }
}

/**
 * Extracted Test 7: Deterministic offline Cross-Fade interpolation in seekTo() (Assertion 7 / XFADE-05)
 */
async function testSeekToCrossFadeInterpolation() {
  const restoreDom = setupMockDomEnvironment();

  try {
    const testDsl = {
      schemaVersion: '1.0.0',
      meta: {
        title: 'SeekTo Interpolation Test',
        viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
      },
      asset: { url: 'https://assets.focusflow.io/mock/base.png' },
      elements: {
        boxes: [],
        paths: [],
        dots: [],
        images: [
          { id: 'bg1', url: 'https://assets.focusflow.io/mock/bg1.png', x: 0, y: 0, width: 1920, height: 1080, style: { animation: 'cross-fade' } },
          { id: 'bg2', url: 'https://assets.focusflow.io/mock/bg2.png', x: 0, y: 0, width: 1920, height: 1080, style: { animation: 'cross-fade' } },
        ],
      },
      scenes: [
        { id: 's1', title: 'S1', duration: 4000, camera: { x: 0, y: 0, zoom: 1.0, duration: 1.0 }, activeElements: { images: ['bg1'] } },
        { id: 's2', title: 'S2', duration: 4000, camera: { x: 0, y: 0, zoom: 1.0, duration: 1.0 }, activeElements: { images: ['bg2'] } },
      ],
    };

    const container = createMockElement('player-container');
    const player = new FocusFlowPlayer({ container, dsl: testDsl, autoplay: false, disableCamera: true });

    const dom1 = player.elementsMap.get('bg1').dom;
    const dom2 = player.elementsMap.get('bg2').dom;

    // 1. Initial scene 0 at t=0
    player.seekTo(0);
    assert.strictEqual(dom1.style.opacity, '1', 'Scene 0 image must be opacity 1 at t=0');

    // 2. Seek to t=4000 (Scene 1 start, localOffset = 0ms)
    player.seekTo(4000);
    assert.strictEqual(dom1.style.zIndex, '2', 'Exiting bg1 must be at zIndex 2 at localOffset=0');
    assert.strictEqual(dom1.style.opacity, '1', 'Exiting bg1 must be fully visible (opacity 1) at localOffset=0');
    assert.strictEqual(dom2.style.zIndex, '10', 'Incoming bg2 must be at zIndex 10 at localOffset=0');
    assert.strictEqual(dom2.style.opacity, '0.0000', 'Incoming bg2 must have opacity 0.0000 at localOffset=0');

    // 3. Seek to t=4160 (Scene 1 midpoint, localOffset = 160ms)
    player.seekTo(4160);
    assert.strictEqual(dom1.style.zIndex, '2', 'Exiting bg1 must remain at zIndex 2 at localOffset=160');
    assert.strictEqual(dom1.style.opacity, '1', 'Exiting covered bg1 stays at opacity 1 beneath incoming layer');
    assert.strictEqual(dom2.style.zIndex, '10', 'Incoming bg2 must be at zIndex 10 at localOffset=160');
    assert.strictEqual(dom2.style.opacity, '0.8750', 'Incoming bg2 must have easeOutCubic(0.5) opacity = 0.8750 at localOffset=160');

    // 4. Seek to t=4320 (Scene 1 end of transition, localOffset = 320ms)
    player.seekTo(4320);
    assert.strictEqual(dom1.style.opacity, '0', 'Exiting bg1 must be hidden (opacity 0) after transition ends at 320ms');
    assert.strictEqual(dom2.style.zIndex, '10', 'Incoming bg2 must be at zIndex 10 at localOffset=320');
    assert.strictEqual(dom2.style.opacity, '1', 'Incoming bg2 must reach full opacity 1 at localOffset=320');

    // 5. Seek to t=5000 (well past transition, localOffset = 1000ms)
    player.seekTo(5000);
    assert.strictEqual(dom1.style.opacity, '0', 'Exiting bg1 remains opacity 0');
    assert.strictEqual(dom2.style.opacity, '1', 'Incoming bg2 remains opacity 1');

    player.destroy();
  } finally {
    restoreDom();
  }
}

/**
 * Extracted Test 8: Full fade duration preserved for non-clip animations (Assertion 8)
 */
async function testFadeDurationNotTruncated() {
  const elementsMap = new Map();
  const calloutsMap = new Map();

  const domFade = createMockElement('imgFade', 'img');
  const domReveal = createMockElement('imgReveal', 'img');

  elementsMap.set('imgFade', {
    id: 'imgFade',
    type: 'image',
    dom: domFade,
    data: { id: 'imgFade', x: 100, y: 100, width: 300, height: 200, style: { animation: 'fade', duration: 1.5, delay: 0.2 } },
  });
  elementsMap.set('imgReveal', {
    id: 'imgReveal',
    type: 'image',
    dom: domReveal,
    data: { id: 'imgReveal', x: 500, y: 100, width: 300, height: 200, style: { animation: 'radial-reveal', origin: '50% 55%', duration: 1.8, delay: 0.4 } },
  });

  const animator = new MotionAnimator(elementsMap, calloutsMap, { viewportWidth: 1920, viewportHeight: 1080 });
  animator.activate({ images: ['imgFade', 'imgReveal'] }, { animate: true });

  assert.ok(domFade.style.transition.includes('opacity 1.5s'), 'Plain fade must keep full declared opacity duration 1.5s');
  assert.ok(domReveal.style.transition.includes('opacity 0.45s'), 'Clip-path reveal fast-opens opacity in 0.45s');
  assert.ok(domReveal.style.transition.includes('clip-path 1.8s'), 'Clip-path reveal sweeps clip-path over full 1.8s');

  animator.clearAllTimers();
}

/**
 * Extracted Test 9: Clip-path overlays hold revealed area during 0.28s exit fade-out (Assertion 9)
 */
async function testClipPathSmoothExitWithoutSnap() {
  const elementsMap = new Map();
  const calloutsMap = new Map();

  const domReveal = createMockElement('imgReveal', 'img');
  elementsMap.set('imgReveal', {
    id: 'imgReveal',
    type: 'image',
    dom: domReveal,
    data: { id: 'imgReveal', x: 100, y: 100, width: 460, height: 280, style: { animation: 'radial-reveal', origin: '50% 55%' } },
  });

  const animator = new MotionAnimator(elementsMap, calloutsMap, { viewportWidth: 1920, viewportHeight: 1080 });
  animator.activate({ images: ['imgReveal'] }, { animate: true });

  // Switch scene away from imgReveal
  animator.resetAll({ keepImageIds: new Set(), deferExitingImages: true, viewportWidth: 1920, viewportHeight: 1080 });

  assert.strictEqual(domReveal.style.clipPath, 'circle(150% at 50% 55%)', 'Exiting radial-reveal holds expanded clip-path while opacity fades');
  assert.strictEqual(domReveal.style.opacity, '0', 'Exiting image fades opacity to 0 over 0.28s');

  await new Promise((r) => setTimeout(r, 320));
  assert.strictEqual(domReveal.style.clipPath, '', 'Inline clip-path must clear after 300ms exit cleanup');

  animator.clearAllTimers();
}

// ============================================================================
// Test Suite Execution
// ============================================================================
describe('@focusflow/player Cross-Fade Hardening & Verification Suite (DESIGN-76)', () => {
  it('Assertion 1: Fullscreen Cross-Fade retention & 0s delay entry', async () => {
    await testFullscreenCrossFadeRetention();
  });

  it('Assertion 2: Local overlay instant fadeout zero ghosting', async () => {
    await testLocalOverlayInstantFadeoutZeroGhosting();
  });

  it('Assertion 3: Multi-image stagger delay and preserved zIndex ordering', async () => {
    await testMultiImageStaggerAndZIndexOrdering();
  });

  it('Assertion 4: Rapid scene switching single-generation exit queue', async () => {
    await testRapidSceneSwitchingSingleGenerationExit();
  });

  it('Assertion 5: Sliding window on-demand predecoding across 20 scenes', async () => {
    await testSlidingWindowPredecoding20Scenes();
  });

  it('Assertion 6: Zero lifecycle timer and state leakage', async () => {
    await testLifecycleZeroTimerLeakage();
  });

  it('Assertion 7: Deterministic offline Cross-Fade interpolation in seekTo()', async () => {
    await testSeekToCrossFadeInterpolation();
  });

  it('Assertion 8: Full fade duration preserved for non-clip animations', async () => {
    await testFadeDurationNotTruncated();
  });

  it('Assertion 9: Clip-path overlays hold revealed area during exit fade-out', async () => {
    await testClipPathSmoothExitWithoutSnap();
  });
});
