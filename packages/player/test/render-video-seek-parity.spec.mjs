import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { preparePageForRender, chromium } from '../../../scripts/render-video.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const playerPkgDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(playerPkgDir, '..', '..');

function buildHarnessHtml(dsl) {
  const playerCss = fs.readFileSync(path.join(playerPkgDir, 'src/styles/focusflow.css'), 'utf-8');
  const playerJs = fs.readFileSync(path.join(playerPkgDir, 'dist/focusflow.iife.js'), 'utf-8');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    html, body { margin: 0; padding: 0; width: 100vw; height: 100vh; overflow: hidden; background: #000; }
    #focusflow-root { width: 100vw; height: 100vh; position: relative; }
    ${playerCss}
  </style>
</head>
<body>
  <div id="focusflow-root"></div>
  <script>${playerJs}</script>
  <script>
    window.FocusFlowDSL = ${JSON.stringify(dsl)};
    window.FocusFlowInstance = new window.FocusFlow.FocusFlowPlayer({
      container: document.getElementById('focusflow-root'),
      dsl: window.FocusFlowDSL,
      autoplay: false,
      showControls: false,
      debug: false
    });
  </script>
</body>
</html>`;
}

async function mountPreparedStepperPage(browser, dsl) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const virtualClockSource = fs.readFileSync(path.join(repoRoot, 'scripts/virtualClock.js'), 'utf-8');
  await page.addInitScript({ content: virtualClockSource });
  await page.setContent(buildHarnessHtml(dsl), { waitUntil: 'load' });
  await page.waitForFunction(() => window.__FOCUSFLOW_READY__ === true, { timeout: 10000 });
  await preparePageForRender(page, 1.35, 1.0);
  return { context, page };
}

async function verifyPhase4StepperSeekParity() {
  const dsl = {
    meta: {
      title: 'Phase 4 Stepper Parity Fixture',
      viewport: { width: 1920, height: 1080 },
      motionProfile: 'cinematic',
      backdrop: 'blueprint-dark',
      cinematic3D: { enabled: true, maxTiltAngle: 4.5, parallaxStrength: 1.0, enableDoF: true, enableSpecularSheen: true },
      variants: [
        {
          id: 'failover',
          label: 'DR Failover',
          elementOverrides: [
            { elementId: 'box-a', tone: 'danger', badge: 'DOWN', effect: 'alert-flash' },
            { elementId: 'box-b', tone: 'positive', badge: 'ACTIVE', effect: 'pulse' },
          ],
          pathOverrides: [
            { pathId: 'path-main', flowMode: 'cut', tone: 'danger' },
            { pathId: 'path-dr', flowMode: 'boost', tone: 'positive' },
          ],
        },
      ],
    },
    asset: {
      url: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxOTIwIiBoZWlnaHQ9IjEwODAiPjxyZWN0IHdpZHRoPSIxOTIwIiBoZWlnaHQ9IjEwODAiIGZpbGw9IiNmOGZhZmMiLz48L3N2Zz4=',
    },
    elements: {
      boxes: [
        { id: 'box-a', x: 180, y: 160, width: 380, height: 220, style: { stroke: '#38bdf8', strokeWidth: 4 } },
        { id: 'box-b', x: 1320, y: 660, width: 380, height: 220, style: { stroke: '#22c55e', strokeWidth: 4 } },
      ],
      paths: [
        { id: 'path-main', d: 'M 560 270 C 940 270, 940 770, 1320 770', style: { stroke: '#38bdf8', strokeWidth: 5, mode: 'draw' } },
        { id: 'path-dr', d: 'M 370 380 C 370 770, 880 770, 1320 770', style: { stroke: '#22c55e', strokeWidth: 5, mode: 'stream' } },
      ],
      dots: [{ id: 'dot-a', cx: 560, cy: 270, r: 10, style: { fill: '#38bdf8' } }],
    },
    scenes: [
      {
        id: 'scene-0',
        title: 'Primary',
        duration: 1000,
        camera: { zoom: 1.9, x: -26, y: -12, duration: 0.6 },
        activeElements: { boxes: ['box-a'], paths: ['path-main'], dots: ['dot-a'] },
      },
      {
        id: 'scene-1',
        title: 'W-Curve & 3D Flight',
        duration: 1400,
        camera: { zoom: 2.0, x: 26, y: 12, duration: 1.0 },
        activeElements: { boxes: ['box-a', 'box-b'], paths: ['path-main', 'path-dr'], dots: ['dot-a'] },
      },
      {
        id: 'scene-2',
        title: 'PIP & Bridge',
        duration: 1200,
        camera: { zoom: 1.9, x: -24, y: -12, duration: 0.9 },
        multiFocus: {
          enabled: true,
          layout: 'pip-corner',
          primaryFocus: { boxId: 'box-a' },
          secondaryFocus: { boxId: 'box-b', label: 'REGION B' },
          bridgePathIds: ['path-main'],
        },
        activeElements: { boxes: ['box-a', 'box-b'], paths: ['path-main', 'path-dr'], dots: ['dot-a'] },
      },
      {
        id: 'scene-3',
        title: 'Split Vertical',
        duration: 1000,
        camera: { zoom: 1.7, x: -20, y: -8, duration: 0.6 },
        multiFocus: {
          enabled: true,
          layout: 'split-vertical',
          primaryFocus: { boxId: 'box-a' },
          secondaryFocus: { boxId: 'box-b', label: 'STANDBY' },
          bridgePathIds: ['path-dr'],
        },
        activeElements: { boxes: ['box-a', 'box-b'], paths: ['path-main', 'path-dr'] },
      },
      {
        id: 'scene-4',
        title: 'Failover Simulation',
        duration: 1000,
        variantId: 'failover',
        camera: { zoom: 1.0, x: 0, y: 0, duration: 0.6 },
        activeElements: { boxes: ['box-a', 'box-b'], paths: ['path-main', 'path-dr'], dots: ['dot-a'] },
      },
      {
        id: 'scene-5',
        title: 'Baseline Recovery',
        duration: 1000,
        camera: { zoom: 1.0, x: 0, y: 0, duration: 0.5 },
        activeElements: { boxes: ['box-a', 'box-b'], paths: ['path-main', 'path-dr'], dots: ['dot-a'] },
      },
    ],
  };

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    const { context, page } = await mountPreparedStepperPage(browser, dsl);
    try {
      // 1. Mid W-Curve transition (Scene 1 @ t=1450ms) -> 3D tilt, DoF blur, W-Curve dip
      const midWCurve = await page.evaluate(() => {
        window.__stepFocusFlowFrame(1450, 16.667);
        const wrap = document.getElementById('_ff_wrap');
        const vp = document.getElementById('_ff_viewport');
        const cam = window.FocusFlowInstance.camera.getCurrentCamera();
        return {
          backdrop: vp?.getAttribute('data-backdrop'),
          cinematic3d: vp?.getAttribute('data-cinematic-3d'),
          transform: wrap?.style.transform || '',
          filter: wrap?.style.filter || '',
          wcurveDim: Number(wrap?.style.getPropertyValue('--ff-wcurve-dim') || 0),
          liveZoom: cam?.zoom || 0,
        };
      });

      assert.equal(midWCurve.backdrop, 'blueprint-dark');
      assert.equal(midWCurve.cinematic3d, 'true');
      assert.match(midWCurve.transform, /rotateX\(/, '3D pitch must be applied during flight');
      assert.match(midWCurve.filter, /blur\(/, 'DoF pull-focus blur must be applied during flight');
      assert.ok(midWCurve.wcurveDim > 0, 'W-Curve vignette dimming must activate mid-flight');
      assert.ok(midWCurve.liveZoom < 1.9, `Expected W-Curve dip below start zoom 1.9, got ${midWCurve.liveZoom}`);

      // 2. PIP-corner MultiFocus + bridge + secondary SVG stream stepping (Scene 2 @ t=2850ms -> 3000ms)
      const pipState = await page.evaluate(() => {
        window.__stepFocusFlowFrame(2850, 16.667);
        const vp = document.getElementById('_ff_viewport');
        const bridgeLine1 = document.querySelector('#_ff_mf_bridge .ff-mf-bridge-line');
        const pipPath = document.getElementById('path-dr__pip');
        const offset1 = bridgeLine1 ? bridgeLine1.style.strokeDashoffset : '';
        window.__stepFocusFlowFrame(3000, 16.667);
        const bridgeLine2 = document.querySelector('#_ff_mf_bridge .ff-mf-bridge-line');
        const offset2 = bridgeLine2 ? bridgeLine2.style.strokeDashoffset : '';
        return {
          mfEnabled: vp?.getAttribute('data-multifocus'),
          mfLayout: vp?.getAttribute('data-multifocus-layout'),
          hasBridgeLine: Boolean(bridgeLine2),
          offset1,
          offset2,
          pipStreamOffset: pipPath?.style.strokeDashoffset || '',
        };
      });

      assert.equal(pipState.mfEnabled, 'true');
      assert.equal(pipState.mfLayout, 'pip-corner');
      assert.equal(pipState.hasBridgeLine, true);
      assert.notEqual(pipState.offset1, pipState.offset2, 'MultiFocus bridge line offset must advance deterministically');
      assert.notEqual(pipState.pipStreamOffset, '', 'Secondary PIP SVG stream path must be stepped deterministically');

      // 3. Split-vertical MultiFocus (Scene 3 @ t=3900ms)
      const splitState = await page.evaluate(() => {
        window.__stepFocusFlowFrame(3900, 16.667);
        const vp = document.getElementById('_ff_viewport');
        return {
          mfEnabled: vp?.getAttribute('data-multifocus'),
          mfLayout: vp?.getAttribute('data-multifocus-layout'),
        };
      });
      assert.equal(splitState.mfEnabled, 'true');
      assert.equal(splitState.mfLayout, 'split-vertical');

      // 4. Dual-State Simulation View (Scene 4 @ t=5000ms)
      const simState = await page.evaluate(() => {
        window.__stepFocusFlowFrame(5000, 16.667);
        const boxA = document.getElementById('box-a');
        const pathMain = document.getElementById('path-main');
        const pathDr = document.getElementById('path-dr');
        const drOffset1 = pathDr?.style.strokeDashoffset || '';
        window.__stepFocusFlowFrame(5100, 16.667);
        const drOffset2 = pathDr?.style.strokeDashoffset || '';
        return {
          variantId: document.getElementById('_ff_viewport')?.getAttribute('data-variant-id'),
          badges: Array.from(document.querySelectorAll('#_ff_svg .ff-sim-badge')).map((g) => g.textContent),
          cutMarkers: document.querySelectorAll('#_ff_svg .ff-sim-cut-marker').length,
          boxAFilter: boxA?.style.filter || '',
          pathMainFlow: pathMain?.getAttribute('data-sim-flow'),
          pathMainOffset: pathMain?.style.strokeDashoffset,
          pathDrFlow: pathDr?.getAttribute('data-sim-flow'),
          drOffset1,
          drOffset2,
        };
      });

      assert.equal(simState.variantId, 'failover');
      assert.deepEqual(simState.badges, ['DOWN', 'ACTIVE']);
      assert.equal(simState.cutMarkers, 1);
      assert.match(simState.boxAFilter, /drop-shadow\(/);
      assert.equal(simState.pathMainFlow, 'cut');
      assert.equal(simState.pathMainOffset, '0');
      assert.equal(simState.pathDrFlow, 'boost');
      assert.notEqual(simState.drOffset1, simState.drOffset2);

      // 5. Clean baseline recovery (Scene 5 @ t=6000ms) - zero stale filter / markers / badges
      const recovered = await page.evaluate(() => {
        window.__stepFocusFlowFrame(6000, 16.667);
        const boxA = document.getElementById('box-a');
        const pathMain = document.getElementById('path-main');
        return {
          variantId: document.getElementById('_ff_viewport')?.getAttribute('data-variant-id'),
          badges: document.querySelectorAll('#_ff_svg .ff-sim-badge').length,
          cutMarkers: document.querySelectorAll('#_ff_svg .ff-sim-cut-marker').length,
          boxAFilter: boxA?.style.filter || '',
          pathMainFlow: pathMain?.getAttribute('data-sim-flow'),
        };
      });

      assert.equal(recovered.variantId, 'baseline');
      assert.equal(recovered.badges, 0);
      assert.equal(recovered.cutMarkers, 0);
      assert.equal(recovered.boxAFilter, '', 'Stale alert-flash filter must be cleared on baseline recovery');
      assert.equal(recovered.pathMainFlow, null);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

async function verifyClassic2DBackwardCompatibility() {
  const classicDsl = {
    meta: { title: 'Classic 2D Fixture', viewport: { width: 1920, height: 1080 } },
    asset: {
      url: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxOTIwIiBoZWlnaHQ9IjEwODAiPjxyZWN0IHdpZHRoPSIxOTIwIiBoZWlnaHQ9IjEwODAiIGZpbGw9IiNmZmZmZmYiLz48L3N2Zz4=',
    },
    elements: {
      boxes: [{ id: 'c-box', x: 200, y: 200, width: 320, height: 180, style: { stroke: '#38bdf8', strokeWidth: 4 } }],
      paths: [{ id: 'c-path', d: 'M 520 290 L 1200 290', style: { stroke: '#38bdf8', strokeWidth: 4, mode: 'draw' } }],
    },
    scenes: [
      { id: 's0', title: 'S0', duration: 1500, camera: { zoom: 1.0, x: 0, y: 0, duration: 0.5 }, activeElements: { boxes: ['c-box'] } },
      { id: 's1', title: 'S1', duration: 1500, camera: { zoom: 1.8, x: 18, y: 8, duration: 0.8 }, activeElements: { boxes: ['c-box'], paths: ['c-path'] } },
    ],
  };

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    const { context, page } = await mountPreparedStepperPage(browser, classicDsl);
    try {
      const state = await page.evaluate(() => {
        window.__stepFocusFlowFrame(1850, 16.667);
        const vp = document.getElementById('_ff_viewport');
        const wrap = document.getElementById('_ff_wrap');
        const cPath1 = document.getElementById('c-path')?.style.strokeDashoffset;
        window.__stepFocusFlowFrame(2200, 16.667);
        const cPath2 = document.getElementById('c-path')?.style.strokeDashoffset;
        return {
          backdrop: vp?.getAttribute('data-backdrop'),
          cinematic3d: vp?.getAttribute('data-cinematic-3d'),
          transform: wrap?.style.transform || '',
          filter: wrap?.style.filter || '',
          cPath1: parseFloat(cPath1 || '0'),
          cPath2: parseFloat(cPath2 || '0'),
        };
      });

      assert.equal(state.backdrop, 'none');
      assert.equal(state.cinematic3d, 'false');
      assert.doesNotMatch(state.transform, /rotateX\(/, 'Classic profile must not emit 3D rotations');
      assert.equal(state.filter, 'none');
      assert.ok(state.cPath1 > state.cPath2, `Expected deterministic draw-in progress (${state.cPath1} -> ${state.cPath2})`);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

async function verifyOutOfOrderSeekPixelParity() {
  const fps = 60;
  const frame301Ms = Math.round((301 * 1000) / fps);
  const frame1080Ms = Math.round((1080 * 1000) / fps);

  const dsl = {
    meta: {
      title: 'Out-of-Order Seek Pixel Parity Fixture',
      viewport: { width: 1920, height: 1080 },
      motionProfile: 'smooth',
      backdrop: 'light-studio',
    },
    asset: {
      url: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxOTIwIiBoZWlnaHQ9IjEwODAiPjxyZWN0IHdpZHRoPSIxOTIwIiBoZWlnaHQ9IjEwODAiIGZpbGw9IiNmNGY1ZjciLz48cmVjdCB4PSIxNjAiIHk9IjE2MCIgd2lkdGg9IjUyMCIgaGVpZ2h0PSIzNjAiIHJ4PSIyNCIgZmlsbD0iI2ZmZmZmZiIgc3Ryb2tlPSIjZTJlOGYwIiBzdHJva2Utd2lkdGg9IjIiLz48cmVjdCB4PSIxMjAwIiB5PSI1NDAiIHdpZHRoPSI1MjAiIGhlaWdodD0iMzYwIiByeD0iMjQiIGZpbGw9IiNmZmZmZmYiIHN0cm9rZT0iI2UyZThmMCIgc3Ryb2tlLXdpZHRoPSIyIi8+PC9zdmc+',
    },
    elements: {
      boxes: [
        { id: 'box-left', x: 160, y: 160, width: 520, height: 360, style: { stroke: '#2563eb', strokeWidth: 4 } },
        { id: 'box-right', x: 1200, y: 540, width: 520, height: 360, style: { stroke: '#059669', strokeWidth: 4 } },
      ],
      paths: [
        { id: 'path-ab', d: 'M 680 340 C 940 340, 940 720, 1200 720', style: { stroke: '#18181b', strokeWidth: 4, mode: 'draw' } },
      ],
    },
    scenes: [
      { id: 's0', title: 'Overview', duration: 4000, camera: { zoom: 1.0, x: 0, y: 0, duration: 0.6 }, activeElements: { boxes: ['box-left'] } },
      { id: 's1', title: 'Focus Left', duration: 8000, camera: { zoom: 1.48, x: -24, y: -15, duration: 2.0, transitionCurve: 'parabolic' }, activeElements: { boxes: ['box-left'], paths: ['path-ab'] } },
      { id: 's2', title: 'Focus Right', duration: 8000, camera: { zoom: 1.48, x: 24, y: 15, duration: 1.6, transitionCurve: 'parabolic' }, activeElements: { boxes: ['box-left', 'box-right'], paths: ['path-ab'] } },
    ],
  };

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  try {
    const { context, page } = await mountPreparedStepperPage(browser, dsl);
    try {
      const stepAndCapture = async (t) => {
        await page.evaluate((ms) => {
          window.__stepFocusFlowFrame(ms, 16.667);
          const root = document.getElementById('focusflow-root');
          if (root) {
            void root.offsetHeight;
            for (const sel of ['.focusflow-stage', '.focusflow-viewport', '.focusflow-backdrop-layer', '.focusflow-vignette-overlay']) {
              const el = root.querySelector(sel);
              if (el) {
                const cs = getComputedStyle(el);
                void cs.opacity;
                void cs.backgroundImage;
                void cs.boxShadow;
              }
            }
          }
        }, t);
        return page.screenshot({ type: 'png', animations: 'disabled' });
      };

      // Pre-roll one frame (matching scripts/render-video.mjs line 898) and flush headless compositor
      await stepAndCapture(0);
      const frame301First = await stepAndCapture(frame301Ms);
      const frame1080 = await stepAndCapture(frame1080Ms);
      const frame301Second = await stepAndCapture(frame301Ms);

      assert.notEqual(
        Buffer.compare(frame301First, frame1080),
        0,
        'Distinct timestamps (frame 301 vs 1080) must produce visibly different frames',
      );
      assert.equal(
        Buffer.compare(frame301First, frame301Second),
        0,
        `Out-of-order seekTo (frame 301 -> 1080 -> 301) pixels differed (len ${frame301First.length} vs ${frame301Second.length})`,
      );
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

describe('scripts/render-video.mjs seekTo() Parity & Backward Compatibility', () => {
  it('drives Phase 4 W-Curve, 2.5D gimbal, MultiFocus PIP/split + bridge, and Simulation variants deterministically', async () => {
    await verifyPhase4StepperSeekParity();
  });

  it('preserves classic 2D profile rendering and deterministic SVG draw-in without 3D regressions', async () => {
    await verifyClassic2DBackwardCompatibility();
  });

  it('reproduces byte-identical pixels across out-of-order seekTo (frame 301 -> 1080 -> 301)', async () => {
    await verifyOutOfOrderSeekPixelParity();
  });
});
