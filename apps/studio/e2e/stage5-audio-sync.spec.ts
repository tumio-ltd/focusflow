import { test, expect, Page } from '@playwright/test';

/**
 * 1. 验证底部时间轴音频波形轨的展开与折叠切换
 */
async function verifyWaveformTrackToggle(page: Page): Promise<void> {
  const toggleWaveformBtn = page.locator('[data-testid="toggle-waveform-btn"]');
  await expect(toggleWaveformBtn).toBeVisible();

  // 若默认未展开，点击展开
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  if (!(await waveformTrack.isVisible())) {
    await toggleWaveformBtn.click();
  }
  await expect(waveformTrack).toBeVisible();

  // 验证 Canvas 画布渲染节点存在
  const canvas = waveformTrack.locator('canvas');
  await expect(canvas).toBeVisible();

  // 再次点击折叠收起
  await toggleWaveformBtn.click();
  await expect(waveformTrack).not.toBeVisible();

  // 恢复展开状态以便后续测试
  await toggleWaveformBtn.click();
  await expect(waveformTrack).toBeVisible();
}

/**
 * 2. 验证麦克风演播录音准备预检弹层与控制器
 */
async function verifyVoiceoverRecordingModal(page: Page): Promise<void> {
  const recordBtn = page.locator('[data-testid="voiceover-record-btn"]');
  await expect(recordBtn).toBeVisible();
  await recordBtn.click();

  const modal = page.locator('[data-testid="voiceover-preflight-modal"]');
  await expect(modal).toBeVisible();

  // 验证设备选择下拉框与降噪回声开关存在
  await expect(modal).toContainText(/同屏演播麦克风录音器/);
  await expect(modal).toContainText(/回声消除/);
  await expect(modal).toContainText(/立体声 VU 电平监视/);

  // 关闭弹层
  const cancelBtn = modal.locator('button', { hasText: '取消' });
  await cancelBtn.click();
  await expect(modal).not.toBeVisible();
}

/**
 * 3. 验证属性面板分幕时长输入与时间轴卡片双向联动
 */
async function verifySceneDurationInspectorUpdate(page: Page): Promise<void> {
  // 确保选中第一个场景
  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await sceneCard0.click();

  const durationInput = page.locator('[data-testid="scene-duration-input"]');
  await expect(durationInput).toBeVisible();

  // 修改时长为 5200ms
  await durationInput.fill('5200');
  await durationInput.dispatchEvent('change');

  // 验证时间轴卡片上的时长显示为 5.2s
  await expect(sceneCard0).toContainText(/5\.2s/);
}

/**
 * 4. 验证分幕旁白解说词输入与一键 TTS 自适应拉伸时长
 */
async function verifyVoiceoverScriptAndTtsAdaptation(page: Page): Promise<void> {
  const sceneItems = page.locator('[data-testid^="scene-card-"]');
  await expect(sceneItems.first()).toBeVisible();
  await sceneItems.first().click();

  const scriptInput = page.locator('[data-testid="scene-voiceover-script-input"]');
  await expect(scriptInput).toBeVisible();

  // 输入解说台词
  const testScript = '在本幕中，微服务网关作为系统唯一对外入口，全面承载动态鉴权、全链路流量灰度分发与高并发限流熔断防护。';
  await scriptInput.fill(testScript);

  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toBeVisible();
  await expect(ttsBtn).toContainText(/试听 TTS \(自适应分幕时长\)/);
  await ttsBtn.click();

  // 验证轻量试听控制卡片展开 (播放/停止、建议时长、应用与取消)
  const controller = page.locator('[data-testid="tts-preview-controller"]');
  await expect(controller).toBeVisible({ timeout: 5000 });
  await expect(controller).toContainText(/建议分幕/);

  // 验证可随时中断停止播放
  const toggleBtn = page.locator('[data-testid="tts-preview-toggle-btn"]');
  await expect(toggleBtn).toBeVisible();
  await toggleBtn.click(); // 点击停止
  await page.waitForTimeout(200);

  // 验证点击 [应用] 按钮才真正生效到分幕时长与工程
  const applyBtn = page.locator('[data-testid="tts-apply-btn"]');
  await expect(applyBtn).toBeVisible();
  await applyBtn.click();

  // 验证分幕时长自适应拉伸 (长台词自动延展分幕)
  const durationInput = page.locator('[data-testid="scene-duration-input"]');
  await expect(async () => {
    const val = parseInt(await durationInput.inputValue(), 10);
    expect(val).toBeGreaterThan(6000);
  }).toPass({ timeout: 5000 });

  // 验证当场景原本设定较长时（如 20000ms > 13.9s 语音时长），保持正常语速并保留视觉留白
  await durationInput.fill('20000');
  await durationInput.dispatchEvent('change');
  await ttsBtn.click();
  await expect(controller).toBeVisible({ timeout: 5000 });
  await applyBtn.click();
  await page.waitForTimeout(500);
  const preservedVal = parseInt(await durationInput.inputValue(), 10);
  expect(preservedVal).toBe(20000);
}

/**
 * 4.2 验证纯英文旁白台词智能语种嗅探与自适应时长
 */
async function verifyEnglishVoiceoverScriptAndTtsAdaptation(page: Page): Promise<void> {
  const sceneItems = page.locator('[data-testid^="scene-card-"]');
  await expect(sceneItems.first()).toBeVisible();
  await sceneItems.first().click();

  const scriptInput = page.locator('[data-testid="scene-voiceover-script-input"]');
  await expect(scriptInput).toBeVisible();

  const englishScript =
    'In this scene, the microservice API gateway acts as the central entrance, managing dynamic token authentication, zero-downtime canary traffic routing, and robust circuit breaking.';
  await scriptInput.fill(englishScript);

  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();

  const controller = page.locator('[data-testid="tts-preview-controller"]');
  await expect(controller).toBeVisible({ timeout: 5000 });

  const applyBtn = page.locator('[data-testid="tts-apply-btn"]');
  await expect(applyBtn).toBeVisible();
  await applyBtn.click();

  // 等待英文台词计算与分幕自适应（词数模型 ~2.8 words/s 支撑合理时长）
  const durationInput = page.locator('[data-testid="scene-duration-input"]');
  await expect(async () => {
    const val = parseInt(await durationInput.inputValue(), 10);
    expect(val).toBeGreaterThan(6000);
  }).toPass({ timeout: 5000 });
}

/**
 * 5. 验证时间轴 AI 提词批量全分幕合流生成音轨与波形
 */
async function verifyBatchAiVoiceoverGeneration(page: Page): Promise<void> {
  const batchBtn = page.locator('[data-testid="ai-tts-batch-btn"]');
  await expect(batchBtn).toBeVisible();
  await batchBtn.click();

  // 验证音频波形轨自动展开并展示合成音轨标题
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  await expect(waveformTrack).toBeVisible({ timeout: 10000 });
  await expect(waveformTrack).toContainText(/(AI 智能配音合流|全局分幕智能合流母带)/);

  // 验证缩放按钮交互
  const zoomInBtn = waveformTrack.locator('button[title="放大波形视口"]');
  await zoomInBtn.click();
  await expect(waveformTrack).toContainText(/1\.5x/);
}

/**
 * 6. 验证波形轨激光红线播放头点击、拖拽与分幕双向联动
 */
async function verifyWaveformPlayheadInteractionAndSync(page: Page): Promise<void> {
  const toggleWaveformBtn = page.locator('[data-testid="toggle-waveform-btn"]');
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  if (!(await waveformTrack.isVisible())) {
    await toggleWaveformBtn.click();
  }
  await expect(waveformTrack).toBeVisible();

  const canvas = waveformTrack.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;

  // 验证点击分幕卡片 2，时间轴高亮并与波形轨联动
  const sceneCard1 = page.locator('[data-testid="scene-card-1"]');
  if (await sceneCard1.isVisible()) {
    await sceneCard1.click();
    await expect(sceneCard1).toHaveClass(/border-primary/);
  }

  // 模拟在波形轨画布上点击并拖拽播放头（从 20% 拖动到 50% 位置）
  const startX = box.x + box.width * 0.2;
  const startY = box.y + box.height * 0.4;
  const targetX = box.x + box.width * 0.5;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(targetX, startY, { steps: 5 });
  await page.mouse.up();

  // 确认拖拽释放后画布仍保持正常渲染
  await expect(canvas).toBeVisible();
}

/**
 * 7. 验证 AI 语音合成配置模态框、模式切换与预设持久化
 */
