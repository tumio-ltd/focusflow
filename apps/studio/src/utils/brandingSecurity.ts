/**
 * FocusFlow Custom Branding Security & Sanitization Utilities
 * Implements Spec 73 §7.2: Anti-tamper, XSS prevention, and protocol validation.
 */

/**
 * Validates and sanitizes a custom branding website URL.
 * Only allows HTTP and HTTPS protocols to prevent XSS (e.g. javascript: or data: pseudo-protocols).
 */
export function sanitizeWebsiteUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  // Reject javascript:, vbscript:, data:, or any non-http(s) scheme
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    // If user entered "example.com" without scheme, check if auto-prefixing https:// works
    if (!trimmed.includes('://') && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(trimmed)) {
      try {
        const withHttps = new URL(`https://${trimmed}`);
        return withHttps.toString();
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

/**
 * Validates logo file before uploading.
 * Restricts to web images (PNG, JPEG, WebP, SVG) and enforces reasonable file size limits (<= 2MB).
 */
export function validateLogoFile(file: File): { valid: boolean; error?: string } {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: '仅支持 PNG、JPG、WebP 或矢量 SVG 格式的品牌 Logo 图片',
    };
  }

  const maxSizeBytes = 2 * 1024 * 1024; // 2MB
  if (file.size > maxSizeBytes) {
    return {
      valid: false,
      error: 'Logo 图片大小不能超过 2MB',
    };
  }

  return { valid: true };
}

/**
 * Sanitizes brand name to prevent HTML injection and excessive length.
 */
export function sanitizeBrandName(name?: string, maxLength = 40): string {
  if (!name) return '';
  return name
    .replace(/<[^>]*>/g, '') // Strip full HTML tags like <script>
    .replace(/[<>'"]/g, '')   // Strip any remaining brackets or quotes
    .trim()
    .slice(0, maxLength);
}
