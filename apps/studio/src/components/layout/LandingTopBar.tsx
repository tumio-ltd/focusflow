import React from 'react';
import { useTranslation } from 'react-i18next';
import { LogIn } from 'lucide-react';
import { Button, BrandLogo } from '@/components/ui';
import { useAuthStore } from '@/stores';
import { GuestMenu } from './GuestMenu';
import { UserAccountMenu } from './UserAccountMenu';

export interface LandingTopBarProps {
  onBackToWorkbench?: () => void;
  activeNav?: 'pricing' | 'features' | 'billing' | 'docs';
}

export const LandingTopBar: React.FC<LandingTopBarProps> = ({
  onBackToWorkbench,
  activeNav = 'pricing',
}) => {
  const { t } = useTranslation(['pricing', 'common', 'auth']);
  const { isAuthenticated, user } = useAuthStore();

  const handleBack = () => {
    if (onBackToWorkbench) {
      onBackToWorkbench();
    } else {
      window.history.pushState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleSignIn = () => {
    const currentPath = window.location.pathname + window.location.search;
    const redirect = `/login?redirect=${encodeURIComponent(currentPath)}`;
    window.history.pushState(null, '', redirect);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleScrollToSection = (sectionId: string) => {
    const isPricingPage = window.location.pathname === '/pricing';
    if (isPricingPage) {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        window.history.replaceState(null, '', `/pricing#${sectionId}`);
      }
    } else {
      window.location.href = `/pricing#${sectionId}`;
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border transition-colors duration-150">
      <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between">
        {/* Left: Clean Brand Logo (Logo acts as home/canvas link) */}
        <div className="flex items-center">
          <button
            onClick={handleBack}
            className="flex items-center group cursor-pointer focus:outline-none"
            title="FocusFlow · 返回画布"
          >
            <BrandLogo size="md" />
          </button>
        </div>

        {/* Center: Navigation Links (Pricing -> Features -> FAQ -> Billing) */}
        <nav className="hidden md:flex items-center gap-8">
          <a
            href="/pricing"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState(null, '', '/pricing');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className={`text-xs font-semibold tracking-wide transition-colors ${
              activeNav === 'pricing'
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('pricing:navPricing')}
          </a>

          <a
            href="/pricing#matrix"
            onClick={(e) => {
              e.preventDefault();
              handleScrollToSection('matrix');
            }}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {t('pricing:navMatrix')}
          </a>

          <a
            href="/pricing#faq"
            onClick={(e) => {
              e.preventDefault();
              handleScrollToSection('faq');
            }}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {t('pricing:navFaq')}
          </a>

          <a
            href="/billing"
            onClick={(e) => {
              e.preventDefault();
              window.history.pushState(null, '', '/billing');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
            className={`text-xs font-semibold tracking-wide transition-colors ${
              activeNav === 'billing'
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('pricing:navBilling')}
          </a>
        </nav>

        {/* Right: State-Aware Account / Guest Controls */}
        <div className="flex items-center gap-2.5">
          {isAuthenticated && user ? (
            <UserAccountMenu />
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={handleSignIn}
                className="h-8 px-2.5 text-xs text-foreground hover:bg-muted/70 font-medium gap-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t('auth:guestSignIn', '登录')}</span>
              </Button>
              <GuestMenu />
            </div>
          )}

          <Button
            variant="cta"
            onClick={handleBack}
            className="hidden sm:inline-flex h-8 px-3.5 text-xs font-semibold"
          >
            {t('pricing:enterWorkbench')}
          </Button>
        </div>
      </div>
    </header>
  );
};