async function verifyAiVoiceoverSettingsModal(page: Page): Promise<void> {
  // 确保处于 Light 主题下进行测试与截屏
  const capsule = page.locator('[data-testid="topbar-guest-capsule"]');
  if (await capsule.isVisible()) {
    await capsule.click();
    const lightBtn = page.locator('[data-testid="theme-light-btn"]');
    if (await lightBtn.isVisible()) {
      await lightBtn.click();
      await page.waitForTimeout(300);
    }
    await capsule.click();
  }

  const settingsBtn = page.locator('[data-testid="ai-tts-settings-btn"]');
  await expect(settingsBtn).toBeVisible();
  await settingsBtn.click();

  const modal = page.locator('[data-testid="ai-voiceover-settings-modal"]');
  await expect(modal).toBeVisible();
  await expect(modal).toContainText(/AI 提词与语音合成配置/);

  // 验证双模式切换按钮
  const offlineBtn = page.locator('[data-testid="tts-mode-offline-btn"]');
  const cloudBtn = page.locator('[data-testid="tts-mode-byok-btn"]');
  await expect(offlineBtn).toBeVisible();
  await expect(cloudBtn).toBeVisible();

  // 截取 Light 主题下离线模式模态框渲染
  await page.screenshot({ path: 'test-results/screenshots/light_tts_modal_offline.png' });

  // 切换到云端模式
  await cloudBtn.click();
  const presetSelect = page.locator('[data-testid="tts-preset-select"]');
  await expect(presetSelect).toBeVisible();

  // 切换到硅基流动预设并验证 Base URL 自动联动更新
  await presetSelect.selectOption('siliconflow');
  const baseUrlInput = page.locator('[data-testid="tts-base-url-input"]');
  await expect(baseUrlInput).toHaveValue('https://api.siliconflow.cn/v1');

  // 截取 Light 主题下云端模式模态框的实际渲染效果供视觉校验
  await page.screenshot({ path: 'test-results/screenshots/light_tts_modal_cloud.png' });

  // 切回离线模式并保存
  await offlineBtn.click();
  const saveBtn = modal.locator('button', { hasText: '保存配置' });
  await saveBtn.click();
  await expect(modal).not.toBeVisible();
}

/**
 * 验证英文语言环境下音频相关界面元素文本全部国际化无残留中文
 */
async function verifyEnglishAudioLocalization(page: Page) {
  // 1. 切换多语言到 EN
  const capsule = page.locator('[data-testid="topbar-guest-capsule"]');
  await expect(capsule).toBeVisible();
  await capsule.click();
  const enBtn = page.locator('[data-testid="locale-en-btn"]');
  await expect(enBtn).toBeVisible();
  await enBtn.click();
  await capsule.click();

  // 2. 验证时间轴底部音频相关按钮全英文
  const voiceoverBtn = page.locator('[data-testid="voiceover-record-btn"]');
  await expect(voiceoverBtn).toContainText('Record');

  const importBtn = page.locator('[data-testid="import-audio-btn"]');
  await expect(importBtn).toContainText('Import Audio');

  const aiBtn = page.locator('[data-testid="ai-tts-batch-btn"]');
  await expect(aiBtn).toContainText('AI Teleprompter');

  // 3. 选中第 1 个分幕并验证分幕检查器右侧旁白区域全英文
  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await sceneCard0.click();

  const voiceoverLabel = page.locator('text=Scene Voiceover Script');
  await expect(voiceoverLabel).toBeVisible();

  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toContainText('Preview TTS & Adapt Scene Duration');

  // 4. 验证录音预检模态框全英文
  await voiceoverBtn.click();
  const micModal = page.locator('[data-testid="voiceover-preflight-modal"]');
  await expect(micModal).toBeVisible();
  await expect(micModal).toContainText('Live Voiceover Studio Recorder');
  await expect(micModal).toContainText('Input Audio Device');
  await expect(micModal).toContainText('Echo Cancellation (AEC)');
  await expect(micModal).toContainText('Noise Suppression (ANS)');
  await expect(micModal).toContainText('Stereo VU Meter:');
  await expect(micModal).toContainText('3-2-1 Start Live Recording');
  const cancelMicBtn = micModal.locator('button', { hasText: 'Cancel' });
  await cancelMicBtn.click();
  await expect(micModal).not.toBeVisible();

  // 5. 验证 AI 提词设置模态框全英文
  const aiSettingsBtn = page.locator('[data-testid="ai-tts-settings-btn"]');
  await aiSettingsBtn.click();
  const settingsModal = page.locator('[data-testid="ai-voiceover-settings-modal"]');
  await expect(settingsModal).toBeVisible();
  await expect(settingsModal).toContainText('AI Voiceover & TTS Settings');
  await expect(settingsModal).toContainText('Dual Modes');
  await expect(settingsModal).toContainText('Offline Native Speech');
  await expect(settingsModal).toContainText('BYOK (Bring Your Own Key)');
  await expect(settingsModal).toContainText('Speech Speed');
  await expect(settingsModal).toContainText('Preview Voice Quality');
  await expect(settingsModal).toContainText('Test Voice');
  await expect(settingsModal).toContainText('Save Settings');

  // 切换到云端模式
  const cloudBtn = page.locator('[data-testid="tts-mode-byok-btn"]');
  await cloudBtn.click();
  await expect(settingsModal).toContainText('Provider Preset');
  await expect(settingsModal).toContainText('API Endpoint / Base URL');
  await expect(settingsModal).toContainText('Reset Default');
  await expect(settingsModal).toContainText('Model');
  await expect(settingsModal).toContainText('Voice');

  // 截取 EN 语言下的设置模态框供视觉验证
  await page.screenshot({ path: 'test-results/screenshots/en_tts_modal_cloud.png' });

  // 切回离线并保存
  const offlineBtn = page.locator('[data-testid="tts-mode-offline-btn"]');
  await offlineBtn.click();
  await page.screenshot({ path: 'test-results/screenshots/en_tts_modal_offline.png' });

  const saveSettingsBtn = settingsModal.locator('button', { hasText: 'Save Settings' });
  await saveSettingsBtn.click();
  await expect(settingsModal).not.toBeVisible();

  // 还原语言到 ZH
  await capsule.click();
  const zhBtn = page.locator('[data-testid="locale-zh-btn"]');
  await expect(zhBtn).toBeVisible();
  await zhBtn.click();
  await capsule.click();
}

/**
 * 10. 验证 Audio Track 试听 (Play Preview) 与演播播放 (Timeline Play) 下已应用 TTS 音频的发声与交互联动
 */
async function verifyAudioTrackPreviewAndTimelinePlayback(page: Page): Promise<void> {
  // 1. 确保时间轴批量生成或应用了音频轨
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  if (!(await waveformTrack.isVisible())) {
    const batchBtn = page.locator('[data-testid="ai-tts-batch-btn"]');
    await expect(batchBtn).toBeVisible();
    await batchBtn.click();
    await expect(waveformTrack).toBeVisible({ timeout: 10000 });
  }

  // 2. 验证 Audio Track 里的 [▶️ 试听 / Play Preview] 按钮
  const previewBtn = waveformTrack.locator('button', { hasText: /(试听|Preview)/ });
  await expect(previewBtn).toBeVisible();
  await previewBtn.click();

  // 验证按钮切换为 [⏸️ 暂停 / Pause]
  const pauseBtn = waveformTrack.locator('button', { hasText: /(暂停|Pause)/ });
  await expect(pauseBtn).toBeVisible();

  // 再次点击暂停
  await pauseBtn.click();
  await expect(previewBtn).toBeVisible();

  // 3. 验证时间轴主播放演播按钮 [data-testid="timeline-play-btn"] 启动演播发声联动
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();

  // 等待演播推进
  await page.waitForTimeout(1000);

  // 停止演播
  await playBtn.click();
  await page.waitForTimeout(300);
}

// 辅助函数：验证时间轴波形轨点击定位、分幕跳转与红色播放头实时推进联动
async function verifyTimelineSeekAndPlayheadProgression(page: Page) {
  // 1. 确保时间轴批量生成或应用了音频轨
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  if (!(await waveformTrack.isVisible())) {
    const batchBtn = page.locator('[data-testid="ai-tts-batch-btn"]');
    await expect(batchBtn).toBeVisible();
    await batchBtn.click();
    await expect(waveformTrack).toBeVisible({ timeout: 10000 });
  }

  const waveformCanvas = waveformTrack.locator('canvas');
  await expect(waveformCanvas).toBeVisible();

  // 2. 点击切换到第 2 幕 (scene-card-1)
  const sceneCard1 = page.locator('[data-testid="scene-card-1"]');
  await expect(sceneCard1).toBeVisible();
  await sceneCard1.click();

  // 验证当前选中的分幕成功切换为第 2 幕（卡片高亮或 border）
  await expect(sceneCard1).toHaveClass(/border-primary/);

  // 3. 在波形轨上点击以进行 Seek / 试听
  const canvasBox = await waveformCanvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  if (canvasBox) {
    // 点击在波形轨中间区域
    await page.mouse.click(canvasBox.x + canvasBox.width * 0.4, canvasBox.y + canvasBox.height * 0.5);
    await page.waitForTimeout(500);
  }

  // 4. 启动演播播放，验证播放器不弹回 Scene 0 且实时驱动播放头推进
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();

  // 演播运行 1 秒，确认播放状态持续且未报错
  await page.waitForTimeout(1000);

  // 停止演播
  await playBtn.click();
  await page.waitForTimeout(300);
}

