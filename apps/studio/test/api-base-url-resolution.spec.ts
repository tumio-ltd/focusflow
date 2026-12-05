// apps/studio/test/api-base-url-resolution.spec.ts
import assert from 'node:assert';
import { describe, it } from 'node:test';
import { resolveApiBaseUrl } from '../src/api/custom-instance.ts';

// ==========================================
// Extracted Test Assertion Functions
// ==========================================

async function testExplicitEnvOverride(): Promise<void> {
  // Explicit VITE_API_URL should always take highest precedence
  assert.strictEqual(
    resolveApiBaseUrl('focusflow.tumio.site', 'https://custom-gateway.tumio.site'),
    'https://custom-gateway.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('localhost', 'https://api.tumio.site/'),
    'https://api.tumio.site',
    'Trailing slashes should be trimmed cleanly',
  );
  assert.strictEqual(
    resolveApiBaseUrl('stage.focusflow.io', '  https://api.custom.io  '),
    'https://api.custom.io',
    'Whitespace should be trimmed',
  );
}

async function testLocalhostRelativeRouting(): Promise<void> {
  // Local development hostnames must resolve to empty string to leverage Vite proxy
  assert.strictEqual(resolveApiBaseUrl('localhost'), '');
  assert.strictEqual(resolveApiBaseUrl('127.0.0.1'), '');
  assert.strictEqual(resolveApiBaseUrl('0.0.0.0'), '');
  assert.strictEqual(resolveApiBaseUrl(''), '');
  assert.strictEqual(resolveApiBaseUrl(undefined), '');
}

async function testStagingDomainResolution(): Promise<void> {
  // Staging domains must resolve to https://stage-api.tumio.site
  assert.strictEqual(
    resolveApiBaseUrl('stage.focusflow.io'),
    'https://stage-api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('stage-preview.tumio.site'),
    'https://stage-api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('preview.stage.focusflow.io'),
    'https://stage-api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('focusflow-stage.pages.dev'),
    'https://stage-api.tumio.site',
  );
}

async function testProductionDomainResolution(): Promise<void> {
  // Production domains MUST resolve to https://api.tumio.site and never mistakenly hit staging
  assert.strictEqual(
    resolveApiBaseUrl('focusflow.tumio.site'),
    'https://api.tumio.site',
    'focusflow.tumio.site must resolve to production API, not staging',
  );
  assert.strictEqual(
    resolveApiBaseUrl('focusflow.io'),
    'https://api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('www.focusflow.io'),
    'https://api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('app.focusflow.io'),
    'https://api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('focusflow.pages.dev'),
    'https://api.tumio.site',
  );
}

async function testFallbackBehavior(): Promise<void> {
  // Unknown external domains should default safely to production API
  assert.strictEqual(
    resolveApiBaseUrl('unknown-subdomain.tumio.site'),
    'https://api.tumio.site',
  );
  assert.strictEqual(
    resolveApiBaseUrl('my-preview-app.company.internal'),
    'https://api.tumio.site',
  );
}

// ==========================================
// Test Suite Definition
// ==========================================

describe('Studio API Base URL Resolution & Stage/Prod Isolation (GOLIVE-24-A)', () => {
  it('should prioritize explicit VITE_API_URL when provided', async () => {
    await testExplicitEnvOverride();
  });

  it('should return empty string on localhost / loopback for Vite proxy', async () => {
    await testLocalhostRelativeRouting();
  });

  it('should route staging hostnames to stage-api.tumio.site', async () => {
    await testStagingDomainResolution();
  });

  it('should route production hostnames (focusflow.tumio.site / pages.dev) to api.tumio.site', async () => {
    await testProductionDomainResolution();
  });

  it('should safely fallback to production API for external/unknown hostnames', async () => {
    await testFallbackBehavior();
  });
});
