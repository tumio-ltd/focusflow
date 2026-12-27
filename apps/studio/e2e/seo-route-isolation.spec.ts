import { expect, test, type Page } from '@playwright/test';

const TARGET_BASE_URL = process.env.SEO_TARGET_URL || '';
const EXPECTED_CANONICAL = 'https://focusflow.tumio.site/';
const EXPECTED_DEFAULT_TITLE = 'FocusFlow Studio - 现代化架构图与视觉故事板创作工作台';
const EXPECTED_OG_IMAGE = 'https://assets.tumio.site/focusflow/docs/focusflow_workflow_light_en.png';

function targetUrl(path: string): string {
  return TARGET_BASE_URL ? `${TARGET_BASE_URL}${path}` : path;
}

async function assertNoindexWithoutCanonical(page: Page): Promise<void> {
  await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
}

async function verifyRootSeoAndReturnFlow(page: Page): Promise<void> {
  await page.goto(targetUrl('/'), { waitUntil: 'domcontentloaded' });

  const hostname = new URL(page.url()).hostname;
  const isStagingOrPreview = hostname.startsWith('stage-') || hostname.endsWith('.pages.dev');

  // Verify static JSON-LD & OG image in head
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', EXPECTED_OG_IMAGE);
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  expect(jsonLdText).toBeTruthy();
  const jsonLd = JSON.parse(jsonLdText!) as Record<string, unknown>;
  expect(jsonLd['@id']).toBe('https://www.tumio.site/#focusflow');
  expect((jsonLd['publisher'] as Record<string, unknown>)?.['@id']).toBe('https://www.tumio.site/#organization');

  if (isStagingOrPreview) {
    await assertNoindexWithoutCanonical(page);
  } else {
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', EXPECTED_CANONICAL);
    await expect(page).toHaveTitle(EXPECTED_DEFAULT_TITLE);
  }

  // Navigate to /login -> verify noindex & canonical removal
  const loginRes = await page.goto(targetUrl('/login'), { waitUntil: 'domcontentloaded' });
  if (isStagingOrPreview && loginRes) {
    expect(loginRes.headers()['x-robots-tag']).toContain('noindex');
  }
  await assertNoindexWithoutCanonical(page);

  // Return to / via UI back-to-workbench button -> verify restoration on production/localhost
  await page.locator('header button').first().click();
  await page.waitForURL((url) => url.pathname === '/');

  if (isStagingOrPreview) {
    await assertNoindexWithoutCanonical(page);
  } else {
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', EXPECTED_CANONICAL);
    await expect(page).toHaveTitle(EXPECTED_DEFAULT_TITLE);
  }
}

async function verifyProtectedRoutesNoindex(page: Page): Promise<void> {
  for (const routePath of [
    '/register',
    '/pricing',
    '/billing',
    '/checkout',
    '/?pricing=1',
    '/share/demo-project',
    '/embed/demo-slug',
  ]) {
    await page.goto(targetUrl(routePath), { waitUntil: 'domcontentloaded' });
    await assertNoindexWithoutCanonical(page);
  }
}

async function verifyAdminFallbackNoindex(page: Page): Promise<void> {
  if (!TARGET_BASE_URL) return;
  const adminUrl = TARGET_BASE_URL.includes('stage-focusflow')
    ? 'https://stage-admin.tumio.site/'
    : 'https://admin.tumio.site/';
  const res = await page.goto(adminUrl, { waitUntil: 'domcontentloaded' });
  expect(res?.headers()['x-robots-tag']).toContain('noindex');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
}

test.describe('FocusFlow Studio Route SEO & Staging Isolation', () => {
  test('should verify root SEO metadata and return-to-root restoration from /login', async ({ page }) => {
    await verifyRootSeoAndReturnFlow(page);
  });

  test('should enforce noindex and canonical removal across auth, billing, modal query, and share routes', async ({
    page,
  }) => {
    await verifyProtectedRoutesNoindex(page);
  });

  test('should verify Admin domain X-Robots-Tag and HTML noindex when targeting live Staging/Prod', async ({
    page,
  }) => {
    await verifyAdminFallbackNoindex(page);
  });
});