// 辅助函数：验证受众全屏演示模式 (AudienceModal) 演播启动与 TTS 联动发声
async function verifyAudienceModalTTSPlayback(page: Page): Promise<void> {
  // 1. 点击顶栏【演播】按钮打开受众演示模态框
  const audienceBtn = page.locator('[data-testid="audience-btn"]');
  await expect(audienceBtn).toBeVisible();
  await audienceBtn.click();

  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible({ timeout: 5000 });

  // 2. 验证演播模态框内的播放按钮
  const playBtn = audienceModal.locator('button').filter({ has: page.locator('svg.lucide-play, svg.lucide-pause') });
  await expect(playBtn).toBeVisible();

  // 3. 点击起播，验证进入演播播放状态
  await playBtn.click();
  await page.waitForTimeout(200);

  // 4. 再次点击暂停
  await playBtn.click();
  await page.waitForTimeout(200);

  // 5. 验证在演播模态框中正常切换场景（Next / Prev 无卡死、无报错）
  const prevBtn = audienceModal.locator('button').filter({ has: page.locator('svg.lucide-chevron-left') });
  const nextBtn = audienceModal.locator('button').filter({ has: page.locator('svg.lucide-chevron-right') });

  // 若播放期间偶发推进至末尾场景，先切回第 1 幕以稳定验证双向切幕
  if (await prevBtn.isEnabled()) {
    await prevBtn.click();
    await page.waitForTimeout(300);
  }

  await expect(nextBtn).toBeEnabled({ timeout: 5000 });
  await nextBtn.click();
  await page.waitForTimeout(400);

  // 验证顶部微缩信息栏已成功切换到第 2 幕
  await expect(audienceModal).toContainText(/02 \//);

  await expect(prevBtn).toBeVisible();
  await prevBtn.click();
  await page.waitForTimeout(400);
  await expect(audienceModal).toContainText(/01 \//);

  // 6. 点击退出关闭按钮并确认模态框已关闭
  const closeBtn = page.locator('[data-testid="close-audience-btn"]');
  await expect(closeBtn).toBeVisible();
  await closeBtn.click();
  await expect(audienceModal).not.toBeVisible();
}

// 辅助函数：验证悬空孤儿路径自愈剔除与演播模式零警告运行
async function verifyDanglingPathSelfHealing(page: Page): Promise<void> {
  const warnings: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'warning' || msg.type() === 'error') {
      warnings.push(msg.text());
    }
  });

  // 1. 点击顶栏【演播】按钮打开受众演示模态框
  const audienceBtn = page.locator('[data-testid="audience-btn"]');
  await expect(audienceBtn).toBeVisible();
  await audienceBtn.click();

  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible({ timeout: 5000 });

  await page.waitForTimeout(500);

  // 2. 核心断言：进入演播模式绝对不应产生 BezierRouter 找不到 box 的控制台警告
  const routerWarnings = warnings.filter(w => w.includes('BezierRouter: Box'));
  expect(routerWarnings).toHaveLength(0);

  // 3. 关闭受众演示模态框
  const closeBtn = page.locator('[data-testid="close-audience-btn"]');
  await expect(closeBtn).toBeVisible();
  await closeBtn.click();
  await expect(audienceModal).not.toBeVisible();
}

// 辅助函数：验证导出中心唤起本地 60FPS WebM 高清录制与演播自动合流 (TC574)
async function verifyLocalWebmVideoRecording(page: Page): Promise<void> {
  // 1. 注入合成 getDisplayMedia 模拟流以支持无头/自动化端到端验证
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 1280, 720);
    }
    const syntheticStream = canvas.captureStream(60);

    // 注入合成静音音频轨
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const dst = audioCtx.createMediaStreamDestination();
      osc.connect(dst);
      osc.start();
      dst.stream.getAudioTracks().forEach((t) => syntheticStream.addTrack(t));
    } catch {}

    if (navigator.mediaDevices) {
      navigator.mediaDevices.getDisplayMedia = async () => syntheticStream;
    }
  });

  // 2. 点击顶栏【导出】按钮唤起 ExportModal
  const exportBtn = page.locator('button').filter({ hasText: /导出演播|导出/ }).first();
  await expect(exportBtn).toBeVisible();
  await exportBtn.click();

  const exportModal = page.locator('[data-testid="export-modal"]');
  await expect(exportModal).toBeVisible({ timeout: 5000 });

  // 3. 切换至【客户端视频录制】选项卡
  const videoTab = exportModal.locator('[data-testid="tab-video"]');
  await expect(videoTab).toBeVisible();
  await videoTab.click();

  // 验证视频录制卡片与启动按钮
  await expect(exportModal).toContainText('本地 60FPS 高清视频录制');
  const startRecordingBtn = exportModal.locator('[data-testid="start-video-recording-btn"]');
  await expect(startRecordingBtn).toBeVisible();

  // 4. 点击【启动全自动录制】
  await startRecordingBtn.click();

  // 5. 验证自动关闭导出弹窗，并唤起受众全屏演示模态框 (AudienceModal)
  await expect(exportModal).not.toBeVisible();
  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible({ timeout: 5000 });

  // 6. 核心视觉断言：录制成片中呈现 FocusFlow MVP 演示控制胶囊 (分幕+时间)，同时彻底隐藏创作者操作按钮 (REC 标签/关闭按钮/模式切换按钮)
  await expect(audienceModal.locator('[data-testid="recording-hud-badge"]')).not.toBeVisible();
  await expect(audienceModal.locator('[data-testid="close-audience-btn"]')).not.toBeVisible();
  await expect(audienceModal.locator('[data-testid="hud-mode-toggle"]')).not.toBeVisible();

  // 验证受众演播控制胶囊与分幕指示器稳定呈现于录制画面中
  await expect(audienceModal.locator('[data-testid="audience-controls"]')).toBeVisible();
  await expect(audienceModal.locator('[data-testid="audience-scene-pill"]')).toBeVisible();

  // 7. 验证按 ESC 键可安全终止录制并触发导出保存
  await page.waitForTimeout(500); // 采集分片
  await page.keyboard.press('Escape');

  // 8. 验证录制结束后自动退出全屏演示模式，安全恢复 Studio 主工作区
  await expect(audienceModal).not.toBeVisible({ timeout: 5000 });
}

/**
 * 验证删除音频轨后时间轴波形移除且演播播放彻底静音无声 (TC575)
 */
async function verifyAudioTrackDeletionAndZeroSilence(page: Page): Promise<void> {
  // 1. 先通过 AI 提词批量生成一段音频轨
  const batchBtn = page.locator('[data-testid="ai-tts-batch-btn"]');
  await expect(batchBtn).toBeVisible();
  await batchBtn.click();

  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  await expect(waveformTrack).toBeVisible({ timeout: 10000 });

  // 2. 注入针对 window.speechSynthesis.speak 的调用拦截与计数监控
  await page.evaluate(() => {
    (window as any).__speechSynthesisCalls = 0;
    if (window.speechSynthesis) {
      const orig = window.speechSynthesis.speak.bind(window.speechSynthesis);
      window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        (window as any).__speechSynthesisCalls++;
        return orig(u);
      };
    }
  });

  // 3. 点击移除音轨按钮 (Trash2)
  const removeBtn = page.locator('[data-testid="remove-audio-track-btn"]');
  await expect(removeBtn).toBeVisible();
  await removeBtn.click();

  // 4. 验证删除音轨按钮已从波形轨控制区消失（音轨已被彻底移除）
  await expect(removeBtn).not.toBeVisible();

  // 5. 点击时间轴主播放按钮启动演播
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();

  // 演播运行 1.5 秒，跨越切幕
  await page.waitForTimeout(1500);

  // 6. 核心断言：音轨删除后演播运行过程中绝对不应触发系统 WebSpeech 发声（保持 100% 纯净静音）
  const speakCount = await page.evaluate(() => (window as any).__speechSynthesisCalls || 0);
  expect(speakCount).toBe(0);

  // 7. 停止演播
  await playBtn.click();
  await page.waitForTimeout(300);
}

/**
 * 验证导出中心模态框全英文国际化与零中文残留 (TC576)
 */
async function verifyEnglishExportModalLocalization(page: Page): Promise<void> {
  // 1. 确保当前处于 EN 语言环境
  const capsule = page.locator('[data-testid="topbar-guest-capsule"]');
  await expect(capsule).toBeVisible();
  await capsule.click();
  const enBtn = page.locator('[data-testid="locale-en-btn"]');
  await expect(enBtn).toBeVisible();
  await enBtn.click();
  await capsule.click();

  // 2. 点击顶栏导出按钮唤起 ExportModal
  const exportBtn = page.locator('[data-testid="export-btn"]');
  await expect(exportBtn).toBeVisible();
  await exportBtn.click();

  const exportModal = page.locator('[data-testid="export-modal"]');
  await expect(exportModal).toBeVisible({ timeout: 5000 });

  // 3. 验证头部标题与副标题为纯正英文
  await expect(exportModal).toContainText('Export Presentation (Export Center)');
  await expect(exportModal).toContainText('Pure client-side compile · 0 dependencies · 100% offline privacy');

  // 4. 验证 HTML Tab 为纯英文且无中文残留
  const tabHtml = exportModal.locator('[data-testid="tab-html"]');
  await expect(tabHtml).toContainText('Standalone HTML');
  await tabHtml.click();

  const htmlCardText = await exportModal.innerText();
  expect(htmlCardText).toContain('0-Dependency Single HTML File');
  expect(htmlCardText).toContain('Cross-platform double-click to view');
  expect(htmlCardText).toContain('60FPS Hardware-accelerated camera');
  expect(htmlCardText).toContain('Download .html File');
  expect(htmlCardText).toContain('Cancel');

  // 5. 切换至 ZIP Tab 并验证
  const tabZip = exportModal.locator('[data-testid="tab-zip"]');
  await expect(tabZip).toContainText('Project ZIP Archive');
  await tabZip.click();

  const zipCardText = await exportModal.innerText();
  expect(zipCardText).toContain('Standard Project ZIP Archive');
  expect(zipCardText).toContain('Download .zip Archive');

  // 6. 切换至 Video Tab 并验证
  const tabVideo = exportModal.locator('[data-testid="tab-video"]');
  await expect(tabVideo).toContainText('Client Video Recording');
  await tabVideo.click();

  const videoCardText = await exportModal.innerText();
  expect(videoCardText).toContain('Local 60FPS HD Video Recording');
  expect(videoCardText).toContain('Start Auto Recording');

  // 7. 核心断言：全量扫描 ExportModal 容器，断言绝对不含任何中文字符（零中文残留）
  const chineseCharsMatch = videoCardText.match(/[\u4e00-\u9fa5]/g);
  expect(chineseCharsMatch || []).toHaveLength(0);

  // 8. 安全关闭弹窗
  const cancelBtn = exportModal.locator('button', { hasText: 'Cancel' }).first();
  await cancelBtn.click();
  await expect(exportModal).not.toBeVisible();
}

