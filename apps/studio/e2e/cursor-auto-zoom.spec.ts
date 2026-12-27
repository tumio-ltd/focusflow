import { test, expect, Page } from '@playwright/test';
import { validateDSL, type DslNode } from '@focusflow/dsl';
import { CursorTrackingManager } from '../src/utils/cursorTrackingManager';

/**
 * 1. Verify CursorTrackingManager velocity/dwell/hotspot spring physics and validateDSL compliance
 */
async function verifyCursorTrackingManagerAndDslSchemaCompliance(): Promise<void> {
  const manager = new CursorTrackingManager();
  const baseWidth = 1920;
  const baseHeight = 1080;
  const boxes = [
    { id: 'box-gateway', x: 180, y: 120, width: 320, height: 180 },
    { id: 'box-db', x: 1320, y: 740, width: 320, height: 180 },
  ];

  manager.start(baseWidth, baseHeight, boxes);

  // Hover/dwell on blank space (> 1200ms) and inside box-gateway (> 24px move) should NOT create extra scenes in clicks-only mode
  manager.recordPointerMove(900, 500, 200);
  manager.recordPointerMove(900, 500, 1500);
  // Move inside box-gateway (> 24px) — box-level hysteresis must preserve dwell progression
  manager.recordPointerMove(220, 160, 1600);
  const dwellInside = manager.recordPointerMove(380, 240, 2150);
  expect(dwellInside?.dwellMs).toBeGreaterThanOrEqual(500);

  // Dwell (> 400ms) and click hotspot on first box (double click same box should still yield 1 merged scene)
  manager.recordPointerMove(340, 210, 2300);
  manager.recordPointerMove(342, 212, 2820);
  manager.recordPointerDown(342, 212, 2900);
  manager.recordPointerDown(348, 216, 3300);

  let state = manager.stepSpring(1 / 60, 3320);
  for (let i = 0; i < 20; i += 1) {
    state = manager.stepSpring(1 / 60, 3340 + i * 16);
  }
  expect(state.zoom).toBeGreaterThan(1.05);
  expect(state.zoom).toBeLessThanOrEqual(1.5);

  // Fast sweep over blank space should NOT emit a scene
  manager.recordPointerMove(1280, 690, 3980);
  manager.recordPointerMove(1480, 830, 4100);
  manager.recordPointerDown(1480, 830, 4650);

  const elements: DslNode[] = [
    {
      id: 'box-gateway',
      type: 'rect',
      x: 180,
      y: 120,
      width: 320,
      height: 180,
    },
    {
      id: 'box-db',
      type: 'rect',
      x: 1320,
      y: 740,
      width: 320,
      height: 180,
    },
  ];

  // Default clicks-only mode: exact 2 scenes (zero hover/blank/duplicate noise)
  const scenes = manager.condenseToScenes({
    baseWidth,
    baseHeight,
    boxes,
  });

  expect(scenes.length).toBe(2);
  expect(scenes[0].activeElements?.boxes).toEqual(['box-gateway']);
  expect(scenes[1].activeElements?.boxes).toEqual(['box-db']);
  expect(manager.getCapturedSceneCount()).toBe(2);
  for (const scene of scenes) {
    expect(scene.camera.zoom).toBeGreaterThanOrEqual(1.0);
    expect(scene.camera.zoom).toBeLessThanOrEqual(1.5);
    expect(scene.camera.x).toBeGreaterThanOrEqual(-50);
    expect(scene.camera.x).toBeLessThanOrEqual(50);
    expect(scene.camera.y).toBeGreaterThanOrEqual(-50);
    expect(scene.camera.y).toBeLessThanOrEqual(50);
  }

  const validation = validateDSL({
    meta: {
      title: 'Cursor Auto Zoom Verification',
      viewport: { width: baseWidth, height: baseHeight },
    },
    asset: { url: 'https://example.com/architecture.png' },
    elements: { boxes: elements, paths: [] },
    scenes,
  });

  expect(validation.errors).toEqual([]);
  expect(validation.valid).toBe(true);
}

/**
 * 2. Verify Studio Cursor Auto-Zoom HUD activation, live spring zoom (> 1.00x), and automatic disable on Play
 */
async function verifyCursorAutoZoomHudSpringZoomAndPlayDisable(page: Page): Promise<void> {
  const toggleBtn = page.locator('[data-testid="cursor-auto-zoom-toggle-btn"]');
  await expect(toggleBtn).toBeVisible();
  await toggleBtn.click();

  const hud = page.locator('[data-testid="cursor-auto-zoom-hud"]');
  await expect(hud).toBeVisible();

  const canvas = page.locator('[data-testid="infinite-canvas-container"]');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();

  if (box) {
    const targetX = box.x + box.width * 0.35;
    const targetY = box.y + box.height * 0.42;
    await page.mouse.move(targetX, targetY);
    await page.waitForTimeout(550);
    await page.mouse.click(targetX, targetY);
    await page.waitForTimeout(350);
  }

  await expect(hud).toContainText(/1\.[1-5]\dx/);

  // Switching to manual scene playback cleanly disables Cursor Auto-Zoom
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();

  await expect(hud).toBeHidden();

  // Pause manual playback to leave clean state
  await playBtn.click();
}

/**
 * 3. Verify clicking extract keyframes condenses recorded clicks into valid timeline scenes and disables HUD
 */
async function verifyCursorAutoZoomExtractScenesWorkflow(page: Page): Promise<void> {
  const toggleBtn = page.locator('[data-testid="cursor-auto-zoom-toggle-btn"]');
  await toggleBtn.click();

  const hud = page.locator('[data-testid="cursor-auto-zoom-hud"]');
  await expect(hud).toBeVisible();

  const canvas = page.locator('[data-testid="infinite-canvas-container"]');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();

  if (box) {
    const p1x = box.x + box.width * 0.32;
    const p1y = box.y + box.height * 0.36;
    const p2x = box.x + box.width * 0.64;
    const p2y = box.y + box.height * 0.6;

    await page.mouse.move(p1x, p1y);
    await page.waitForTimeout(150);
    await page.mouse.click(p1x, p1y);
    await page.waitForTimeout(220);

    await page.mouse.move(p2x, p2y, { steps: 6 });
    await page.waitForTimeout(150);
    await page.mouse.click(p2x, p2y);
    await page.waitForTimeout(200);
  }

  const extractBtn = page.locator('[data-testid="cursor-auto-zoom-extract-btn"]');
  await expect(extractBtn).toBeVisible();
  await extractBtn.click();

  await expect(hud).toBeHidden();

  const toast = page.locator('[data-sonner-toast]');
  await expect(toast.first()).toBeVisible({ timeout: 3000 });

  const sceneCards = page.locator('[data-testid^="scene-card-"]');
  expect(await sceneCards.count()).toBeGreaterThanOrEqual(2);
}

test.describe('ISS-16-F Cursor-Driven Auto-Zoom & Keyframe Extraction E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('validates CursorTrackingManager spring LookAt bounds and validateDSL scene output', async () => {
    await verifyCursorTrackingManagerAndDslSchemaCompliance();
  });

  test('drives live spring LookAt zoom HUD on dwell/click and cleanly disables on Play', async ({
    page,
  }) => {
    await verifyCursorAutoZoomHudSpringZoomAndPlayDisable(page);
  });

  test('condenses recorded cursor trajectory clicks into timeline scenes with toast feedback', async ({
    page,
  }) => {
    await verifyCursorAutoZoomExtractScenesWorkflow(page);
  });
});
