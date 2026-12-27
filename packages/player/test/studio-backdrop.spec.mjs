import assert from 'node:assert';
import { describe, it } from 'node:test';
import {
  BACKDROP_PRESETS,
  FocusFlowPlayer,
  resolveBackdropAccent,
  resolveBackdropPreset,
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

function makeSampleDsl(metaOverrides = {}) {
  return {
    schemaVersion: '1.0.0',
    meta: {
      title: 'Studio Backdrop Spec Test',
      viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
      ...metaOverrides,
    },
    asset: { url: 'https://assets.focusflow.io/mock/base.png' },
    elements: {
      boxes: [
        { id: 'box-1', type: 'rect', x: 100, y: 100, width: 300, height: 200, style: { stroke: '#22d3ee' } },
        { id: 'box-2', type: 'rect', x: 500, y: 100, width: 300, height: 200, style: { stroke: '#22d3ee' } },
        { id: 'box-3', type: 'rect', x: 900, y: 100, width: 300, height: 200, style: { stroke: '#f472b6' } },
      ],
      paths: [],
      dots: [],
      images: [],
    },
    scenes: [
      {
        id: 'scene-1',
        title: 'Overview',
        duration: 3000,
        camera: { x: 0, y: 0, zoom: 1.0, duration: 1.0 },
        activeElements: { boxes: ['box-1'] },
      },
    ],
  };
}

async function testPresetResolutionAndAccent() {
  assert.deepStrictEqual(BACKDROP_PRESETS, ['none', 'obsidian', 'frosted', 'blueprint-dark', 'light-studio']);
  assert.strictEqual(resolveBackdropPreset(undefined), 'none');
  assert.strictEqual(resolveBackdropPreset({ motionProfile: 'classic' }), 'none');
  assert.strictEqual(resolveBackdropPreset({ motionProfile: 'smooth' }), 'obsidian');
  assert.strictEqual(resolveBackdropPreset({ motionProfile: 'cinematic' }), 'obsidian');
  assert.strictEqual(resolveBackdropPreset({ motionProfile: 'smooth', backdrop: 'none' }), 'none');
  assert.strictEqual(resolveBackdropPreset({ backdrop: 'frosted' }), 'frosted');
  assert.strictEqual(resolveBackdropPreset({ backdrop: 'blueprint-dark' }), 'blueprint-dark');
  assert.strictEqual(resolveBackdropPreset({ backdrop: 'light-studio' }), 'light-studio');
  assert.strictEqual(resolveBackdropPreset({ motionProfile: 'smooth', backdrop: 'light-studio' }), 'light-studio');

  assert.strictEqual(resolveBackdropAccent(makeSampleDsl()), '#22d3ee');
  assert.strictEqual(
    resolveBackdropAccent(makeSampleDsl({ theme: { mode: 'dark', accent: '#a855f7' } })),
    '#a855f7',
  );
}

async function testPlayerBackdropMountingAndRuntimeSwitching() {
  const restoreDom = setupMockDomEnvironment();

  try {
    // 1. Smooth profile defaults to 'obsidian' with dynamic dominant element accent
    const container = createMockElement('player-stage-host');
    const player = new FocusFlowPlayer({
      container,
      dsl: makeSampleDsl({ motionProfile: 'smooth' }),
      autoplay: false,
      disableCamera: false,
    });

    assert.strictEqual(player.backdropPreset, 'obsidian');
    assert.strictEqual(player.stageEl.getAttribute('data-backdrop'), 'obsidian');
    assert.strictEqual(player.backdropLayerEl.getAttribute('data-backdrop'), 'obsidian');
    assert.strictEqual(player.stageEl.style.getPropertyValue('--ff-backdrop-accent'), '#22d3ee');
    assert.strictEqual(player.stageEl.getAttribute('data-studio-mode'), null);

    // 2. Runtime switching via setBackdropPreset()
    player.setBackdropPreset('frosted');
    assert.strictEqual(player.backdropPreset, 'frosted');
    assert.strictEqual(player.stageEl.getAttribute('data-backdrop'), 'frosted');
    assert.strictEqual(player.backdropLayerEl.getAttribute('data-backdrop'), 'frosted');

    // 3. updateDSL() updates backdrop & accent dynamically
    player.updateDSL(
      makeSampleDsl({
        backdrop: 'blueprint-dark',
        theme: { mode: 'dark', accent: '#38bdf8' },
      }),
    );
    assert.strictEqual(player.backdropPreset, 'blueprint-dark');
    assert.strictEqual(player.stageEl.getAttribute('data-backdrop'), 'blueprint-dark');
    assert.strictEqual(player.stageEl.style.getPropertyValue('--ff-backdrop-accent'), '#38bdf8');

    // 3b. Switch to light-studio preset cleanly
    player.setBackdropPreset('light-studio');
    assert.strictEqual(player.backdropPreset, 'light-studio');
    assert.strictEqual(player.stageEl.getAttribute('data-backdrop'), 'light-studio');
    assert.strictEqual(player.backdropLayerEl.getAttribute('data-backdrop'), 'light-studio');

    // 4. Studio mode marks data-studio-mode="true" while preserving backdrop preset
    const studioContainer = createMockElement('studio-host');
    const studioPlayer = new FocusFlowPlayer({
      container: studioContainer,
      dsl: makeSampleDsl({ backdrop: 'frosted' }),
      autoplay: false,
      disableCamera: true,
    });
    assert.strictEqual(studioPlayer.stageEl.getAttribute('data-backdrop'), 'frosted');
    assert.strictEqual(studioPlayer.stageEl.getAttribute('data-studio-mode'), 'true');
  } finally {
    restoreDom();
  }
}

describe('Studio Backdrop Layer (ISS-16-A)', () => {
  it('resolves backdrop presets with legacy classic fallback and extracts dominant accent', async () => {
    await testPresetResolutionAndAccent();
  });

  it('mounts Layer -1 backdrop attributes and syncs across setBackdropPreset and updateDSL', async () => {
    await testPlayerBackdropMountingAndRuntimeSwitching();
  });
});