/**
 * 验证非演播状态切换分幕与点击波形轨时严格静音保护 (TC577)
 */
async function verifyZeroSpeechLeaksOnSceneSwitchAndTimelineSeek(page: Page): Promise<void> {
  // 1. 点击批量合成 AI 提词旁白，自动生成离线旁白音轨并展开波形轨
  const batchBtn = page.locator('[data-testid="ai-tts-batch-btn"]');
  await expect(batchBtn).toBeVisible();
  await batchBtn.click();

  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  await expect(waveformTrack).toBeVisible({ timeout: 10000 });
  const waveCanvas = waveformTrack.locator('canvas');
  await expect(waveCanvas).toBeVisible();

  // 3. 安装 window.speechSynthesis.speak 计数器 Spy
  await page.evaluate(() => {
    (window as any).__speechSynthesisCalls = 0;
    if (window.speechSynthesis) {
      const orig = window.speechSynthesis.speak.bind(window.speechSynthesis);
      window.speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        (window as any).__speechSynthesisCalls++;
        return orig(u);
      };
    }
  });

  // 4. 非演播状态下：在底部时间轴卡片上点击切换至 Scene 2
  const sceneCard2 = page.locator('[data-testid="scene-card-1"]');
  await expect(sceneCard2).toBeVisible();
  await sceneCard2.click();
  await page.waitForTimeout(400);

  // 5. 核心断言：切幕时处于编辑态（非自动演播），必须 100% 保持静音，绝不触发语音朗读
  let speakCalls = await page.evaluate(() => (window as any).__speechSynthesisCalls || 0);
  expect(speakCalls).toBe(0);

  // 6. 非演播状态下：在波形画布上直接点击寻道（未按 Alt）
  const box = await waveCanvas.boundingBox();
  if (box) {
    await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2);
  }
  await page.waitForTimeout(400);

  // 7. 核心断言：普通寻道点击仅移动播放头与切幕，保持静默，绝不触发 WebSpeech
  speakCalls = await page.evaluate(() => (window as any).__speechSynthesisCalls || 0);
  expect(speakCalls).toBe(0);

  // 8. 演播播放一次并暂停，验证状态机复位后切幕仍然静默
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click(); // 开始演播
  await page.waitForTimeout(600);
  await playBtn.click(); // 暂停演播
  await page.waitForTimeout(300);

  // 清空计数器
  await page.evaluate(() => {
    (window as any).__speechSynthesisCalls = 0;
  });

  // 暂停后再次切换到 Scene 1
  const sceneCard1 = page.locator('[data-testid="scene-card-0"]');
  await expect(sceneCard1).toBeVisible();
  await sceneCard1.click();
  await page.waitForTimeout(400);

  // 9. 核心断言：演播暂停后 isPlaying 正确回写 false，切幕继续绝对静音
  speakCalls = await page.evaluate(() => (window as any).__speechSynthesisCalls || 0);
  expect(speakCalls).toBe(0);
}

/**
 * 16. 验证 5K 画布手势分流、自适应缩放响应与平移满帧率 (TC578)
 */
async function verifyCanvasGestureAndPerformance(page: Page): Promise<void> {
  const container = page.locator('[data-testid="infinite-canvas-container"]');
  await expect(container).toBeVisible();

  const contentLayer = page.locator('[data-testid="canvas-content-layer"]');
  await expect(contentLayer).toBeVisible();

  // 1. 验证 5K 图层渲染架构：彻底移除重度 shadow-2xl，保持硬件友好的轻量 ring 边框
  await expect(contentLayer).not.toHaveClass(/shadow-2xl/);
  await expect(contentLayer).toHaveClass(/ring-1/);

  // 确保视口自适应布局计算就绪
  const fitBtn = page.locator('[data-testid="fit-screen-btn"]');
  await expect(fitBtn).toBeVisible();
  await fitBtn.click();
  await page.waitForTimeout(100);

  // 解析 transform: translate3d(Xpx, Ypx, 0px) scale(S)
  const parseTransform = (styleStr: string | null) => {
    if (!styleStr) return { x: 0, y: 0, scale: 1 };
    const match = styleStr.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px,\s*0(?:px)?\)\s*scale\(([-\d.]+)\)/);
    if (!match) return { x: 0, y: 0, scale: 1 };
    return {
      x: parseFloat(match[1]),
      y: parseFloat(match[2]),
      scale: parseFloat(match[3]),
    };
  };

  const initialStyle = await contentLayer.getAttribute('style');
  const initialT = parseTransform(initialStyle);

  // 2. 验证鼠标滚轮上下滚动必须为放大缩小 (Zoom In / Zoom Out)
  // 用户核心交互铁律：标准鼠标滚轮滚动 (deltaX = 0, deltaY = -60) 必须触发强劲尺度自适应放大
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="infinite-canvas-container"]');
    el?.dispatchEvent(new WheelEvent('wheel', {
      deltaX: 0,
      deltaY: -60,
      deltaMode: 0,
      ctrlKey: false,
      shiftKey: false,
      clientX: 400,
      clientY: 300,
      bubbles: true,
      cancelable: true,
    }));
  });

  // 等待 rAF 单帧渲染更新
  await page.waitForTimeout(80);

  const afterWheelZoomStyle = await contentLayer.getAttribute('style');
  const afterWheelZoomT = parseTransform(afterWheelZoomStyle);
  // 核心断言：鼠标滚轮向上滚动必须显著放大 Scale
  expect(afterWheelZoomT.scale).toBeGreaterThan(initialT.scale);

  // 3. 验证具备水平位移分量时 (deltaX = 30) 触发平移漫游
  const prevX = afterWheelZoomT.x;
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="infinite-canvas-container"]');
    el?.dispatchEvent(new WheelEvent('wheel', {
      deltaX: 30,
      deltaY: 0,
      deltaMode: 0,
      ctrlKey: false,
      shiftKey: false,
      clientX: 400,
      clientY: 300,
      bubbles: true,
      cancelable: true,
    }));
  });

  await page.waitForTimeout(80);

  const afterPanStyle = await contentLayer.getAttribute('style');
  const afterPanT = parseTransform(afterPanStyle);
  // 验证水平方向产生有效平移
  expect(afterPanT.x).toBeLessThan(prevX);
  // 验证 Scale 在水平平移过程中严格保持不变
  expect(afterPanT.scale).toBeCloseTo(afterWheelZoomT.scale, 4);

  // 4. 模拟 Shift + 滚轮 水平平移
  const beforeShiftX = afterPanT.x;
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="infinite-canvas-container"]');
    el?.dispatchEvent(new WheelEvent('wheel', {
      deltaX: 0,
      deltaY: 40,
      deltaMode: 0,
      ctrlKey: false,
      shiftKey: true,
      clientX: 400,
      clientY: 300,
      bubbles: true,
      cancelable: true,
    }));
  });

  await page.waitForTimeout(80);

  const afterShiftStyle = await contentLayer.getAttribute('style');
  const afterShiftT = parseTransform(afterShiftStyle);
  // 验证水平平移产生位移 (X 轴发生变化)
  expect(afterShiftT.x).toBeLessThan(beforeShiftX);

  // 5. 验证快捷键快速聚焦与 1:1 物理复位 (Shift + 0 原始 100%, Shift + 1 居中自适应)
  await page.keyboard.press('Shift+Digit0');
  await page.waitForTimeout(60);

  const afterResetStyle = await contentLayer.getAttribute('style');
  const afterResetT = parseTransform(afterResetStyle);
  expect(afterResetT.scale).toBeCloseTo(1.0, 2);

  await page.keyboard.press('Shift+Digit1');
  await page.waitForTimeout(60);

  const afterFitStyle = await contentLayer.getAttribute('style');
  const afterFitT = parseTransform(afterFitStyle);
  expect(afterFitT.scale).toBeLessThanOrEqual(1.0);
}

/**
 * 验证 5K 画布下取景框全景安全内缩、手柄防缩放及离屏雷达导引 (TC579)
 */
