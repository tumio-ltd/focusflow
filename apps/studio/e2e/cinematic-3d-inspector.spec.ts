import { test, expect, Page } from '@playwright/test';

async function verifyCinematic3DInspectorControlsAndPreviewSync(page: Page): Promise<void> {
  const inspector = page.locator('[data-testid="inspector"]');
  const motionSelector = inspector.locator('[data-testid="motion-profile-selector"]');
  await expect(motionSelector).toBeVisible();

  // 1. Default template without explicit motionProfile defaults cleanly to 'classic' with 3D controls hidden
  await expect(inspector.locator('[data-testid="motion-profile-btn-classic"]')).toHaveClass(/bg-primary/);
  await expect(inspector.locator('[data-testid="cinematic-3d-controls"]')).toBeHidden();

  // 2. Switch to Smooth Arc (W-Curve) -> still keeps 3D controls hidden
  await motionSelector.locator('[data-testid="motion-profile-btn-smooth"]').click();
  await expect(inspector.locator('[data-testid="motion-profile-btn-smooth"]')).toHaveClass(/bg-primary/);
  await expect(inspector.locator('[data-testid="cinematic-3d-controls"]')).toBeHidden();

  // 3. Switch to Cinematic 3D -> reveals gimbal tilt & Z-parallax sliders
  await motionSelector.locator('[data-testid="motion-profile-btn-cinematic"]').click();
  await expect(inspector.locator('[data-testid="motion-profile-btn-cinematic"]')).toHaveClass(/bg-primary/);
  const controls3D = inspector.locator('[data-testid="cinematic-3d-controls"]');
  await expect(controls3D).toBeVisible();

  // 4. Open Audience preview modal and verify FocusFlowPlayer activates GPU 3D compositor pipeline
  await page.locator('[data-testid="audience-btn"]').click();
  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible();

  const modalViewport = audienceModal.locator('#_ff_viewport');
  await expect(modalViewport).toHaveAttribute('data-cinematic-3d', 'true');
  await expect(audienceModal.locator('#_ff_sheen')).toBeAttached();

  await page.locator('[data-testid="close-audience-btn"]').click();
  await expect(audienceModal).toBeHidden();
}

test.describe('Cinematic 3D Inspector Toggle & Preview Sync E2E (ISS-15-D)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('switches classic/smooth/cinematic profiles in RightInspector and propagates to Audience preview', async ({
    page,
  }) => {
    await verifyCinematic3DInspectorControlsAndPreviewSync(page);
  });
});
