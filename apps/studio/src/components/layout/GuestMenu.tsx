import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'next-themes';
import {
  ChevronDown,
  Sun,
  Moon,
  Laptop,
  Crown,
  ExternalLink,
  Code2,
  SlidersHorizontal,
  Settings,
  Check,
  Sparkles,
  ArrowRight,
  LogIn,
  LayoutTemplate,
  UploadCloud,
  FolderGit2,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { cn } from '@/utils/cn';

export interface GuestMenuProps {
  onOpenProjects?: () => void;
  onOpenTemplates?: () => void;
  onOpenImport?: () => void;
  onOpenAutoTour?: () => void;
  onOpenDslEditor?: () => void;
  showPlayerControls?: boolean;
  onTogglePlayerControls?: () => void;
  className?: string;
}

export const GuestMenu: React.FC<GuestMenuProps> = ({
  onOpenProjects,
  onOpenTemplates,
  onOpenImport,
  onOpenAutoTour,
  onOpenDslEditor,
  showPlayerControls = false,
  onTogglePlayerControls,
  className = '',
}) => {
  const { t, i18n } = useTranslation(['auth', 'common', 'pricing']);
  const { theme, setTheme } = useTheme();
  const currentLang = (i18n.language || 'zh').startsWith('zh') ? 'zh' : 'en';

  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSignIn = () => {
    setIsOpen(false);
    const currentPath = window.location.pathname + window.location.search;
    const redirect = `/login?redirect=${encodeURIComponent(currentPath)}`;
    window.history.pushState(null, '', redirect);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleNavigate = (path: string) => {
    setIsOpen(false);
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const setAppLanguage = (lang: 'zh' | 'en') => {
    i18n.changeLanguage(lang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('focusflow_locale', lang);
    }
  };

  return (
    <div ref={menuRef} className={cn('relative inline-block text-left', className)}>
      {/* Trigger Capsule Button */}
      <button
        type="button"
        data-testid="topbar-guest-capsule"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'group flex items-center gap-1.5 h-8 px-2.5 rounded-full border border-border/80 bg-background/80 hover:bg-muted/60 transition-all duration-150 cursor-pointer shadow-xs focus:outline-none focus:ring-1 focus:ring-primary/40',
          isOpen && 'border-primary/40 ring-1 ring-primary/30'
        )}
        title={t('auth:guestMenuTitle', '偏好设置与工具')}
      >
        <Settings className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-300 group-hover:rotate-45 shrink-0" />
        <span className="text-xs font-medium text-foreground hidden md:inline">
          {t('auth:preferencesTitle', '偏好设置')}
        </span>
        <ChevronDown
          className={cn(
            'w-3 h-3 text-muted-foreground transition-transform duration-150 shrink-0',
            isOpen && 'rotate-180 text-foreground'
          )}
        />
      </button>

      {/* Popover Card */}
      {isOpen && (
        <div
          data-testid="guest-preferences-dropdown"
          className="absolute right-0 top-full mt-2 w-72 bg-card/95 dark:bg-card/90 backdrop-blur-xl border border-border rounded-2xl shadow-2xl p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150"
        >
          {/* 1. Guest Status Banner */}
          <div className="p-3 rounded-xl bg-muted/40 border border-border/50 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="font-semibold text-xs text-foreground">
                {t('auth:guestStatusTitle', '本地草稿运行中')}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {t('auth:guestUnlockNotice', '登录账号以解锁 4K 云端压制与多端实时同步。')}
            </p>
            <Button
              variant="cyan"
              size="xs"
              onClick={handleSignIn}
              className="w-full h-7 text-xs font-semibold gap-1.5 mt-0.5"
            >
              <LogIn className="w-3 h-3" />
              <span>{t('auth:guestSignIn', '登录')} / {t('auth:guestSignUp', '免费注册')}</span>
              <ArrowRight className="w-3 h-3 ml-auto opacity-70" />
            </Button>
          </div>

          {/* 2. System Preferences Section */}
          <div className="pt-2 px-1 space-y-2.5">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {t('auth:preferencesTitle', '系统偏好设置')}
            </div>

            {/* Theme Segmented Control */}
            <div className="space-y-1">
              <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                <span>{t('auth:themeLabel', '外观主题')}</span>
                <span className="font-mono text-[10px] text-foreground/70 uppercase">{theme || 'dark'}</span>
              </div>
              <div className="grid grid-cols-3 p-0.5 rounded-lg bg-muted/70 border border-border/60 text-xs">
                <button
                  type="button"
                  data-testid="theme-light-btn"
                  onClick={() => setTheme('light')}
                  className={cn(
                    'py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition-all text-[11px] cursor-pointer',
                    theme === 'light'
                      ? 'bg-background text-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Sun className="w-3 h-3 text-amber-500" />
                  <span>{t('auth:themeLight', '浅色')}</span>
                </button>
                <button
                  type="button"
                  data-testid="theme-system-btn"
                  onClick={() => setTheme('system')}
                  className={cn(
                    'py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition-all text-[11px] cursor-pointer',
                    theme === 'system'
                      ? 'bg-background text-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Laptop className="w-3 h-3 text-sky-500" />
                  <span>{t('auth:themeSystem', '系统')}</span>
                </button>
                <button
                  type="button"
                  data-testid="theme-dark-btn"
                  onClick={() => setTheme('dark')}
                  className={cn(
                    'py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition-all text-[11px] cursor-pointer',
                    theme === 'dark'
                      ? 'bg-background text-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Moon className="w-3 h-3 text-primary" />
                  <span>{t('auth:themeDark', '深色')}</span>
                </button>
              </div>
            </div>

            {/* Language Segmented Control */}
            <div className="space-y-1 pt-0.5">
              <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                <span>{t('auth:languageLabel', '显示语言')}</span>
                <span className="font-mono text-[10px] text-foreground/70 uppercase">{currentLang}</span>
              </div>
              <div className="grid grid-cols-2 p-0.5 rounded-lg bg-muted/70 border border-border/60 text-xs">
                <button
                  type="button"
                  data-testid="locale-zh-btn"
                  onClick={() => setAppLanguage('zh')}
                  className={cn(
                    'py-1 px-2 rounded-md flex items-center justify-center gap-1.5 transition-all text-[11px] cursor-pointer',
                    currentLang === 'zh'
                      ? 'bg-background text-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>🇨🇳</span>
                  <span>中文</span>
                </button>
                <button
                  type="button"
                  data-testid="locale-en-btn"
                  onClick={() => setAppLanguage('en')}
                  className={cn(
                    'py-1 px-2 rounded-md flex items-center justify-center gap-1.5 transition-all text-[11px] cursor-pointer',
                    currentLang === 'en'
                      ? 'bg-background text-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span>🇺🇸</span>
                  <span>English</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3. Commercial & Documentation Links */}
          <div className="pt-2 mt-2 border-t border-border/50 space-y-0.5">
            <button
              type="button"
              onClick={() => handleNavigate('/pricing')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-2">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>{t('auth:viewPricing', '查看商业方案与定价')}</span>
              </div>
              <ExternalLink className="w-3 h-3 text-muted-foreground" />
            </button>

            <button
              type="button"
              disabled
              title={t('common:comingSoonBadge', '即将推出')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-muted-foreground opacity-50 cursor-not-allowed text-left select-none"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-muted-foreground" />
                <span>{t('auth:documentation', '使用指南与文档')}</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground">
                {t('common:comingSoonBadge', '即将推出')}
              </span>
            </button>
          </div>

          {/* 4. Assets & Templates (If provided) */}
          {(onOpenProjects || onOpenTemplates || onOpenImport || onOpenAutoTour) && (
            <div className="pt-1 mt-1 border-t border-border/50 space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-mono text-muted-foreground uppercase">
                {t('auth:projectAssetsTitle', '工程与资产')}
              </div>
              {onOpenProjects && (
                <button
                  type="button"
                  data-testid="guest-open-projects-btn"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenProjects();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
                >
                  <FolderGit2 className="w-3.5 h-3.5 text-primary" />
                  <span>{t('auth:myProjects', '我的项目列表')}</span>
                </button>
              )}
              {onOpenTemplates && (
                <button
                  type="button"
                  data-testid="guest-open-templates-btn"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenTemplates();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
                >
                  <LayoutTemplate className="w-3.5 h-3.5 text-primary" />
                  <span>{t('auth:featuredTemplates', '官方精选模板')}</span>
                </button>
              )}
              {onOpenImport && (
                <button
                  type="button"
                  data-testid="guest-open-import-btn"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenImport();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{t('auth:newDiagramProject', '新建底图工程')}</span>
                </button>
              )}
              {onOpenAutoTour && (
                <button
                  type="button"
                  data-testid="guest-open-auto-tour-btn"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenAutoTour();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-cyan-500 hover:bg-cyan-500/10 transition-colors cursor-pointer text-left font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{t('auth:autoTour', 'AI 智能导览')}</span>
                </button>
              )}
            </div>
          )}

          {/* 5. Developer Tools Section */}
          {(onOpenDslEditor || onTogglePlayerControls) && (
            <div className="pt-1 mt-1 border-t border-border/50 space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-mono text-muted-foreground uppercase">
                {t('auth:devTools', '开发者工具')}
              </div>
              {onOpenDslEditor && (
                <button
                  type="button"
                  data-testid="menu-open-dsl-btn"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenDslEditor();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
                >
                  <Code2 className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{t('auth:dslCodeEditor', '实时 DSL 代码编辑器')}</span>
                </button>
              )}
              {onTogglePlayerControls && (
                <button
                  type="button"
                  data-testid="toggle-player-controls-btn"
                  title={showPlayerControls ? t('common:hidePlayerControls', '隐藏悬浮播放控制岛') : t('common:showPlayerControls', '显示悬浮播放控制岛')}
                  onClick={() => {
                    setIsOpen(false);
                    onTogglePlayerControls();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500" />
                    <span>{t('common:detachedPlayerControls', '悬浮播放控制岛')}</span>
                  </div>
                  {showPlayerControls && <Check className="w-3.5 h-3.5 text-primary" />}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GuestMenu;
