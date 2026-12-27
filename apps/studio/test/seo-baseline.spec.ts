// apps/studio/test/seo-baseline.spec.ts
import assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import {
  STUDIO_CANONICAL_URL,
  STUDIO_DEFAULT_TITLE,
  applyRouteSeo,
  resolveRouteSeo,
} from '../src/utils/routeSeo.ts';

const STUDIO_HTML_PATH = path.resolve(process.cwd(), 'apps/studio/index.html');
const STUDIO_DIST_HTML_PATH = path.resolve(process.cwd(), 'apps/studio/dist/index.html');
const ADMIN_HTML_PATH = path.resolve(process.cwd(), 'apps/admin/index.html');
const ROBOTS_TXT_PATH = path.resolve(process.cwd(), 'apps/studio/public/robots.txt');
const LLMS_TXT_PATH = path.resolve(process.cwd(), 'apps/studio/public/llms.txt');
const EXPECTED_OG_IMAGE = 'https://assets.tumio.site/focusflow/docs/focusflow_workflow_light_en.png';

interface MockHeadNode {
  tagName: string;
  attrs: Record<string, string>;
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | undefined;
  remove: () => void;
}

function createMockDocument() {
  const children: MockHeadNode[] = [];
  const makeNode = (tagName: string): MockHeadNode => {
    const node: MockHeadNode = {
      tagName: tagName.toUpperCase(),
      attrs: {},
      setAttribute(name: string, value: string) {
        this.attrs[name] = value;
      },
      getAttribute(name: string) {
        return this.attrs[name];
      },
      remove() {
        const idx = children.indexOf(this);
        if (idx >= 0) children.splice(idx, 1);
      },
    };
    return node;
  };

  const canonical = makeNode('link');
  canonical.setAttribute('rel', 'canonical');
  canonical.setAttribute('href', STUDIO_CANONICAL_URL);
  children.push(canonical);

  const head = {
    appendChild(node: MockHeadNode) {
      children.push(node);
      return node;
    },
    querySelectorAll(selector: string) {
      if (selector === 'meta[name="robots"]') {
        return children.filter((n) => n.tagName === 'META' && n.attrs.name === 'robots');
      }
      if (selector === 'link[rel="canonical"]') {
        return children.filter((n) => n.tagName === 'LINK' && n.attrs.rel === 'canonical');
      }
      return [];
    },
  };

  return {
    title: STUDIO_DEFAULT_TITLE,
    head,
    createElement(tag: string) {
      return makeNode(tag);
    },
    _children: children,
  };
}

// ==========================================
// Extracted Test Assertion Functions
// ==========================================

async function testStudioHtmlSeoBaseline(): Promise<void> {
  const html = fs.readFileSync(STUDIO_HTML_PATH, 'utf-8');

  assert(html.includes('<meta\n      name="description"') || html.includes('name="description"'), 'Missing meta description');
  assert(
    html.includes(`<link rel="canonical" href="${STUDIO_CANONICAL_URL}"`),
    'Missing root canonical link pointing to https://focusflow.tumio.site/',
  );
  assert(!html.includes('noindex'), 'Studio root index.html must remain statically indexable');
  assert(html.includes(`content="${EXPECTED_OG_IMAGE}"`), 'Missing CDN og:image / twitter:image URL');
  assert(html.includes('property="og:title"'), 'Missing og:title');
  assert(html.includes('name="twitter:card"'), 'Missing twitter:card');

  const jsonLdMatch = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  assert(jsonLdMatch, 'Missing application/ld+json script block in apps/studio/index.html');

  const parsed = JSON.parse(jsonLdMatch[1]) as Record<string, unknown>;
  assert.strictEqual(parsed['@type'], 'SoftwareApplication');
  assert.strictEqual(parsed['@id'], 'https://www.tumio.site/#focusflow');
  assert.strictEqual(parsed['url'], STUDIO_CANONICAL_URL);
  const publisher = parsed['publisher'] as Record<string, unknown>;
  assert.strictEqual(publisher?.['@id'], 'https://www.tumio.site/#organization');
}

async function testAdminHtmlFallbackNoindex(): Promise<void> {
  const html = fs.readFileSync(ADMIN_HTML_PATH, 'utf-8');
  assert(
    html.includes('<meta name="robots" content="noindex, nofollow"'),
    'apps/admin/index.html must include fallback <meta name="robots" content="noindex, nofollow" />',
  );
}

