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

  // Verify root entry remains indexable while private/billing/Phase 1 share routes enforce noindex
  const rootHeaderBlock = content.split('\n# Route-Level Search Index Isolation')[0] ?? '';
  assert(
    !rootHeaderBlock.includes('noindex'),
    'Root /* and /index.html _headers blocks must not emit noindex so search engines can index /',
  );
  for (const noindexRoute of [
    '/login*',
    '/register*',
    '/billing*',
    '/pricing*',
    '/checkout*',
    '/share/*',
    '/p/*',
    '/embed/*',
    '/s/*',
  ]) {
    assert(
      content.includes(`${noindexRoute}\n  X-Robots-Tag: noindex, nofollow`),
      `Missing X-Robots-Tag: noindex, nofollow header rule for ${noindexRoute}`,
    );
  }
}

async function testDistArtifactsPreservation(): Promise<void> {
  // If dist exists, check that _headers, _redirects, robots.txt, and llms.txt are properly copied
  if (fs.existsSync(DIST_DIR)) {
    const distRedirects = path.join(DIST_DIR, '_redirects');
    const distHeaders = path.join(DIST_DIR, '_headers');
    const distRobots = path.join(DIST_DIR, 'robots.txt');
    const distLlms = path.join(DIST_DIR, 'llms.txt');
    assert(fs.existsSync(distRedirects), 'Vite build must preserve _redirects in dist/');
    assert(fs.existsSync(distHeaders), 'Vite build must preserve _headers in dist/');
    assert(fs.existsSync(distRobots), 'Vite build must copy robots.txt to dist/');
    assert(fs.existsSync(distLlms), 'Vite build must copy llms.txt to dist/');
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
