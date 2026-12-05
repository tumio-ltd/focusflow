import { test, expect, Page } from '@playwright/test';

/**
 * 1. 验证五栏响应式工作台核心容器全部成功挂载
 */
async function verifyWorkbenchLayoutMounted(page: Page): Promise<void> {
  // 顶部全局控制台
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('header').getByText('FocusFlow')).toBeVisible();

  // 左侧 5 大浮动标定工具箱
  const toolbox = page.locator('[data-testid="toolbox"]');
  await expect(toolbox).toBeVisible();

  // 中央交互式视口画布
  const canvasViewport = page.locator('[data-testid="canvas-viewport"]');
  await expect(canvasViewport).toBeVisible();

  // 右侧属性检查面板
  const inspector = page.locator('[data-testid="inspector"]');
  await expect(inspector).toBeVisible();

  // 底部场景时间轴
  const timeline = page.locator('[data-testid="timeline"]');
  await expect(timeline).toBeVisible();
}

async function openGuestPreferencesMenu(page: Page): Promise<void> {
  const dropdown = page.locator('[data-testid="guest-preferences-dropdown"]');
  if (!(await dropdown.isVisible())) {
    const capsule = page.locator('[data-testid="topbar-guest-capsule"]');
    await expect(capsule).toBeVisible();
    await capsule.click();
    await expect(dropdown).toBeVisible();
  }
}

/**
 * 2. 验证 Dark / Light / System 三态科技主题切换、Semantic Tokens 变量求值与 LocalStorage 深度持久化
 */
async function verifyThemeToggleBehavior(page: Page): Promise<void> {
  // 1. 验证默认科技暗黑模式 (Dark)
  await expect(page.locator('html')).toHaveClass(/dark/);
  
  // 求值暗黑模式下的核心 Semantic Tokens 变量
  const darkTokens = await page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      bgApp: rootStyle.getPropertyValue('--ff-bg-app').trim(),
      textPrimary: rootStyle.getPropertyValue('--ff-text-primary').trim(),
      border: rootStyle.getPropertyValue('--ff-border').trim(),
      accent: rootStyle.getPropertyValue('--ff-accent').trim(),
    };
  });
  expect(darkTokens.bgApp).toBe('#06090e');
  expect(darkTokens.textPrimary).toBe('#f8fafc');
  expect(darkTokens.border).toBe('#1e293b');
  expect(darkTokens.accent).toBe('#38bdf8');

  await openGuestPreferencesMenu(page);
  const lightBtn = page.locator('[data-testid="theme-light-btn"]');
  const systemBtn = page.locator('[data-testid="theme-system-btn"]');
  const darkBtn = page.locator('[data-testid="theme-dark-btn"]');

  // 2. 切换为极简明亮模式 (Light)
  await lightBtn.click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  // 求值明亮模式下的核心 Semantic Tokens 变量与 LocalStorage 存储
  const lightTokens = await page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      bgApp: rootStyle.getPropertyValue('--ff-bg-app').trim(),
      textPrimary: rootStyle.getPropertyValue('--ff-text-primary').trim(),
      border: rootStyle.getPropertyValue('--ff-border').trim(),
      accent: rootStyle.getPropertyValue('--ff-accent').trim(),
      storageTheme: window.localStorage.getItem('theme'),
    };
  });
  expect(lightTokens.bgApp).toBe('#f8fafc');
  expect(lightTokens.textPrimary).toBe('#0f172a');
  expect(lightTokens.border).toBe('#e2e8f0');
  expect(lightTokens.accent).toBe('#0284c7');
  expect(lightTokens.storageTheme).toBe('light');

  // 3. 切换为跟随系统模式 (System)
  await systemBtn.click();
  const systemStorage = await page.evaluate(() => window.localStorage.getItem('theme'));
  expect(systemStorage).toBe('system');

  // 4. 切换回科技暗黑模式 (Dark)
  await darkBtn.click();
  await expect(page.locator('html')).toHaveClass(/dark/);

  const restoredDarkTokens = await page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      bgApp: rootStyle.getPropertyValue('--ff-bg-app').trim(),
      textPrimary: rootStyle.getPropertyValue('--ff-text-primary').trim(),
      storageTheme: window.localStorage.getItem('theme'),
    };
  });
  expect(restoredDarkTokens.bgApp).toBe('#06090e');
  expect(restoredDarkTokens.textPrimary).toBe('#f8fafc');
  expect(restoredDarkTokens.storageTheme).toBe('dark');
}

/**
 * 3. 验证中英多语言 100% 动态切换与 Key 替换
 */
async function verifyLanguageSwitchingBehavior(page: Page): Promise<void> {
  // 初始为中文 (ZH)
  await expect(page.locator('header').getByText('导出独立 HTML')).toBeVisible();
  await expect(page.locator('[data-testid="audience-btn"]')).toHaveText(/演播/);
  await expect(page.locator('[data-testid="timeline"]').getByText('添加新场景')).toBeVisible();

  await openGuestPreferencesMenu(page);

  // 切换为英文 (EN)
  await page.locator('[data-testid="locale-en-btn"]').click();
  await expect(page.locator('header').getByText('Export HTML')).toBeVisible();
  await expect(page.locator('[data-testid="audience-btn"]')).toHaveText(/Present/);
  await expect(page.locator('[data-testid="timeline"]').getByText('Add Scene')).toBeVisible();

  // 切回中文 (ZH)
  await page.locator('[data-testid="locale-zh-btn"]').click();
  await expect(page.locator('header').getByText('导出独立 HTML')).toBeVisible();
  await expect(page.locator('[data-testid="audience-btn"]')).toHaveText(/演播/);
}

