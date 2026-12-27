import { test, expect, Page } from '@playwright/test';

async function verifyStudioBackdropPresetSwitchingAndSync(page: Page): Promise<void> {
  const inspector = page.locator('[data-testid="inspector"]');
  const selector = inspector.locator('[data-testid="backdrop-preset-selector"]');
  await expect(selector).toBeVisible();

  const canvasContainer = page.locator('[data-testid="infinite-canvas-container"]');
  const canvasContent = page.locator('[data-testid="canvas-content-layer"]');
  const studioStage = canvasContent.locator('.focusflow-stage');
  const studioImg = canvasContent.locator('#_ff_img');
  const studioSvg = canvasContent.locator('#_ff_svg');

  // 1. Default template without explicit motionProfile/backdrop falls back cleanly to 'none'
  await expect(canvasContainer).toHaveAttribute('data-backdrop', 'none');
  await expect(studioStage).toHaveAttribute('data-backdrop', 'none');

  // 2. Switch to Obsidian Studio -> mounts Layer -1 studio-backdrop-layer & sets player attributes
  await selector.locator('[data-testid="backdrop-preset-btn-obsidian"]').click();
  await expect(canvasContainer).toHaveAttribute('data-backdrop', 'obsidian');
  await expect(page.locator('[data-testid="studio-backdrop-layer"]')).toHaveAttribute('data-backdrop', 'obsidian');
  await expect(studioStage).toHaveAttribute('data-backdrop', 'obsidian');

  // 3. Switch to Frosted Slate -> 16px rounded card frame without breaking Z=0 geometry
  await selector.locator('[data-testid="backdrop-preset-btn-frosted"]').click();
  await expect(canvasContainer).toHaveAttribute('data-backdrop', 'frosted');
  await expect(studioStage).toHaveAttribute('data-backdrop', 'frosted');
  await expect(canvasContent).toHaveClass(/rounded-2xl/);

  // 4. Switch to Blueprint Dark -> base image gets dark inversion filter while SVG remains uninverted
  await selector.locator('[data-testid="backdrop-preset-btn-blueprint-dark"]').click();
  await expect(canvasContainer).toHaveAttribute('data-backdrop', 'blueprint-dark');
  await expect(studioStage).toHaveAttribute('data-backdrop', 'blueprint-dark');

  const imgFilter = await studioImg.evaluate((el) => window.getComputedStyle(el).filter);
  const svgFilter = await studioSvg.evaluate((el) => window.getComputedStyle(el).filter);
  expect(imgFilter).toContain('invert');
  expect(svgFilter).toBe('none');

  // 5. Open Audience preview modal and verify identical preset parity
  await page.locator('[data-testid="audience-btn"]').click();
  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible();

  const modalStage = audienceModal.locator('.focusflow-stage');
  const modalBackdropLayer = audienceModal.locator('#_ff_backdrop');
  await expect(modalStage).toHaveAttribute('data-backdrop', 'blueprint-dark');
  await expect(modalBackdropLayer).toHaveAttribute('data-backdrop', 'blueprint-dark');

  await page.locator('[data-testid="close-audience-btn"]').click();
  await expect(audienceModal).toBeHidden();
}

test.describe('Studio Backdrop Layer & Presets E2E (ISS-16-A)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('switches none/obsidian/frosted/blueprint-dark presets consistently across Studio canvas and Audience player', async ({
    page,
  }) => {
    await verifyStudioBackdropPresetSwitchingAndSync(page);
  });
});