async function testRouteSeoMutualExclusionAndReturnToRoot(): Promise<void> {
  const doc = createMockDocument();

  const noindexRoutes = [
    '/login',
    '/register',
    '/billing',
    '/pricing',
    '/checkout',
    '/share/proj_123',
    '/p/proj_123',
    '/embed/demo-slug',
    '/s/short-slug',
  ];

  for (const pathname of noindexRoutes) {
    const cfg = resolveRouteSeo({ pathname, search: '', hostname: 'focusflow.tumio.site' });
    assert.strictEqual(cfg.noindex, true, `${pathname} must resolve to noindex=true`);
    assert.strictEqual(cfg.canonicalUrl, null, `${pathname} must remove canonicalUrl`);

    applyRouteSeo(cfg, doc as unknown as Document);
    assert.strictEqual(doc.head.querySelectorAll('link[rel="canonical"]').length, 0, `${pathname} must remove <link rel="canonical">`);
    const robots = doc.head.querySelectorAll('meta[name="robots"]');
    assert.strictEqual(robots.length, 1, `${pathname} must emit exactly one robots meta tag`);
    assert.strictEqual(robots[0].getAttribute('content'), 'noindex, nofollow');
  }

  for (const search of ['?pricing=1', '?checkout=pro', '?subscription=manage']) {
    const cfg = resolveRouteSeo({ pathname: '/', search, hostname: 'focusflow.tumio.site' });
    assert.strictEqual(cfg.noindex, true, `/${search} must resolve to noindex=true`);
    assert.strictEqual(cfg.canonicalUrl, null, `/${search} must omit canonicalUrl`);
    applyRouteSeo(cfg, doc as unknown as Document);
    assert.strictEqual(doc.head.querySelectorAll('link[rel="canonical"]').length, 0);
    assert.strictEqual(doc.head.querySelectorAll('meta[name="robots"]').length, 1);
  }

  // Staging host protection
  const stagingCfg = resolveRouteSeo({ pathname: '/', search: '', hostname: 'stage-focusflow.tumio.site' });
  assert.strictEqual(stagingCfg.noindex, true, 'Staging host must enforce noindex');
  assert.strictEqual(stagingCfg.canonicalUrl, null, 'Staging host must remove canonical');

  // Return to '/' must clear noindex, restore root canonical, and restore default title
  const rootCfg = resolveRouteSeo({ pathname: '/', search: '', hostname: 'focusflow.tumio.site' });
  assert.strictEqual(rootCfg.noindex, false);
  assert.strictEqual(rootCfg.canonicalUrl, STUDIO_CANONICAL_URL);
  assert.strictEqual(rootCfg.title, STUDIO_DEFAULT_TITLE);

  applyRouteSeo(rootCfg, doc as unknown as Document);
  assert.strictEqual(doc.title, STUDIO_DEFAULT_TITLE);
  assert.strictEqual(doc.head.querySelectorAll('meta[name="robots"]').length, 0, 'Returning to / must clear noindex');
  const restoredCanonicals = doc.head.querySelectorAll('link[rel="canonical"]');
  assert.strictEqual(restoredCanonicals.length, 1, 'Returning to / must restore root canonical');
  assert.strictEqual(restoredCanonicals[0].getAttribute('href'), STUDIO_CANONICAL_URL);
}

async function testRobotsAndLlmsFiles(): Promise<void> {
  assert(fs.existsSync(ROBOTS_TXT_PATH), 'Missing apps/studio/public/robots.txt');
  assert(fs.existsSync(LLMS_TXT_PATH), 'Missing apps/studio/public/llms.txt');

  const robots = fs.readFileSync(ROBOTS_TXT_PATH, 'utf-8');
  assert(robots.includes('Allow: /$'), 'robots.txt must allow root /$');
  assert(robots.includes('Allow: /llms.txt'), 'robots.txt must allow /llms.txt');
  for (const disallowed of ['/login', '/register', '/billing', '/pricing', '/checkout', '/api/']) {
    assert(robots.includes(`Disallow: ${disallowed}`), `robots.txt must disallow ${disallowed}`);
  }
  assert(!robots.includes('Disallow: /project/'), 'robots.txt must not use placeholder /project/ rule');
  assert(!robots.includes('Disallow: /workspace/'), 'robots.txt must not use placeholder /workspace/ rule');
  assert(robots.includes('User-agent: OAI-SearchBot'));
  assert(robots.includes('User-agent: ClaudeBot'));
  assert(robots.includes('User-agent: PerplexityBot'));
  assert(robots.includes('Sitemap: https://www.tumio.site/sitemap.xml'), 'robots.txt must declare Sitemap');

  const llms = fs.readFileSync(LLMS_TXT_PATH, 'utf-8');
  assert(llms.includes('# FocusFlow Studio (by Tumio Soft)'));
  assert(llms.includes('https://focusflow.tumio.site/'));
  assert(llms.includes('https://www.tumio.site/en/pricing?product=focusflow'));
  assert(llms.includes('https://www.tumio.site/en/policies/terms/focusflow/latest'));
  assert(llms.includes('https://www.tumio.site/llms-full.txt'));
  assert(llms.includes('support@tumio.site'));

  if (fs.existsSync(STUDIO_DIST_HTML_PATH)) {
    const distHtml = fs.readFileSync(STUDIO_DIST_HTML_PATH, 'utf-8');
    assert(
      !distHtml.includes('./assets/') && distHtml.includes('/assets/'),
      'Built dist/index.html must reference root-absolute /assets/ so nested routes (/share/*, /p/*, /embed/*, /s/*) load scripts',
    );
  }
}

// ==========================================
// Test Suite Definition
// ==========================================

describe('FocusFlow SEO Baseline & Route Noindex Isolation (TASK-FF-SEO-HTML)', () => {
  it('should configure Studio index.html metadata, OG/Twitter cards, and JSON-LD anchors', async () => {
    await testStudioHtmlSeoBaseline();
  });

  it('should configure fallback noindex meta in apps/admin/index.html', async () => {
    await testAdminHtmlFallbackNoindex();
  });

  it('should enforce noindex/canonical mutual exclusion and restore root head on return to /', async () => {
    await testRouteSeoMutualExclusionAndReturnToRoot();
  });

  it('should configure FocusFlow robots.txt and llms.txt contracts (TASK-FF-SEO-HEADERS)', async () => {
    await testRobotsAndLlmsFiles();
  });
});
