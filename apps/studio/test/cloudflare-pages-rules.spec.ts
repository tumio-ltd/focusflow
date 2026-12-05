// apps/studio/test/cloudflare-pages-rules.spec.ts
import assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';

const PUBLIC_DIR = path.resolve(process.cwd(), 'apps/studio/public');
const DIST_DIR = path.resolve(process.cwd(), 'apps/studio/dist');

// ==========================================
// Extracted Test Assertion Functions
// ==========================================

async function testRedirectsConfiguration(): Promise<void> {
  const redirectsPath = path.join(PUBLIC_DIR, '_redirects');
  assert(fs.existsSync(redirectsPath), 'Missing _redirects file in apps/studio/public');

  const content = fs.readFileSync(redirectsPath, 'utf-8');
  assert(
    content.includes('/*') && content.includes('/index.html') && content.includes('200'),
    'Expected _redirects to contain /* /index.html 200 rewrite rule for SPA support',
  );
}

async function testHeadersConfiguration(): Promise<void> {
  const headersPath = path.join(PUBLIC_DIR, '_headers');
  assert(fs.existsSync(headersPath), 'Missing _headers file in apps/studio/public');

  const content = fs.readFileSync(headersPath, 'utf-8');

  // Verify security headers
  assert(content.includes('X-Content-Type-Options: nosniff'), 'Missing nosniff header');
  assert(content.includes('Referrer-Policy: strict-origin-when-cross-origin'), 'Missing referrer-policy');
  assert(content.includes('frame-ancestors'), 'Missing CSP frame-ancestors');

  // Verify caching headers
  assert(content.includes('/index.html'), 'Missing /index.html rule in _headers');
  assert(content.includes('max-age=0'), '/index.html must have max-age=0 for instant deployment invalidation');
  assert(content.includes('/assets/*'), 'Missing /assets/* rule in _headers');
  assert(content.includes('immutable'), '/assets/* must have immutable cache header');

  // Verify production SEO is not blocked
  assert(
    !content.includes('noindex'),
    'Production _headers must not contain noindex tag so search engines can index landing pages',
  );
}

async function testDistArtifactsPreservation(): Promise<void> {
  // If dist exists, check that _headers and _redirects are properly copied
  if (fs.existsSync(DIST_DIR)) {
    const distRedirects = path.join(DIST_DIR, '_redirects');
    const distHeaders = path.join(DIST_DIR, '_headers');
    assert(fs.existsSync(distRedirects), 'Vite build must preserve _redirects in dist/');
    assert(fs.existsSync(distHeaders), 'Vite build must preserve _headers in dist/');
  }
}

// ==========================================
// Test Suite Definition
// ==========================================

describe('Cloudflare Pages SPA Routing & Security Headers Spec (GOLIVE-24-C)', () => {
  it('should configure valid Cloudflare Pages SPA rewrite rule in _redirects', async () => {
    await testRedirectsConfiguration();
  });

  it('should configure production security headers and caching policy in _headers', async () => {
    await testHeadersConfiguration();
  });

  it('should ensure Vite build copies rules to output dist directory', async () => {
    await testDistArtifactsPreservation();
  });
});