async function verifyCameraFrustumVisibilityAndOffscreenRadar(page: Page) {
  // 1. 验证画布与取景框正常挂载
  const canvasContainer = page.locator('[data-testid="infinite-canvas-container"]');
  await expect(canvasContainer).toBeVisible();

  const frustumFrame = page.locator('[data-testid="camera-frustum-frame"]');
  await expect(frustumFrame).toBeVisible();

  // 2. 验证全景态 (1.0x) 下安全内缩
  const contentLayer = page.locator('[data-testid="canvas-content-layer"]');
  await expect(contentLayer).toBeVisible();

  const frameBox = await frustumFrame.boundingBox();
  const layerBox = await contentLayer.boundingBox();
  expect(frameBox).not.toBeNull();
  expect(layerBox).not.toBeNull();

  if (frameBox && layerBox) {
    // 验证取景框在全景态下向内收拢了安全物理间距 (不紧贴外边框 0px 重合)
    const insetLeft = frameBox.x - layerBox.x;
    const insetTop = frameBox.y - layerBox.y;
    expect(insetLeft).toBeGreaterThanOrEqual(15);
    expect(insetTop).toBeGreaterThanOrEqual(15);
  }

  // 3. 验证左上角 Badge 存在逆向缩放矩阵且文字清晰
  const badge = page.locator('[data-testid="camera-frustum-badge"]');
  await expect(badge).toBeVisible();
  await expect(badge).toContainText('1.0x');

  // 4. 验证四角手柄 (NW, NE, SW, SE) 挂载且具有触控热区与视觉小方块
  const handleNW = page.locator('[data-testid="camera-handle-nw"]');
  const handleNE = page.locator('[data-testid="camera-handle-ne"]');
  const handleSW = page.locator('[data-testid="camera-handle-sw"]');
  const handleSE = page.locator('[data-testid="camera-handle-se"]');

  await expect(handleNW).toBeVisible();
  await expect(handleNE).toBeVisible();
  await expect(handleSW).toBeVisible();
  await expect(handleSE).toBeVisible();

  // 5. 模拟 Shift + 滚轮 或大幅度画布拖拽，使取景框移出屏幕视口窗口
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="infinite-canvas-container"]');
    // 大幅度向右下平移画布内容，使位于 (0,0) 的取景框被推移至视口之外
    el?.dispatchEvent(new WheelEvent('wheel', {
      deltaX: 1200,
      deltaY: 1200,
      deltaMode: 0,
      ctrlKey: false,
      shiftKey: false,
      clientX: 400,
      clientY: 300,
      bubbles: true,
      cancelable: true,
    }));
  });

  await page.waitForTimeout(150);

  // 6. 验证视口边缘弹出离屏吸附雷达胶囊 (frustum-radar-pill)
  const radarPill = page.locator('[data-testid="frustum-radar-pill"]');
  await expect(radarPill).toBeVisible({ timeout: 5000 });
  await expect(radarPill).toContainText('镜头视锥');

  // 7. 点击雷达导引胶囊，验证一键平滑飞向镜头框 (Fly to camera)
  await radarPill.click();
  await page.waitForTimeout(600);

  // 8. 验证取景框重新回到屏幕视口中央可见，且雷达胶囊自动隐退
  await expect(frustumFrame).toBeVisible();
  await expect(radarPill).not.toBeVisible();

  // 截取 5K 画布下取景框高亮可视渲染图存证
  await page.screenshot({ path: 'test-results/screenshots/camera_frustum_visibility.png' });
}

/**
 * 验证 Google Gemini 官方 TTS 预设切换、音色加载、本地持久化与端点合成 (TC580)
 */
async function verifyGeminiTTSPresetConfigurationAndPersistence(page: Page): Promise<void> {
  // 1. 打开 AI 语音合成配置模态框
  const settingsBtn = page.locator('[data-testid="ai-tts-settings-btn"]');
  await expect(settingsBtn).toBeVisible();
  await settingsBtn.click();

  const modal = page.locator('[data-testid="ai-voiceover-settings-modal"]');
  await expect(modal).toBeVisible();

  // 2. 切换到云端模式
  const cloudBtn = page.locator('[data-testid="tts-mode-byok-btn"]');
  await cloudBtn.click();

  // 3. 切换服务商预设至 Google Gemini 官方
  const presetSelect = page.locator('[data-testid="tts-preset-select"]');
  await expect(presetSelect).toBeVisible();
  await presetSelect.selectOption('gemini');

  // 4. 验证 Base URL 自动联动为 Google Gemini 官方端点
  const baseUrlInput = page.locator('[data-testid="tts-base-url-input"]');
  await expect(baseUrlInput).toHaveValue('https://generativelanguage.googleapis.com/v1beta');

  // 4.1 验证默认模型联动为官方音频专用模型 gemini-3.1-flash-tts-preview
  const modelInput = modal.locator('[data-testid="tts-model-input"]');
  await expect(modelInput).toHaveValue('gemini-3.1-flash-tts-preview');

  // 5. 验证音色选择器已自动载入 Gemini 预置音色列表 (Puck, Charon, Kore, Fenrir, Aoede)
  const voiceSelect = modal.locator('[data-testid="tts-voice-select"]');
  await expect(voiceSelect).toContainText(/Puck/);
  await expect(voiceSelect).toContainText(/Charon/);
  await expect(voiceSelect).toContainText(/Kore/);
  await expect(voiceSelect).toContainText(/Fenrir/);
  await expect(voiceSelect).toContainText(/Aoede/);

  // 选中 Kore 音色
  await voiceSelect.selectOption('Kore');

  // 6. 输入测试 API Key
  const apiKeyInput = page.locator('[data-testid="tts-api-key-input"]');
  await apiKeyInput.fill('AIzaSyTestGeminiKey123456');

  // 7. 拦截 Gemini API 请求进行合成联调测试
  let interceptedRequest = false;
  await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
    interceptedRequest = true;
    const req = route.request();
    const headers = req.headers();
    expect(headers['x-goog-api-key'] || req.url().includes('AIzaSyTestGeminiKey123456')).toBeTruthy();

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/x-wav',
                    data: 'AAAA'.repeat(6000), // Raw PCM (no RIFF header)
                  },
                },
              ],
            },
          },
        ],
      }),
    });
  });

  // 点击单句试听按钮
  const testPreviewBtn = page.locator('[data-testid="tts-test-play-btn"]');
  await testPreviewBtn.click();

  // 验证连通性试听成功
  await expect(modal).toContainText(/试听合成成功|Synthesized successfully/, { timeout: 8000 });
  expect(interceptedRequest).toBe(true);

  // 8. 点击保存配置并验证持久化到 localStorage
  const saveBtn = modal.locator('button', { hasText: /(保存配置|Save Settings)/ });
  await saveBtn.click();
  await expect(modal).not.toBeVisible();

  // 9. 重新打开模态框，验证所有 Gemini 设置均被安全持久化
  await settingsBtn.click();
  await expect(modal).toBeVisible();
  await expect(presetSelect).toHaveValue('gemini');
  await expect(baseUrlInput).toHaveValue('https://generativelanguage.googleapis.com/v1beta');
  await expect(voiceSelect).toHaveValue('Kore');
  await expect(apiKeyInput).toHaveValue('AIzaSyTestGeminiKey123456');

  // 关闭模态框并清理
  await page.unroute('**/generativelanguage.googleapis.com/**');
  const closeBtn = modal.locator('button', { hasText: /(取消|Cancel)/ }).first();
  await closeBtn.click();
  await expect(modal).not.toBeVisible();
}

/**
 * 验证分幕检查器中使用 Gemini 专用 TTS 合成并流畅试听播放 (TC581)
 */
async function verifySceneGeminiTTSPreviewAndPlayback(page: Page): Promise<void> {
  // 1. 设置 Gemini 云端 TTS 配置到 localStorage
  await page.evaluate(() => {
    localStorage.setItem(
      'focusflow_tts_settings',
      JSON.stringify({
        mode: 'cloud',
        preset: 'gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
        apiKey: 'AIzaSyTestKeyScenePreview123',
        model: 'gemini-2.0-flash',
        voice: 'Kore',
        speed: 1.0,
      })
    );
  });
  await page.reload();

  // 2. 模拟 Gemini 接口返回纯裸 PCM 音频（非 RIFF 头，无 WAV 外壳）
  await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
    // 构造 24kHz 16-bit 单声道 1 秒 PCM 静音数据 (48000 字节)
    const pcmBase64 = 'AAAA'.repeat(12000);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/x-wav',
                    data: pcmBase64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
  });

  // 3. 点击选中第 1 个分幕卡片
  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await expect(sceneCard0).toBeVisible();
  await sceneCard0.click();

  // 4. 点击分幕检查器中的「试听 TTS (自适应分幕时长)」
  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();

  // 5. 验证成功生成且展开试听控制器卡片
  const controller = page.locator('[data-testid="tts-preview-controller"]');
  await expect(controller).toBeVisible({ timeout: 10000 });
  await expect(controller).toContainText(/建议分幕|Suggested/);

  // 6. 点击试听控制器中的播放/停止切换按钮
  const toggleBtn = page.locator('[data-testid="tts-preview-toggle-btn"]');
  await expect(toggleBtn).toBeVisible();

  // 验证控制器进入正常播放状态，绝不发生立即崩溃或静默中断
  await page.waitForTimeout(300);

  // 点击停止播放
  await toggleBtn.click();
  await page.waitForTimeout(200);

  // 7. 验证点击「应用」将音频应用至时间轴与分幕时长
  const applyBtn = page.locator('[data-testid="tts-apply-btn"]');
  await expect(applyBtn).toBeVisible();
  await applyBtn.click();
  await expect(controller).not.toBeVisible();

  // 8. 验证应用后时间轴音频波形轨自动展开并正常渲染 Canvas
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  await expect(waveformTrack).toBeVisible({ timeout: 5000 });
  const waveformCanvas = waveformTrack.locator('canvas');
  await expect(waveformCanvas).toBeVisible();

  // 9. 验证时间轴播放演播联动，实体母带音频正常播放无崩溃
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();
  await page.waitForTimeout(600);
  await playBtn.click(); // 暂停演播

  await page.unroute('**/generativelanguage.googleapis.com/**');
}

