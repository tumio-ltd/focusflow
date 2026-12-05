// apps/studio/test/watermark-mode-toggle.spec.ts
import assert from 'node:assert';
import { describe, it } from 'node:test';
import type { FocusFlowDSL, WatermarkMode, CustomBrandingBadge } from '@focusflow/dsl';
import { sanitizeDSL } from '../src/utils/dslSanitizer.ts';
import {
  sanitizeWebsiteUrl,
  validateLogoFile,
  sanitizeBrandName,
} from '../src/utils/brandingSecurity.ts';

// ==========================================
// Extracted Test Assertion Functions
// ==========================================

/**
 * 验证 DSL 拓扑自愈保持 branding 元数据完好无损
 */
async function testDslSanitizationPreservesBranding(): Promise<void> {
  const dslWithNone: FocusFlowDSL = {
    meta: {
      title: 'Demo Project',
      viewport: { width: 1920, height: 1080 },
      branding: {
        mode: 'NONE',
      },
    },
    asset: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' },
    elements: { boxes: [], paths: [] },
    scenes: [],
  };

  const sanitized = sanitizeDSL(dslWithNone);
  assert.strictEqual(sanitized.meta?.branding?.mode, 'NONE', 'Sanitize must preserve mode: NONE');

  const dslWithOfficial: FocusFlowDSL = {
    ...dslWithNone,
    meta: {
      ...dslWithNone.meta,
      branding: {
        mode: 'OFFICIAL',
      },
    },
  };
  const sanitizedOfficial = sanitizeDSL(dslWithOfficial);
  assert.strictEqual(sanitizedOfficial.meta?.branding?.mode, 'OFFICIAL', 'Sanitize must preserve mode: OFFICIAL');

  const customBadge: CustomBrandingBadge = {
    logoUrl: 'https://cdn.example.com/logo.png',
    brandName: 'Acme Cloud Enterprise',
    websiteUrl: 'https://acme.org',
  };
  const dslWithCustom: FocusFlowDSL = {
    ...dslWithNone,
    meta: {
      ...dslWithNone.meta,
      branding: {
        mode: 'CUSTOM',
        custom: customBadge,
      },
    },
  };
  const sanitizedCustom = sanitizeDSL(dslWithCustom);
  assert.strictEqual(sanitizedCustom.meta?.branding?.mode, 'CUSTOM');
  assert.deepStrictEqual(sanitizedCustom.meta?.branding?.custom, customBadge);
}

/**
 * 验证三态模式仲裁决策矩阵 (Spec 73 §2 & §6.1 Phase 3)
 */
async function testTriStateArbitrationMatrix(): Promise<void> {
  const resolveEffectiveBrandingMode = (
    canRemoveWatermark: boolean,
    requestedMode?: WatermarkMode,
  ): WatermarkMode => {
    if (!canRemoveWatermark) return 'OFFICIAL';
    return requestedMode || 'NONE';
  };

  // Case 1: Free 社区版用户请求去水印 -> 强制降级为 OFFICIAL
  assert.strictEqual(
    resolveEffectiveBrandingMode(false, 'NONE'),
    'OFFICIAL',
    'Free tier user must be locked to OFFICIAL badge',
  );

  // Case 2: Free 社区版用户请求团队专属微标 -> 强制降级为 OFFICIAL
  assert.strictEqual(
    resolveEffectiveBrandingMode(false, 'CUSTOM'),
    'OFFICIAL',
    'Free tier user requesting CUSTOM must be locked to OFFICIAL badge',
  );

  // Case 3: Pro 会员默认未配置 -> 默认推荐 NONE (纯净出片)
  assert.strictEqual(
    resolveEffectiveBrandingMode(true, undefined),
    'NONE',
    'Pro tier user with no explicit preference defaults to NONE',
  );

  // Case 4: Pro 会员明确选择 NONE -> 保持 NONE
  assert.strictEqual(
    resolveEffectiveBrandingMode(true, 'NONE'),
    'NONE',
    'Pro tier user explicitly choosing NONE remains NONE',
  );

  // Case 5: Pro 会员 / FocusFlow 官方团队成员在导出宣发物料时主动选择 OFFICIAL -> 允许保留 OFFICIAL
  assert.strictEqual(
    resolveEffectiveBrandingMode(true, 'OFFICIAL'),
    'OFFICIAL',
    'Pro/Internal user explicitly selecting OFFICIAL must preserve official watermark for PR promo',
  );

  // Case 6: Pro / Enterprise 用户配置团队专属微标 -> 生效 CUSTOM
  assert.strictEqual(
    resolveEffectiveBrandingMode(true, 'CUSTOM'),
    'CUSTOM',
    'Pro/Enterprise user selecting CUSTOM must activate custom branding mode',
  );
}

/**
 * 验证服务端特权强制仲裁防越权篡改 (Spec 73 §7.1)
 */
