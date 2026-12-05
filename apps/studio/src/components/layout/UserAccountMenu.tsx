import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'next-themes';
import {
  ChevronDown,
  Building2,
  Check,
  CreditCard,
  Crown,
  LogOut,
  Loader2,
  Sparkles,
  Sun,
  Moon,
  Laptop,
  Code2,
  SlidersHorizontal,
  Settings,
  FolderGit2,
  LayoutTemplate,
  UploadCloud,
  Share2,
} from 'lucide-react';
import { toast } from '@/components/ui';
import { useAuthStore } from '@/stores';
import { cn } from '@/utils/cn';

export interface UserAccountMenuProps {
  onOpenProjects?: () => void;
  onOpenTemplates?: () => void;
  onOpenImport?: () => void;
  onOpenAutoTour?: () => void;
  onOpenShare?: () => void;
  onOpenDslEditor?: () => void;
  showPlayerControls?: boolean;
  onTogglePlayerControls?: () => void;
  className?: string;
}

export const UserAccountMenu: React.FC<UserAccountMenuProps> = ({
  onOpenProjects,
  onOpenTemplates,
  onOpenImport,
  onOpenAutoTour,
  onOpenShare,
  onOpenDslEditor,
  showPlayerControls = false,
  onTogglePlayerControls,
  className = '',
}) => {
  const { t, i18n } = useTranslation(['auth', 'common']);
  const { theme, setTheme } = useTheme();
  const currentLang = (i18n.language || 'zh').startsWith('zh') ? 'zh' : 'en';

  const {
    user,
    workspaces,
    activeWorkspaceId,
    switchWorkspace,
    logout,
  } = useAuthStore();

  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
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

  if (!user) return null;

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];
  const userInitials = (user.name || user.email || 'U').slice(0, 1).toUpperCase();
  const tier = (user.tier || 'FREE').toUpperCase();

  const handleSwitchWorkspace = (wsId: string, wsName: string) => {
    if (wsId === activeWorkspaceId) {
      setIsOpen(false);
      return;
    }
    switchWorkspace(wsId);
    toast.success(t('auth:switchWorkspaceSuccess', { name: wsName }));
    setIsOpen(false);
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

  const handleSignOut = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success(t('auth:signOutSuccess', '已安全退出登录。'));
      setIsOpen(false);
      // If currently on a private/account-restricted route, return to root
      if (typeof window !== 'undefined' && window.location.pathname === '/billing') {
        window.history.pushState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } catch (err) {
      console.error('Logout failed:', err);
      toast.error(t('auth:signOutFailed', '退出登录失败，请重试'));
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div ref={menuRef} className={cn('relative inline-block text-left', className)}>
      {/* Trigger Capsule Button */}
      <button
        type="button"
        data-testid="topbar-user-capsule"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'flex items-center gap-2 h-8 pl-1.5 pr-2 rounded-full border border-border/80 bg-background/80 hover:bg-muted/60 transition-all duration-150 cursor-pointer shadow-xs focus:outline-none focus:ring-1 focus:ring-primary/40',
          isOpen && 'border-primary/40 ring-1 ring-primary/30'
        )}
      >
        {/* User Avatar Circle */}
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name || user.email}
            className="w-5 h-5 rounded-full object-cover shrink-0"
          />
        ) : (
          <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 shadow-xs">
            {userInitials}
          </div>
        )}

        {/* Display Handle / Workspace */}
        <span className="text-xs font-medium text-foreground truncate max-w-[90px] sm:max-w-[110px] text-left">
          {activeWorkspace?.name || user.name || user.email}
        </span>

        {/* Membership Tier Badge */}
        {tier === 'PRO' ? (
          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-sky-500/15 text-sky-500 dark:text-sky-400 border border-sky-500/25">
            PRO
          </span>
        ) : tier === 'ENTERPRISE' ? (
          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
            ENT
          </span>
        ) : (
          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-semibold bg-muted text-muted-foreground border border-border">
            FREE
          </span>
        )}

        <ChevronDown
          className={cn(
            'w-3 h-3 text-muted-foreground transition-transform duration-150 shrink-0',
            isOpen && 'rotate-180 text-foreground'
          )}
        />
      </button>

      {/* Popover Dropdown Card */}
      {isOpen && (
        <div
          data-testid="user-account-dropdown"
          className="absolute right-0 top-full mt-2 w-72 bg-card/95 dark:bg-card/90 backdrop-blur-xl border border-border rounded-2xl shadow-2xl p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150"
        >
          {/* 1. User Profile Header */}
          <div className="p-3 rounded-xl bg-muted/40 border border-border/50 flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-border"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-sm">
                  {userInitials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-xs text-foreground truncate">
                  {user.name || t('auth:personalWorkspace')}
                </div>
                <div className="text-[11px] text-muted-foreground truncate font-mono">
                  {user.email}
                </div>
              </div>
            </div>

            {/* Tier Status & Upgrade/Manage CTA */}
            <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Plan:</span>
                <span
                  className={cn(
                    'font-mono font-bold uppercase',
                    tier === 'PRO' && 'text-sky-500 dark:text-sky-400',
                    tier === 'ENTERPRISE' && 'text-amber-500 dark:text-amber-400',
                    tier === 'FREE' && 'text-muted-foreground'
                  )}
                >
                  {tier === 'PRO'
                    ? t('auth:tierPro')
                    : tier === 'ENTERPRISE'
                    ? t('auth:tierEnterprise')
                    : t('auth:tierFree')}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleNavigate(tier === 'FREE' ? '/pricing' : '/billing')}
                className="text-primary hover:underline font-semibold cursor-pointer"
              >
                {tier === 'FREE' ? t('auth:upgradePlan') : t('auth:managePlan')}
              </button>
            </div>
          </div>

          {/* 2. Workspace Switcher Section */}
          {workspaces.length > 0 && (
            <div className="pt-2 pb-1">
              <div className="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{t('auth:workspacesTitle')}</span>
                </span>
                <span className="text-[10px] font-mono px-1 rounded bg-muted text-muted-foreground">
                  {workspaces.length}
                </span>
              </div>

              <div className="max-h-36 overflow-y-auto space-y-0.5 pt-0.5 scrollbar-thin">
                {workspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => handleSwitchWorkspace(ws.id, ws.name)}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer text-left',
                        isActive
                          ? 'bg-primary/10 text-primary font-semibold'
                          : 'text-foreground hover:bg-muted/70'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate">{ws.name}</span>
                        {ws.role && (
                          <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-muted/80 text-muted-foreground uppercase">
                            {ws.role}
                          </span>
                        )}
                      </div>
                      {isActive && <Check className="w-3.5 h-3.5 text-primary shrink-0 ml-1" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. System Preferences Section */}
          <div className="pt-2 px-1 border-t border-border/50 space-y-2.5">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Settings className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t('auth:preferencesTitle', '系统偏好设置')}</span>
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

          {/* 4. Projects & Assets Section (If provided) */}
          {(onOpenProjects || onOpenTemplates || onOpenImport || onOpenAutoTour || onOpenShare) && (
            <div className="pt-2 mt-2 border-t border-border/50 space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-mono text-muted-foreground uppercase">
                {t('auth:projectAssetsTitle', '工程与资产')}
              </div>
              {onOpenProjects && (
                <button
                  type="button"
                  data-testid="account-open-projects-btn"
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
                  data-testid="account-open-templates-btn"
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
                  data-testid="account-open-import-btn"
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
              {onOpenShare && (
                <button
                  type="button"
                  data-testid="account-open-share-btn"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenShare();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
                >
                  <Share2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{t('auth:shareProject', '分享工程短链')}</span>
                </button>
              )}
              {onOpenAutoTour && (
                <button
                  type="button"
                  data-testid="account-open-auto-tour-btn"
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

          {/* 5. Navigation Links */}
          <div className="pt-2 mt-2 border-t border-border/50 space-y-0.5">
            <button
              type="button"
              onClick={() => handleNavigate('/billing')}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
            >
              <CreditCard className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{t('auth:billingAndUsage')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate('/pricing')}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('auth:upgradePlan')}</span>
            </button>

            <button
              type="button"
              disabled
              title={t('common:comingSoonBadge', '即将推出')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-muted-foreground opacity-50 cursor-not-allowed text-left select-none"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-muted-foreground" />
                <span>{t('auth:documentation')}</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground">
                {t('common:comingSoonBadge', '即将推出')}
              </span>
            </button>
          </div>

          {/* 5. Developer Tools Section (If provided) */}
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

          {/* 6. Danger Zone: Sign Out */}
          <div className="pt-1 mt-1 border-t border-border/50">
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={handleSignOut}
              data-testid="account-signout-btn"
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <div className="flex items-center gap-2">
                {isLoggingOut ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                <span>{isLoggingOut ? t('auth:signingOut') : t('auth:signOut')}</span>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserAccountMenu;