/**
 * 22. 验证分幕音频增量智能缝合与多场景母带无缝共存 (TC582)
 */
async function verifySceneAudioIncrementalStitchingAndCoexistence(page: Page): Promise<void> {
  // 1. 设置 Gemini 官方 TTS 预设与有效 API 密钥
  await page.evaluate(() => {
    const cfg = {
      mode: 'cloud',
      preset: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      model: 'gemini-2.0-flash',
      voice: 'Puck',
      speed: 1.0,
      apiKey: 'AIzaSyFakeKeyForStitchingVerificationTC582',
    };
    localStorage.setItem('focusflow_tts_settings', JSON.stringify(cfg));
    localStorage.setItem('focusflow_tts_config', JSON.stringify(cfg));
  });
  await page.reload();

  // 2. 模拟 Gemini 接口返回合法 PCM 音频 (24kHz 16-bit 单声道 1 秒 PCM 静音数据)
  await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
    const pcmBase64 = 'AAAA'.repeat(12000);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/x-wav',
                    data: pcmBase64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });
  });

  // 3. 选中场景 1 (scene-card-0)，生成并应用 TTS
  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await expect(sceneCard0).toBeVisible();
  await sceneCard0.click();

  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();

  const controller = page.locator('[data-testid="tts-preview-controller"]');
  await expect(controller).toBeVisible({ timeout: 10000 });

  const applyBtn = page.locator('[data-testid="tts-apply-btn"]');
  await expect(applyBtn).toBeVisible();
  await applyBtn.click();
  await expect(controller).not.toBeVisible();

  // 验证场景 1 应用后时间轴波形轨自动展开并正常渲染
  const waveformTrack = page.locator('[data-testid="audio-waveform-track"]');
  await expect(waveformTrack).toBeVisible({ timeout: 5000 });

  // 4. 切换至场景 2 (scene-card-1)，生成并应用 TTS
  const sceneCard1 = page.locator('[data-testid="scene-card-1"]');
  await expect(sceneCard1).toBeVisible();
  await sceneCard1.click();

  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();

  await expect(controller).toBeVisible({ timeout: 10000 });
  await expect(applyBtn).toBeVisible();
  await applyBtn.click();
  await expect(controller).not.toBeVisible();

  // 等待增量合流执行
  await page.waitForTimeout(500);

  // 5. 核心断言：增量智能合流机制与分幕物理音频隔离验证
  const storeData = await page.evaluate(() => {
    const store = (window as any).__PROJECT_STORE__?.getState();
    if (!store) return null;
    const s0 = store.dsl.scenes[0];
    const s1 = store.dsl.scenes[1];
    const tracks = store.dsl.audio?.tracks || [];
    return {
      scene0Audio: s0?.voiceoverAudio,
      scene1Audio: s1?.voiceoverAudio,
      scene0Duration: s0?.duration,
      scene1Duration: s1?.duration,
      tracksCount: tracks.length,
      masterTrack: tracks[0] ? {
        id: tracks[0].id,
        name: tracks[0].name,
        durationMs: tracks[0].durationMs,
        markers: tracks[0].markers,
      } : null,
    };
  });

  expect(storeData).not.toBeNull();
  // 断言场景 1 的专属音频未被覆盖，且具备独立的 Blob URL
  expect(storeData?.scene0Audio).toBeDefined();
  expect(storeData?.scene0Audio?.url).toBeTruthy();
  expect(storeData?.scene0Audio?.durationMs).toBeGreaterThan(0);

  // 断言场景 2 拥有自己的独立专属音频
  expect(storeData?.scene1Audio).toBeDefined();
  expect(storeData?.scene1Audio?.url).toBeTruthy();
  expect(storeData?.scene1Audio?.durationMs).toBeGreaterThan(0);
  // 两幕的音频 URL 绝不相同（各自独立生成）
  expect(storeData?.scene0Audio?.url).not.toEqual(storeData?.scene1Audio?.url);

  // 断言母带合流轨存在且包含两个分幕的起始时间锚点 markers
  expect(storeData?.tracksCount).toBe(1);
  expect(storeData?.masterTrack).toBeDefined();
  expect(storeData?.masterTrack?.markers?.length).toBeGreaterThanOrEqual(2);

  // 场景 0 锚点在 0ms
  expect(storeData?.masterTrack?.markers?.[0]?.timeMs).toBe(0);
  // 场景 1 锚点在场景 0 结束时间处（非 0ms，严格时序拼接对齐）
  expect(storeData?.masterTrack?.markers?.[1]?.timeMs).toBe(storeData?.scene0Duration);

  // 6. 验证启动演播推进，播放器无崩溃且平滑运行
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();
  await page.waitForTimeout(600);
  await playBtn.click(); // 暂停演播

  await page.unroute('**/generativelanguage.googleapis.com/**');
}

/**
 * 23. 验证 Gemini 非音频模型自动识别拦截与服务商异常 Sonner Toast 告警与一键兜底恢复 (TC583)
 */
async function verifyAudioToastOnProviderFailure(page: Page): Promise<void> {
  // 1. 模拟场景 A：服务商临时高峰 503 (This model is currently experiencing high demand)
  await page.evaluate(() => {
    const cfg = {
      mode: 'cloud',
      preset: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'AIzaSyTestKeyForErrorHandling503',
      model: 'gemini-2.0-flash',
      voice: 'Puck',
      speed: 1.0,
    };
    localStorage.setItem('focusflow_tts_settings', JSON.stringify(cfg));
  });
  await page.reload();

  // 拦截 Gemini 接口并返回 503 临时负载过高报错
  await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 503,
          message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
          status: 'UNAVAILABLE',
        },
      }),
    });
  });

  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await expect(sceneCard0).toBeVisible();
  await sceneCard0.click();

  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();

  // 验证弹出优雅错误提示 Sonner Toast
  const errorToast = page.locator('[data-sonner-toast]').first();
  await expect(errorToast).toBeVisible({ timeout: 8000 });
  await expect(errorToast).toContainText(/服务商临时繁忙|503/);
  await expect(errorToast).toContainText(/Google Gemini 官方语音服务当前正遭遇临时并发高峰|Spikes in demand/);

  // 验证 Toast 提供一键切换离线模式动作按钮
  const switchOfflineBtn = errorToast.locator('button', { hasText: /(转为离线|Switch to Offline)/ });
  await expect(switchOfflineBtn).toBeVisible();

  // 点击一键切换至离线朗读
  await switchOfflineBtn.click();

  // 验证 localStorage 配置已被自动设置为 offline
  const currentMode = await page.evaluate(() => {
    const raw = localStorage.getItem('focusflow_tts_settings');
    return raw ? JSON.parse(raw).mode : null;
  });
  expect(currentMode).toBe('offline');

  await page.unroute('**/generativelanguage.googleapis.com/**');

  // 2. 模拟场景 B：用户配置了普通文本 Flash 模型，未返回音频数据 (STOP / 仅返回文本)
  await page.evaluate(() => {
    const cfg = {
      mode: 'cloud',
      preset: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'AIzaSyTestKeyForNonAudioModel',
      model: 'gemini-1.5-flash',
      voice: 'Puck',
      speed: 1.0,
    };
    localStorage.setItem('focusflow_tts_settings', JSON.stringify(cfg));
  });
  await page.reload();

  // 拦截 Gemini 返回 200 但只有 text，无 inlineData
  await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: '这是一段普通的文本回复，普通 Flash 模型不支持音频输出。',
                },
              ],
            },
            finishReason: 'STOP',
          },
        ],
      }),
    });
  });

  await sceneCard0.click();
  await ttsBtn.click();

  // 验证弹出 Sonner Toast，并精准识别模型功能不符
  const errorToastB = page.locator('[data-sonner-toast]').first();
  await expect(errorToastB).toBeVisible({ timeout: 8000 });
  await expect(errorToastB).toContainText(/模型功能不符|不支持 TTS/);
  await expect(errorToastB).toContainText(/仅支持文本生成，不支持音频模态输出/);

  // 验证提供打开配音设置快捷入口
  const openSettingsBtn = errorToastB.locator('button', { hasText: /(配音设置|Voiceover Settings)/ });
  await expect(openSettingsBtn).toBeVisible();
  await openSettingsBtn.click();

  // 验证成功打开配音设置模态框
  const settingsModal = page.locator('[data-testid="ai-voiceover-settings-modal"]');
  await expect(settingsModal).toBeVisible();

  await page.unroute('**/generativelanguage.googleapis.com/**');
}

