/**
 * Safe redirect URL parser preventing open redirect vulnerabilities (CWE-601).
 * Ensures that redirect targets are strictly relative URLs starting with '/' and
 * rejects protocol-relative ('//') or external scheme-containing ('javascript:', 'http:') vectors.
 */
export function getSafeRedirectUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return '/';
  const trimmed = rawUrl.trim();
  
  // Must start with single '/', must not start with '//' (protocol-relative)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    // Isolate path component before query string to inspect for protocol colons
    const pathPart = trimmed.split('?')[0];
    if (!pathPart.includes(':') && !pathPart.includes('\\')) {
      return trimmed;
    }
  }
  
  return '/';
}
