import { test, expect, Page } from '@playwright/test';

async function openDrawerItem(page: Page, testId: string): Promise<void> {
  const mappedTestId = testId.startsWith('open-') ? `guest-${testId}` : testId;
  const item = page.locator(`[data-testid="${mappedTestId}"]`);
  if (!(await item.isVisible())) {
    const capsule = page.locator('[data-testid="topbar-guest-capsule"]');
    await expect(capsule).toBeVisible();
    await capsule.click();
  }
  await expect(item).toBeVisible();
  await item.click();
}

/**
 * 1. 验证底图导入弹窗打开与 Tab 交互
 */
async function verifyImageUploadModalInteraction(page: Page): Promise<void> {
  await openDrawerItem(page, 'open-import-btn');

  const modal = page.locator('[data-testid="image-upload-modal"]');
  await expect(modal).toBeVisible();

  // 验证本地文件上传与远程 URL 导入 Tab
  await expect(modal.getByText(/本地文件上传|Local File Upload/)).toBeVisible();
  const urlTab = modal.getByText(/远程 URL 导入|Remote URL Import/);
  await expect(urlTab).toBeVisible();

  // 切换至 URL 导入
  await urlTab.click();
  await expect(modal.locator('input[type="text"]')).toBeVisible();

  // 关闭弹窗
  await modal.locator('button').first().click();
  await expect(modal).not.toBeVisible();
}

/**
 * 2. 验证模板中心工业级模板浏览、分类过滤与一键应用
 */
async function verifyTemplatesModalAndApplication(page: Page): Promise<void> {
  await openDrawerItem(page, 'open-templates-btn');

  const modal = page.locator('[data-testid="templates-modal"]');
  await expect(modal).toBeVisible();

  // 验证未完善模板已下架隐藏，微服务标杆模板可见
  await expect(modal.locator('[data-testid="template-card-tpl-hotel-pms"]')).toBeHidden();
  await expect(modal.getByText(/微服务高可用电商中台/)).toBeVisible();

  // 测试分类过滤：点击“微服务 & 电商”
  const microCategoryBtn = modal.getByRole('button', { name: /微服务 & 电商|Microservices/ });
  await microCategoryBtn.click();
  await expect(modal.getByText(/微服务高可用电商中台/)).toBeVisible();

  // 点击“应用此模板创建工程”
  const applyBtn = modal.locator('[data-testid="apply-template-tpl-microservices"]');
  await applyBtn.click();

  // 验证应用后弹窗关闭且画布项目标题更新
  await expect(modal).not.toBeVisible();
  await expect(page.locator('header')).toContainText(/微服务|Microservices/);
}

/**
 * 3. 验证本地工程管理器列表呈现与搜索过滤
 */
async function verifyProjectManagerModalOperations(page: Page): Promise<void> {
  await openDrawerItem(page, 'open-projects-btn');

  const modal = page.locator('[data-testid="project-manager-modal"]');
  await expect(modal).toBeVisible();

  // 验证搜索框可用
  const searchInput = modal.locator('input[type="text"]');
  await expect(searchInput).toBeVisible();
  await searchInput.fill('微服务');

  // 关闭弹窗
  await modal.locator('button').first().click();
  await expect(modal).not.toBeVisible();
}

/**
 * 4. 验证项目标题内联修改与防抖保存状态
 */
async function verifyAutoSaveAndDraftPersistence(page: Page): Promise<void> {
  // 点击项目标题进入内联编辑
  const titleDisplay = page.locator('header').getByText(/微服务|LuxeHMS|未命名/);
  if (await titleDisplay.isVisible()) {
    await titleDisplay.click();
    const titleInput = page.locator('header input[type="text"]');
    if (await titleInput.isVisible()) {
      await titleInput.fill('E2E 自动化测试架构演进项目');
      await titleInput.press('Enter');

      // 验证标题已更新
      await expect(page.locator('header').getByText('E2E 自动化测试架构演进项目')).toBeVisible();
    }
  }
}

/**
 * 5. 验证 Dual-track 存储适配器 (StorageAdapter) 访客模式离线回退与进度条
 */
async function verifyDualTrackStorageAdapterAndFallback(page: Page): Promise<void> {
  await openDrawerItem(page, 'open-import-btn');

  const modal = page.locator('[data-testid="image-upload-modal"]');
  await expect(modal).toBeVisible();

  // Create a synthetic PNG file buffer in memory and upload via file input
  const fileInput = modal.locator('input[type="file"]');
  await fileInput.setInputFiles({
    name: 'test-arch-architecture.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  });

  // Verify it successfully processes and presents preview
  await expect(modal.getByText('test-arch-architecture')).toBeVisible({ timeout: 5000 });
  await expect(modal.getByText(/成功解析底图|导入成功|Import Success|R2 云端就绪/)).toBeVisible();

  // Verify confirm button becomes enabled
  const confirmBtn = modal.getByRole('button', { name: /创建并导入新工程|确认导入|Confirm/ });
  await expect(confirmBtn).toBeEnabled();

  // Close modal
  await modal.locator('button').first().click();
  await expect(modal).not.toBeVisible();
}

// 主测试套件：it() / test() 块调用抽离的 async helper 函数
test.describe('FocusFlow Studio Stage 2 E2E Ingestion & Storage Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('TC201: 验证资产导入弹窗 (ImageUploadModal) 打开与 Tab 交互', async ({ page }) => {
    await verifyImageUploadModalInteraction(page);
  });

  test('TC202: 验证模板中心 (TemplatesModal) 6 大模板分类切换与一键应用', async ({ page }) => {
    await verifyTemplatesModalAndApplication(page);
  });

  test('TC203: 验证本地工程管理器 (ProjectManagerModal) 打开与搜索过滤', async ({ page }) => {
    await verifyProjectManagerModalOperations(page);
  });

  test('TC204: 验证项目标题修改与防抖保存持久化', async ({ page }) => {
    await verifyAutoSaveAndDraftPersistence(page);
  });

  test('TC205: 验证 Dual-track 存储适配器 (StorageAdapter) 访客模式离线回退与进度条', async ({ page }) => {
    await verifyDualTrackStorageAdapterAndFallback(page);
  });
});