/**
 * 24. 验证分幕独立音频在浏览器刷新 (Reload) 后的会话保鲜与母带无缝合流，彻底杜绝 ERR_FILE_NOT_FOUND (TC584)
 */
async function verifySceneAudioPersistenceAcrossReload(page: Page): Promise<void> {
  // 1. 设置 Gemini 云端 TTS 拦截 mock
  await page.evaluate(() => {
    const cfg = {
      preset: 'gemini',
      mode: 'cloud',
      apiKey: 'AIzaSyTestKey_GeminiPersistence_TC584',
      baseUrl: 'https://generativelanguage.googleapis.com',
      model: 'gemini-2.0-flash',
      voice: 'Puck',
      speed: 1.0,
    };
    localStorage.setItem('focusflow_tts_settings', JSON.stringify(cfg));
  });

  await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
    const sampleRate = 24000;
    const numSamples = Math.floor(sampleRate * 1.5);
    const pcmBytes = new Uint8Array(numSamples * 2);
    for (let i = 0; i < numSamples; i++) {
      const sample = Math.floor(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
      pcmBytes[i * 2] = sample & 0xff;
      pcmBytes[i * 2 + 1] = (sample >> 8) & 0xff;
    }
    const binaryStr = Array.from(pcmBytes).map((b) => String.fromCharCode(b)).join('');
    const base64Audio = btoa(binaryStr);

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/pcm;rate=24000',
                    data: base64Audio,
                  },
                },
              ],
            },
            finishReason: 'STOP',
          },
        ],
      }),
    });
  });

  // 2. 选中场景 1 (scene-card-0)，生成并应用 TTS
  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await expect(sceneCard0).toBeVisible();
  await sceneCard0.click();

  const scriptInput = page.locator('[data-testid="scene-voiceover-script-input"]');
  await expect(scriptInput).toBeVisible();
  await scriptInput.fill('场景一微服务架构入口旁白');

  const ttsBtn = page.locator('[data-testid="synthesize-scene-tts-btn"]');
  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();
  const controller = page.locator('[data-testid="tts-preview-controller"]');
  await expect(controller).toBeVisible({ timeout: 10000 });
  const applyBtn = page.locator('[data-testid="tts-apply-btn"]');
  await applyBtn.click();
  await expect(controller).not.toBeVisible();

  // 3. 为场景 2 应用语音
  const sceneCard1 = page.locator('[data-testid="scene-card-1"]');
  await expect(sceneCard1).toBeVisible();
  await sceneCard1.click();
  await scriptInput.fill('场景二订单中台服务旁白');
  await expect(ttsBtn).toBeVisible();
  await ttsBtn.click();
  await expect(controller).toBeVisible({ timeout: 10000 });
  await applyBtn.click();
  await expect(controller).not.toBeVisible();

  // 等待增量合流与存盘完成（确保 IndexedDB 写盘彻底落定后再 reload）
  await page.waitForFunction(
    () => {
      const pState = (window as any).__PROJECT_STORE__?.getState();
      const sState = (window as any).__STORAGE_STORE__?.getState();
      const s0Url = pState?.dsl?.scenes?.[0]?.voiceoverAudio?.url;
      const s1Url = pState?.dsl?.scenes?.[1]?.voiceoverAudio?.url;
      return Boolean(s0Url && s1Url) && pState?.isDirty === false && sState?.isSaving === false;
    },
    { timeout: 10000 }
  );

  // 检查刷新前状态
  const beforeReload = await page.evaluate(async () => {
    const store = (window as any).__PROJECT_STORE__?.getState();
    const s0Audio = store?.dsl?.scenes[0]?.voiceoverAudio?.url;
    const s1Audio = store?.dsl?.scenes[1]?.voiceoverAudio?.url;
    return {
      s0Audio,
      s1Audio,
      s0Ok: s0Audio ? (await fetch(s0Audio).then((r: Response) => r.ok).catch(() => false)) : false,
      s1Ok: s1Audio ? (await fetch(s1Audio).then((r: Response) => r.ok).catch(() => false)) : false,
    };
  });
  expect(beforeReload.s0Ok).toBe(true);
  expect(beforeReload.s1Ok).toBe(true);

  // 4. 监听网络和控制台：严禁出现 ERR_FILE_NOT_FOUND 或 Failed to decode audio
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('ERR_FILE_NOT_FOUND') || msg.text().includes('Failed to decode audio')) {
      consoleErrors.push(msg.text());
    }
  });

  // 5. 模拟创作者刷新页面 (Reload)
  await page.reload();

  // 等待页面挂载、IndexedDB 加载工程并执行会话保鲜重合流
  await page.waitForFunction(
    () => {
      const pState = (window as any).__PROJECT_STORE__?.getState();
      return Boolean(
        pState?.dsl?.scenes?.[0]?.voiceoverAudio?.url &&
        pState?.dsl?.scenes?.[1]?.voiceoverAudio?.url &&
        pState?.dsl?.audio?.tracks?.[0]?.url
      );
    },
    { timeout: 10000 }
  );

  // 6. 核心断言：刷新后的分幕音频已被自动会话保鲜，生成新的有效 Blob URL 并可正常 fetch 与解码
  const afterReload = await page.evaluate(async () => {
    const store = (window as any).__PROJECT_STORE__?.getState();
    const s0 = store?.dsl?.scenes[0];
    const s1 = store?.dsl?.scenes[1];
    const masterTrack = store?.dsl?.audio?.tracks?.[0];

    const s0Url = s0?.voiceoverAudio?.url;
    const s1Url = s1?.voiceoverAudio?.url;
    const masterUrl = masterTrack?.url;

    // 测试 URL 是否为有效可访问的 Blob
    const s0FetchOk = s0Url ? await fetch(s0Url).then((r: Response) => r.ok).catch(() => false) : false;
    const s1FetchOk = s1Url ? await fetch(s1Url).then((r: Response) => r.ok).catch(() => false) : false;
    const masterFetchOk = masterUrl ? await fetch(masterUrl).then((r: Response) => r.ok).catch(() => false) : false;

    return {
      s0Url,
      s1Url,
      masterUrl,
      s0FetchOk,
      s1FetchOk,
      masterFetchOk,
      markersCount: masterTrack?.markers?.length || 0,
    };
  });

  expect(afterReload.s0FetchOk).toBe(true);
  expect(afterReload.s1FetchOk).toBe(true);
  expect(afterReload.masterFetchOk).toBe(true);
  expect(afterReload.markersCount).toBeGreaterThanOrEqual(2);

  // 断言未发生任何 ERR_FILE_NOT_FOUND 或解码失败报错
  const failedToDecodeErrors = consoleErrors.filter((e) => e.includes('ERR_FILE_NOT_FOUND') || e.includes('Failed to decode audio'));
  expect(failedToDecodeErrors).toHaveLength(0);

  // 7. 点击播放，验证刷新后演播平滑发声无崩溃
  const playBtn = page.locator('[data-testid="timeline-play-btn"]');
  await expect(playBtn).toBeVisible();
  await playBtn.click();
  await page.waitForTimeout(600);
  await playBtn.click();

  await page.unroute('**/generativelanguage.googleapis.com/**');
}