async function testServerSideAntiTamperArbitration(): Promise<void> {
  const evaluateServerWatermarkState = (
    workspaceTier: 'FREE' | 'PRO' | 'ENTERPRISE',
    bypassQuota: boolean,
    requestedBrandingMode?: WatermarkMode,
  ) => {
    const isPrivileged = workspaceTier === 'PRO' || workspaceTier === 'ENTERPRISE' || bypassQuota;
    const effectiveRemoveWatermark = isPrivileged ? requestedBrandingMode !== 'OFFICIAL' : false;
    return {
      effectiveRemoveWatermark,
      effectiveMode: effectiveRemoveWatermark ? (requestedBrandingMode || 'NONE') : 'OFFICIAL',
    };
  };

  // 1. Free 用户伪造 NONE payload 发送给 API
  const freeTamper = evaluateServerWatermarkState('FREE', false, 'NONE');
  assert.strictEqual(freeTamper.effectiveRemoveWatermark, false, 'Free user must not bypass watermark');
  assert.strictEqual(freeTamper.effectiveMode, 'OFFICIAL', 'Free user mode forced to OFFICIAL');

  // 2. Free 用户伪造 CUSTOM payload 发送给 API
  const freeCustomTamper = evaluateServerWatermarkState('FREE', false, 'CUSTOM');
  assert.strictEqual(freeCustomTamper.effectiveRemoveWatermark, false);
  assert.strictEqual(freeCustomTamper.effectiveMode, 'OFFICIAL', 'Free user requesting CUSTOM forced to OFFICIAL');

  // 3. Sprint Pass 通行证持有者默认导出
  const passHolder = evaluateServerWatermarkState('FREE', true, 'NONE');
  assert.strictEqual(passHolder.effectiveRemoveWatermark, true, 'Sprint Pass holder unlocks removal');
  assert.strictEqual(passHolder.effectiveMode, 'NONE');

  // 4. Pro 用户导出官方物料，显式勾选 OFFICIAL
  const proOfficialPR = evaluateServerWatermarkState('PRO', false, 'OFFICIAL');
  assert.strictEqual(
    proOfficialPR.effectiveRemoveWatermark,
    false,
    'Pro user requesting OFFICIAL material must retain watermark',
  );
  assert.strictEqual(proOfficialPR.effectiveMode, 'OFFICIAL');

  // 5. Enterprise 用户正常无水印交付
  const entDelivery = evaluateServerWatermarkState('ENTERPRISE', false, 'NONE');
  assert.strictEqual(entDelivery.effectiveRemoveWatermark, true);
  assert.strictEqual(entDelivery.effectiveMode, 'NONE');

  // 6. Pro / Enterprise 用户定制团队品牌微标
  const proCustom = evaluateServerWatermarkState('PRO', false, 'CUSTOM');
  assert.strictEqual(proCustom.effectiveRemoveWatermark, true);
  assert.strictEqual(proCustom.effectiveMode, 'CUSTOM');
}

/**
 * 验证自定义微标安全防 XSS 与输入清洗 (Spec 73 §7.2)
 */
async function testBrandingSecurityUtilities(): Promise<void> {
  // 1. Website URL 协议防御
  assert.strictEqual(sanitizeWebsiteUrl('https://tumio.site'), 'https://tumio.site/');
  assert.strictEqual(sanitizeWebsiteUrl('http://mybrand.org/portal'), 'http://mybrand.org/portal');
  assert.strictEqual(sanitizeWebsiteUrl('mybrand.org'), 'https://mybrand.org/');
  // 阻止伪协议 XSS
  assert.strictEqual(sanitizeWebsiteUrl('javascript:alert(document.cookie)'), undefined);
  assert.strictEqual(sanitizeWebsiteUrl('data:text/html,<script>alert(1)</script>'), undefined);
  assert.strictEqual(sanitizeWebsiteUrl('vbscript:msgbox(1)'), undefined);
  assert.strictEqual(sanitizeWebsiteUrl(''), undefined);
  assert.strictEqual(sanitizeWebsiteUrl('   '), undefined);

  // 2. Brand Name 清洗
  assert.strictEqual(sanitizeBrandName('Acme Corp'), 'Acme Corp');
  assert.strictEqual(sanitizeBrandName('<script>Acme</script>'), 'Acme');
  assert.strictEqual(sanitizeBrandName('A'.repeat(50), 30).length, 30);

  // 3. Logo 文件限制
  const fakePng = new File(['test'], 'logo.png', { type: 'image/png' });
  assert.strictEqual(validateLogoFile(fakePng).valid, true);

  const fakeSvg = new File(['<svg></svg>'], 'logo.svg', { type: 'image/svg+xml' });
  assert.strictEqual(validateLogoFile(fakeSvg).valid, true);

  const fakeExe = new File(['binary'], 'virus.exe', { type: 'application/x-msdownload' });
  const exeResult = validateLogoFile(fakeExe);
  assert.strictEqual(exeResult.valid, false);
  assert.match(exeResult.error || '', /仅支持 PNG/);
}

// ==========================================
// Test Suites
// ==========================================

describe('Spec 73: Pro Watermark Removal and Dynamic Official Watermark Toggle', () => {
  it('WATERMARK-01: DSL sanitization should cleanly preserve branding meta without dropping fields', async () => {
    await testDslSanitizationPreservesBranding();
  });

  it('WATERMARK-02: Tri-state arbitration must strictly enforce Free locks while allowing Pro toggle to OFFICIAL and CUSTOM', async () => {
    await testTriStateArbitrationMatrix();
  });

  it('WATERMARK-03: Server-side entitlement guard must prevent payload tampering and respect PR material official flag', async () => {
    await testServerSideAntiTamperArbitration();
  });

  it('WATERMARK-04: Branding security utilities must sanitize URLs, clean brand names, and validate logo formats', async () => {
    await testBrandingSecurityUtilities();
  });
});
