import { test, expect, Page } from '@playwright/test';

/**
 * 1. Verify RightInspector Dual-State Simulation presets, baseline toggle, and Z=0 SVG rendering
 */
async function verifyDualStateSimulationPresetsAndBaselineToggle(page: Page): Promise<void> {
  const section = page.locator('[data-testid="dual-state-simulation-section"]');
  await expect(section).toBeVisible();

  const baselineBtn = section.locator('[data-testid="simulation-btn-baseline"]');
  await expect(baselineBtn).toHaveClass(/bg-primary/);

  // 1. Inject Failover Drill preset -> activates danger/positive tones, cut/boost flows, and Z=0 badges/cut marker
  await section.locator('[data-testid="simulation-preset-failover-drill"]').click();
  await expect(section.locator('[data-testid="simulation-btn-failover-drill"]')).toHaveClass(/bg-primary/);

  const stageViewport = page.locator('[data-testid="canvas-content-layer"] #_ff_viewport');
  await expect(stageViewport).toHaveAttribute('data-variant-id', 'failover-drill');
  await expect(stageViewport.locator('#_ff_svg .ff-sim-badge').first()).toBeVisible();
  await expect(stageViewport.locator('#_ff_svg .ff-sim-cut-marker').first()).toBeVisible();
  const cutPath = stageViewport.locator('#_ff_svg .ff-sim-flow-cut').first();
  await expect(cutPath).toHaveAttribute('data-sim-flow', 'cut');
  expect(await cutPath.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThan(0.5);

  // 2. Inject Before/After preset -> switches to before-after with stalled/boost flow classes
  await section.locator('[data-testid="simulation-preset-before-after"]').click();
  await expect(section.locator('[data-testid="simulation-btn-before-after"]')).toHaveClass(/bg-primary/);
  await expect(stageViewport).toHaveAttribute('data-variant-id', 'before-after');
  const stalledPath = stageViewport.locator('#_ff_svg .ff-sim-flow-stalled').first();
  await expect(stalledPath).toHaveAttribute('data-sim-flow', 'stalled');
  expect(await stalledPath.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThan(0.5);

  // 3. Toggle back to Baseline -> restores pristine Z=0 SVG without simulation badges/markers
  await baselineBtn.click();
  await expect(baselineBtn).toHaveClass(/bg-primary/);
  await expect(stageViewport).toHaveAttribute('data-variant-id', 'baseline');
  await expect(stageViewport.locator('#_ff_svg .ff-sim-badge')).toHaveCount(0);
  await expect(stageViewport.locator('#_ff_svg .ff-sim-cut-marker')).toHaveCount(0);
}

/**
 * 2. Verify binding a variant to the active scene propagates into Audience Preview FocusFlowPlayer
 */
async function verifyDualStateSceneBindingAndAudiencePreview(page: Page): Promise<void> {
  const section = page.locator('[data-testid="dual-state-simulation-section"]');
  await section.locator('[data-testid="simulation-preset-peak-load"]').click();
  await expect(section.locator('[data-testid="simulation-btn-peak-load"]')).toHaveClass(/bg-primary/);

  const bindBtn = section.locator('[data-testid="scene-variant-bind-btn"]');
  await expect(bindBtn).toBeVisible();
  await bindBtn.click();

  // Clear global override so AudienceModal resolves purely from bound scene.variantId
  await section.locator('[data-testid="simulation-btn-baseline"]').click();

  await page.locator('[data-testid="audience-btn"]').click();
  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible();

  const audienceViewport = audienceModal.locator('#_ff_viewport');
  await expect(audienceViewport).toHaveAttribute('data-variant-id', 'peak-load');
  await expect(audienceViewport.locator('#_ff_svg .ff-sim-badge').first()).toBeVisible();
  const boostPath = audienceViewport.locator('#_ff_svg .ff-sim-flow-boost').first();
  await expect(boostPath).toHaveAttribute('data-sim-flow', 'boost');
  expect(await boostPath.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThan(0.9);

  await page.locator('[data-testid="close-audience-btn"]').click();
  await expect(audienceModal).toBeHidden();
}

test.describe('Dual-State Simulation View E2E (ISS-16-E)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('switches Baseline <-> Failover Drill / Before-After presets with Z=0 SVG overrides', async ({
    page,
  }) => {
    await verifyDualStateSimulationPresetsAndBaselineToggle(page);
  });

  test('binds variant to timeline scene and propagates into Audience Preview player', async ({
    page,
  }) => {
    await verifyDualStateSceneBindingAndAudiencePreview(page);
  });
});
