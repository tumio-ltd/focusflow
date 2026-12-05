/**
 * FocusFlow Payment & Legal Compliance Policy Links
 * Adheres to docs-internal/26_GLOBAL_PAYMENT_COMPLIANCE_PAGES_SPEC.md § 5.3
 * Host: https://www.tumio.site/
 */

export const SUPPORT_EMAIL = 'support@tumio.site';

export interface CompliancePolicyUrls {
  terms: string;
  privacy: string;
  refund: string;
  /**
   * Dedicated Security Whitepaper URL (Post-production feature: OPT-SECURITY-WHITEPAPER)
   */
  security?: string;
  supportEmail: string;
}

export function getCompliancePolicyUrls(lang: string = 'en'): CompliancePolicyUrls {
  const policyLang = lang.startsWith('zh') ? 'zh' : 'en';
  const base = `https://www.tumio.site/${policyLang}/policies`;
  return {
    terms: `${base}/terms/focusflow`,
    privacy: `${base}/privacy/focusflow`,
    refund: `${base}/refund/focusflow`,
    supportEmail: SUPPORT_EMAIL,
  };
}