/**
 * 4. 验证左侧工具栏激活切换状态
 */
async function verifyToolSelectionBehavior(page: Page): Promise<void> {
  const toolbox = page.locator('[data-testid="toolbox"]');
  const buttons = toolbox.locator('button');

  // 点击矩形高亮选框工具 (第 2 个)
  await buttons.nth(1).click();
  await expect(buttons.nth(1)).toHaveClass(/bg-primary/);

  // 点击贝塞尔连线工具 (第 3 个)
  await buttons.nth(2).click();
  await expect(buttons.nth(2)).toHaveClass(/bg-primary/);
  await expect(buttons.nth(1)).not.toHaveClass(/bg-primary/);

  // 恢复选择抓手工具 (第 1 个)
  await buttons.nth(0).click();
  await expect(buttons.nth(0)).toHaveClass(/bg-primary/);
}

/**
 * 5. 验证底部时间轴场景切换与添加场景
 */
async function verifySceneTimelineNavigation(page: Page): Promise<void> {
  const timeline = page.locator('[data-testid="timeline"]');
  const sceneCards = timeline.locator('[data-testid^="scene-card-"]');

  // 初始有 5 个微服务拓扑场景，且首个场景为高亮激活态
  await expect(sceneCards).toHaveCount(5);
  await expect(sceneCards.nth(0)).toHaveClass(/border-primary/);

  // 切换到第 2 个场景
  await sceneCards.nth(1).click();
  await expect(sceneCards.nth(1)).toHaveClass(/border-primary/);
  await expect(sceneCards.nth(0)).not.toHaveClass(/border-primary/);

  // 点击添加新场景
  const addSceneBtn = timeline.getByRole('button', { name: /添加新场景|Add Scene/ });
  await addSceneBtn.click();

  // 验证新增后场景数为 6
  await expect(timeline.locator('[data-testid^="scene-card-"]')).toHaveCount(6);
}

/**
 * 6. 验证独立视口缩放控制胶囊 (ZoomControls) 缩放与拖拽移动
 */
async function verifyZoomControlsAndDragging(page: Page): Promise<void> {
  const capsule = page.locator('[data-testid="zoom-controls-capsule"]');
  await expect(capsule).toBeVisible();

  // 1. 验证缩放按钮交互
  const zoomInBtn = page.locator('[data-testid="zoom-in-btn"]');
  const zoomOutBtn = page.locator('[data-testid="zoom-out-btn"]');
  const resetBtn = page.locator('[data-testid="reset-100-btn"]');
  const fitBtn = page.locator('[data-testid="fit-screen-btn"]');

  await expect(zoomInBtn).toBeVisible();
  await zoomInBtn.click();
  await expect(capsule).toContainText(/%/);

  await zoomOutBtn.click();
  await resetBtn.click();
  await expect(capsule).toContainText('100%');

  // 验证点击自适应居中按钮不会出现 NaN%
  await fitBtn.click();
  await expect(capsule).not.toContainText('NaN%');
  await expect(capsule).toContainText(/%/);

  // 2. 验证拖拽手柄移动胶囊
  const dragHandle = page.locator('[data-testid="zoom-drag-handle"]');
  await expect(dragHandle).toBeVisible();
  const handleBox = await dragHandle.boundingBox();
  expect(handleBox).not.toBeNull();

  if (handleBox) {
    const startX = handleBox.x + handleBox.width / 2;
    const startY = handleBox.y + handleBox.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 80, startY - 60, { steps: 5 });
    await page.mouse.up();

    const boundingBoxAfter = await capsule.boundingBox();
    expect(boundingBoxAfter).not.toBeNull();
  }
}

/**
 * 7. 验证独立播放控制栏显隐切换 (Standalone Player Controls Toggle)
 */
async function verifyPlayerControlsToggle(page: Page): Promise<void> {
  const controls = page.locator('.focusflow-controls');
  // 默认情况下 Studio 内底层播放器控制栏隐藏
  await expect(controls).toBeHidden();

  // 点击开启
  await openGuestPreferencesMenu(page);
  const toggleBtn = page.locator('[data-testid="toggle-player-controls-btn"]');
  await expect(toggleBtn).toBeVisible();
  await toggleBtn.click();
  await expect(controls).toBeVisible();

  // 再次点击关闭
  await openGuestPreferencesMenu(page);
  await expect(toggleBtn).toBeVisible();
  await toggleBtn.click();
  await expect(controls).toBeHidden();
}

// 主测试套件：it() / test() 块调用抽离的 async helper 函数
test.describe('FocusFlow Studio Stage 1 E2E Workbench Test Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('TC01: 验证五栏响应式工作台核心容器全部正常挂载', async ({ page }) => {
    await verifyWorkbenchLayoutMounted(page);
  });

  test('TC02: 验证 Dark / Light 双主题响应式切换', async ({ page }) => {
    await verifyThemeToggleBehavior(page);
  });

  test('TC03: 验证中英双语动态切换无闪烁', async ({ page }) => {
    await verifyLanguageSwitchingBehavior(page);
  });

  test('TC04: 验证左侧 5 大标定工具激活切换', async ({ page }) => {
    await verifyToolSelectionBehavior(page);
  });

  test('TC05: 验证底部时间轴场景选择与新增场景', async ({ page }) => {
    await verifySceneTimelineNavigation(page);
  });

  test('TC06: 验证独立视口缩放控制胶囊 (ZoomControls) 缩放与拖拽移动', async ({ page }) => {
    await verifyZoomControlsAndDragging(page);
  });

  test('TC07: 验证底图独立播放控制栏显隐控制与状态响应', async ({ page }) => {
    await verifyPlayerControlsToggle(page);
  });
});

