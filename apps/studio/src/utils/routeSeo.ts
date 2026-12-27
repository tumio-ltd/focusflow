/**
 * Route-level SEO & crawl isolation manager for FocusFlow Studio (CSR SPA).
 * Ensures noindex routes never coexist with a root canonical link, and cleanly
 * restores root canonical + indexability when navigating back to '/'.
 */

export const STUDIO_CANONICAL_URL = 'https://focusflow.tumio.site/';
export const STUDIO_DEFAULT_TITLE = 'FocusFlow Studio - 现代化架构图与视觉故事板创作工作台';

const NOINDEX_QUERY_KEYS = [
  'pricing',
  'checkout',
  'subscription',
  'upgrade',
  'preview_region',
] as const;

export interface RouteSeoInput {
  pathname: string;
  search?: string;
  hostname?: string;
}

export interface RouteSeoConfig {
  title: string;
  noindex: boolean;
  canonicalUrl: string | null;
}

/**
 * Treat non-production preview/staging domains as noindex to avoid test-site index pollution,
 * while preserving root indexability for production and local verification.
 */
export function isNonProductionHost(hostname?: string): boolean {
  if (!hostname) return false;
  const host = hostname.toLowerCase();
  if (host === 'focusflow.tumio.site' || host === 'localhost' || host === '127.0.0.1') {
    return false;
  }
  return host.startsWith('stage-') || host.endsWith('.pages.dev');
}

/** Resolve route-specific title, robots noindex flag, and canonical URL. */
export function resolveRouteSeo(input: RouteSeoInput): RouteSeoConfig {
  const pathname = input.pathname || '/';
  const sp = new URLSearchParams(input.search || '');
  const hasNoindexQuery = NOINDEX_QUERY_KEYS.some((key) => sp.has(key));
  const nonProdHost = isNonProductionHost(input.hostname);

  const noindexConfig = (title: string): RouteSeoConfig => ({
    title,
    noindex: true,
    canonicalUrl: null,
  });

  if (pathname === '/login' || pathname.startsWith('/login/')) {
    return noindexConfig('登录 | FocusFlow Studio');
  }
  if (pathname === '/register' || pathname.startsWith('/register/')) {
    return noindexConfig('注册账号 | FocusFlow Studio');
  }
  if (pathname === '/pricing' || pathname.startsWith('/pricing/')) {
    return noindexConfig('商业方案与定价 | FocusFlow Studio');
  }
  if (pathname === '/billing' || pathname.startsWith('/billing/')) {
    return noindexConfig('账单与订阅管理 | FocusFlow Studio');
  }
  if (pathname === '/checkout' || pathname.startsWith('/checkout/')) {
    return noindexConfig('订单结算 | FocusFlow Studio');
  }
  if (pathname.startsWith('/share/') || pathname.startsWith('/p/')) {
    return noindexConfig('交互式演示作品 | FocusFlow Studio');
  }
  if (pathname.startsWith('/embed/')) {
    return noindexConfig('嵌入式演播视图 | FocusFlow Studio');
  }
  if (pathname.startsWith('/s/')) {
    return noindexConfig('短链演播视图 | FocusFlow Studio');
  }

  if (hasNoindexQuery) {
    return noindexConfig('订阅与升级 | FocusFlow Studio');
  }

  if (nonProdHost) {
    return noindexConfig(STUDIO_DEFAULT_TITLE);
  }

  return {
    title: STUDIO_DEFAULT_TITLE,
    noindex: false,
    canonicalUrl: STUDIO_CANONICAL_URL,
  };
}

/**
 * Apply the resolved SEO configuration to document head, enforcing mutual exclusion
 * between <meta name="robots" content="noindex, nofollow"> and <link rel="canonical">.
 */
export function applyRouteSeo(config: RouteSeoConfig, doc: Document): void {
  doc.title = config.title;
  const head = doc.head;
  if (!head) return;

  const existingRobots = Array.from(head.querySelectorAll('meta[name="robots"]'));
  if (config.noindex) {
    const primary = existingRobots[0] ?? doc.createElement('meta');
    primary.setAttribute('name', 'robots');
    primary.setAttribute('content', 'noindex, nofollow');
    if (!existingRobots[0]) {
      head.appendChild(primary);
    }
    for (const extra of existingRobots.slice(1)) {
      extra.remove();
    }
  } else {
    for (const meta of existingRobots) {
      meta.remove();
    }
  }

  const existingCanonicals = Array.from(head.querySelectorAll('link[rel="canonical"]'));
  if (config.canonicalUrl) {
    const primary = existingCanonicals[0] ?? doc.createElement('link');
    primary.setAttribute('rel', 'canonical');
    primary.setAttribute('href', config.canonicalUrl);
    if (!existingCanonicals[0]) {
      head.appendChild(primary);
    }
    for (const extra of existingCanonicals.slice(1)) {
      extra.remove();
    }
  } else {
    for (const link of existingCanonicals) {
      link.remove();
    }
  }
}