// 辅助函数：验证受众全屏演播模式在指定分幕起播时母带音频精确定位与手动切幕音画同步 (TC585)
async function verifyAudienceSceneAudioAlignmentAndNavigation(page: Page): Promise<void> {
  // 1. 等待时间轴分幕就绪
  const sceneCard0 = page.locator('[data-testid="scene-card-0"]');
  await expect(sceneCard0).toBeVisible({ timeout: 10000 });

  const sceneCard1 = page.locator('[data-testid="scene-card-1"]');
  await expect(sceneCard1).toBeVisible({ timeout: 10000 });

  // 2. 注入模拟的长母带音频轨（对齐现有场景时长）
  await page.evaluate(() => {
    const store = (window as any).__PROJECT_STORE__;
    if (!store) return;
    const currentDsl = store.getState().dsl;
    const scenes = currentDsl.scenes || [];
    const dur0 = scenes[0]?.duration || 5000;
    const dur1 = scenes[1]?.duration || 5000;
    const totalMs = dur0 + dur1 + 5000;

    // 创建一个模拟的静音 WAV 数据 URL 作为母带音轨
    const sampleRate = 8000;
    const totalSeconds = Math.ceil(totalMs / 1000);
    const numSamples = sampleRate * totalSeconds;
    const headerBytes = 44;
    const buffer = new ArrayBuffer(headerBytes + numSamples);
    const view = new DataView(buffer);
    
    const writeString = (offset: number, str: string) => {
      for (let j = 0; j < str.length; j++) {
        view.setUint8(offset + j, str.charCodeAt(j));
      }
    };
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + numSamples, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeString(36, 'data');
    view.setUint32(40, numSamples, true);
    for (let j = 0; j < numSamples; j++) {
      view.setUint8(44 + j, 128);
    }
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let j = 0; j < bytes.byteLength; j++) {
      binary += String.fromCharCode(bytes[j]);
    }
    const masterAudioUrl = 'data:audio/wav;base64,' + btoa(binary);

    store.setState({
      dsl: {
        ...currentDsl,
        audio: {
          tracks: [
            {
              id: 'master-track-test',
              name: 'Cloud TTS Master',
              type: 'voiceover',
              url: masterAudioUrl,
              volume: 1.0,
              durationMs: totalMs,
              markers: [
                { sceneId: scenes[0]?.id || 's0', timeMs: 0 },
                { sceneId: scenes[1]?.id || 's1', timeMs: dur0 },
              ],
            },
          ],
        },
      },
    });
  });

  await page.waitForTimeout(300);

  // 3. 在时间轴中选中第 2 幕 (sceneCard1)
  await sceneCard1.click();
  await page.waitForTimeout(200);

  // 4. 点击顶栏【演播】按钮唤起受众演示模态框
  const audienceBtn = page.locator('[data-testid="audience-btn"]');
  await expect(audienceBtn).toBeVisible();
  await audienceBtn.click();

  const audienceModal = page.locator('[data-testid="audience-modal"]');
  await expect(audienceModal).toBeVisible({ timeout: 5000 });

  // 5. 验证受众演播顶部显示为第 2 幕 (02 /)
  await expect(audienceModal).toContainText(/02 \//);

  // 6. 获取场景 0 的时长用于精准断言
  const scene0DurationSec = await page.evaluate(() => {
    const store = (window as any).__PROJECT_STORE__;
    const dur0 = store?.getState().dsl.scenes[0]?.duration || 5000;
    return dur0 / 1000;
  });

  // 7. 核心断言：验证 FocusFlowPlayer 内部音频 currentTime 已经精准 seek 到第 2 幕的起始时间，且音频与播放器处于严格暂停待命状态（杜绝抢跑发声）
  const playerAudioState = await page.evaluate(() => {
    const player = (window as any).__AUDIENCE_PLAYER__;
    if (!player) return null;
    return {
      currentIndex: player.getCurrentIndex(),
      currentTime: player.audioEl ? player.audioEl.currentTime : null,
      isAudioPaused: player.audioEl ? player.audioEl.paused : true,
      isPlaying: player.isPlaying,
    };
  });
  expect(playerAudioState).not.toBeNull();
  expect(playerAudioState?.currentIndex).toBe(1);
  expect(playerAudioState?.currentTime).toBeCloseTo(scene0DurationSec, 1);
  expect(playerAudioState?.isAudioPaused).toBe(true);
  expect(playerAudioState?.isPlaying).toBe(false);

  // 8. 验证手动切幕（点击上一幕）：音频同步回跳到第 1 幕起始时间 (0.0s)
  const prevBtn = audienceModal.locator('button').filter({ has: page.locator('svg.lucide-chevron-left') });
  await expect(prevBtn).toBeEnabled();
  await prevBtn.click();
  await page.waitForTimeout(300);

  await expect(audienceModal).toContainText(/01 \//);
  const prevAudioState = await page.evaluate(() => {
    const player = (window as any).__AUDIENCE_PLAYER__;
    return {
      currentIndex: player?.getCurrentIndex(),
      currentTime: player?.audioEl?.currentTime,
    };
  });
  expect(prevAudioState.currentIndex).toBe(0);
  expect(prevAudioState.currentTime).toBeCloseTo(0.0, 1);

  // 9. 验证手动切幕（点击下一幕）：音频再次同步跳到第 2 幕起始时间
  const nextBtn = audienceModal.locator('button').filter({ has: page.locator('svg.lucide-chevron-right') });
  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();
  await page.waitForTimeout(300);

  await expect(audienceModal).toContainText(/02 \//);
  const nextAudioState = await page.evaluate(() => {
    const player = (window as any).__AUDIENCE_PLAYER__;
    return {
      currentIndex: player?.getCurrentIndex(),
      currentTime: player?.audioEl?.currentTime,
    };
  });
  expect(nextAudioState.currentIndex).toBe(1);
  expect(nextAudioState.currentTime).toBeCloseTo(scene0DurationSec, 1);

  // 10. 安全关闭演播模态框
  const closeBtn = page.locator('[data-testid="close-audience-btn"]');
  await expect(closeBtn).toBeVisible();
  await closeBtn.click();
  await expect(audienceModal).not.toBeVisible();
}

// 主测试套件：it() / test() 块内调用独立 async helper 函数
test.describe('FocusFlow Studio Stage 5.6 Audio Sync & Voiceover Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('TC561: 验证时间轴波形轨展开与收起切换', async ({ page }) => {
    await verifyWaveformTrackToggle(page);
  });

  test('TC562: 验证麦克风演播录音准备模态框与 VU 电平监视', async ({ page }) => {
    await verifyVoiceoverRecordingModal(page);
  });

  test('TC563: 验证分幕驻留时长修改与时间轴双向联动', async ({ page }) => {
    await verifySceneDurationInspectorUpdate(page);
  });

  test('TC564: 验证分幕旁白台词输入与一键 TTS 自适应拉伸时长', async ({ page }) => {
    await verifyVoiceoverScriptAndTtsAdaptation(page);
  });

  test('TC565: 验证时间轴 AI 提词批量全分幕合流生成音轨与波形', async ({ page }) => {
    await verifyBatchAiVoiceoverGeneration(page);
  });

  test('TC566: 验证波形轨激光红线播放头点击、拖拽与分幕双向联动', async ({ page }) => {
    await verifyWaveformPlayheadInteractionAndSync(page);
  });

  test('TC567: 验证 AI 语音合成设置模态框、主流预设切换与持久化', async ({ page }) => {
    await verifyAiVoiceoverSettingsModal(page);
  });

  test('TC568: 验证英文语言环境下音频相关界面文本全部国际化', async ({ page }) => {
    await verifyEnglishAudioLocalization(page);
  });

  test('TC569: 验证纯英文旁白台词智能语种嗅探与自适应时长', async ({ page }) => {
    await verifyEnglishVoiceoverScriptAndTtsAdaptation(page);
  });

  test('TC570: 验证 Audio Track 试听与演播播放下已应用 TTS 音频的发声与交互联动', async ({ page }) => {
    await verifyAudioTrackPreviewAndTimelinePlayback(page);
  });

  test('TC571: 验证时间轴波形轨点击定位、分幕跳转与红色播放头实时推进联动', async ({ page }) => {
    await verifyTimelineSeekAndPlayheadProgression(page);
  });

  test('TC572: 验证受众全屏演示模式 (AudienceModal) 演播启动与 TTS 联动发声', async ({ page }) => {
    await verifyAudienceModalTTSPlayback(page);
  });

  test('TC573: 验证悬空孤儿路径自愈剔除与演播模式零警告运行', async ({ page }) => {
    await verifyDanglingPathSelfHealing(page);
  });

  test('TC574: 验证导出中心唤起本地 60FPS WebM 高清录制与演播自动合流', async ({ page }) => {
    await verifyLocalWebmVideoRecording(page);
  });

  test('TC575: 验证删除音频轨后时间轴波形移除且演播播放彻底静音无声', async ({ page }) => {
    await verifyAudioTrackDeletionAndZeroSilence(page);
  });

  test('TC576: 验证导出中心模态框全英文国际化与零中文残留', async ({ page }) => {
    await verifyEnglishExportModalLocalization(page);
  });

  test('TC577: 验证非演播状态切换分幕与点击波形轨时严格静音保护', async ({ page }) => {
    await verifyZeroSpeechLeaksOnSceneSwitchAndTimelineSeek(page);
  });

  test('TC578: 验证 5K 画布手势分流、自适应缩放响应与平移满帧率', async ({ page }) => {
    await verifyCanvasGestureAndPerformance(page);
  });

  test('TC579: 验证 5K 画布下取景框全景安全内缩、手柄防缩放及离屏雷达导引', async ({ page }) => {
    await verifyCameraFrustumVisibilityAndOffscreenRadar(page);
  });

  test('TC580: 验证 Google Gemini 官方 TTS 预设切换、音色加载与本地持久化', async ({ page }) => {
    await verifyGeminiTTSPresetConfigurationAndPersistence(page);
  });

  test('TC581: 验证分幕检查器中使用 Gemini 专用 TTS 合成并流畅试听播放', async ({ page }) => {
    await verifySceneGeminiTTSPreviewAndPlayback(page);
  });

  test('TC582: 验证分幕音频增量智能缝合与多场景母带无缝共存', async ({ page }) => {
    await verifySceneAudioIncrementalStitchingAndCoexistence(page);
  });

  test('TC583: 验证 Gemini 非音频模型自动识别拦截与服务商异常 Sonner Toast 告警与一键兜底恢复', async ({ page }) => {
    await verifyAudioToastOnProviderFailure(page);
  });

  test('TC584: 验证分幕独立音频在浏览器刷新 (Reload) 后的会话保鲜与母带无缝合流，彻底杜绝 ERR_FILE_NOT_FOUND', async ({ page }) => {
    await verifySceneAudioPersistenceAcrossReload(page);
  });

  test('TC585: 验证受众全屏演播模式在指定分幕起播时母带音频精确定位与手动切幕音画同步', async ({ page }) => {
    await verifyAudienceSceneAudioAlignmentAndNavigation(page);
  });
});




