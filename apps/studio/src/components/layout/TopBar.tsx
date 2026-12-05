import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Undo2, 
  Redo2, 
  Save, 
  Download, 
  Check, 
  Edit3,
  UploadCloud,
  Play,
  LogIn,
} from 'lucide-react';
import { Button, Badge, Tooltip, BrandLogo } from '@/components/ui';
import { isModeBEnabled } from '@/utils/featureFlags';
import { useAuthStore } from '@/stores';
import { GuestMenu } from './GuestMenu';
import { UserAccountMenu } from './UserAccountMenu';

export interface TopBarProps {
  title?: string;
  onTitleChange?: (newTitle: string) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onSave?: () => void;
  onExport?: () => void;
  onOpenTemplates?: () => void;
  onOpenProjects?: () => void;
  onOpenImport?: () => void;
  onOpenAutoTour?: () => void;
  onOpenAudience?: () => void;
  onOpenShare?: () => void;
  onOpenDslEditor?: () => void;
  onOpenSubscription?: () => void;
  showPlayerControls?: boolean;
  onTogglePlayerControls?: () => void;
  isSaved?: boolean;
  isDraft?: boolean;
}

function TopBarComponent({
  title,
  onTitleChange,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onSave,
  onExport,
  onOpenTemplates,
  onOpenProjects,
  onOpenImport,
  onOpenAutoTour,
  onOpenAudience,
  onOpenShare,
  onOpenDslEditor,
  onOpenSubscription: _onOpenSubscription,
  showPlayerControls = false,
  onTogglePlayerControls,
  isSaved = true,
  isDraft = false,
}: TopBarProps) {
  const { t } = useTranslation(['common', 'auth']);
  const { isAuthenticated, user } = useAuthStore();
  const modeB = isModeBEnabled();

  const defaultTitle = title || t('defaultProjectTitle');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [currentTitle, setCurrentTitle] = useState(defaultTitle);

  useEffect(() => {
    if (title) {
      setCurrentTitle(title);
    }
  }, [title]);

  const handleTitleSubmit = () => {
    setIsEditingTitle(false);
    if (currentTitle.trim() && onTitleChange) {
      onTitleChange(currentTitle.trim());
    }
  };

  const handleSignIn = () => {
    const currentPath = window.location.pathname + window.location.search;
    const redirect = `/login?redirect=${encodeURIComponent(currentPath)}`;
    window.history.pushState(null, '', redirect);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <header className="h-14 border-b border-border bg-panel/95 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between z-30 shrink-0 transition-colors duration-200">
      {/* 1. 左侧区域：Logo + 模式状态 + 项目标题编辑 */}
      <div className="flex items-center gap-2.5 min-w-0 max-w-[45%] shrink">
        <BrandLogo size="md" className="shrink-0" />

        <Badge variant={modeB ? 'cyan' : 'slate'} className="shrink-0 text-[10px] px-1.5 py-0.5">
          {modeB ? 'Cloud Ready' : t('modeOffline')}
        </Badge>

        <div className="h-4 w-px bg-border/40 mx-0.5 shrink-0" />

        {/* 项目标题内联编辑 */}
        {isEditingTitle ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              type="text"
              value={currentTitle}
              onChange={(e) => setCurrentTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={(e) => e.key === 'Enter' && handleTitleSubmit()}
              autoFocus
              className="bg-background border border-primary/50 rounded-lg px-2 py-0.5 text-xs font-medium text-foreground focus:outline-none w-32 sm:w-48"
            />
            <Button size="icon" variant="ghost" onClick={handleTitleSubmit} className="h-6 w-6 shrink-0">
              <Check className="w-3.5 h-3.5 text-primary" />
            </Button>
          </div>
        ) : (
          <div
            onClick={() => setIsEditingTitle(true)}
            data-testid="project-title-btn"
            className="group flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-muted/60 cursor-pointer transition min-w-0 max-w-[140px] sm:max-w-[200px] md:max-w-[280px]"
            title={t('editTitleTip')}
          >
            <span data-testid="project-title-text" className="text-xs font-medium text-foreground truncate">{currentTitle}</span>
            <Edit3 className="w-3 h-3 text-muted-foreground group-hover:text-primary transition shrink-0" />
          </div>
        )}

        {isDraft ? (
          <Badge
            variant="amber"
            className="shrink-0 text-[10px] border border-amber-500/30 px-1.5 py-0.5 font-medium"
            title={t('draftBadgeTip', '当前处于纯本地草稿态，尚未在云端创建工程实体')}
          >
            {t('draftBadge', '未保存草稿')}
          </Badge>
        ) : (
          <span className="text-[11px] text-muted-foreground font-mono shrink-0 hidden lg:inline">
            {isSaved ? `• ${t('saved')}` : `• ${t('dirty')}`}
          </span>
        )}
      </div>

      {/* 2. 中间区域：历史动作 (撤销/重做) */}
      <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg shrink-0">
        <Tooltip content={t('undo')} shortcut="⌘Z" position="bottom">
          <Button
            size="icon"
            variant="ghost"
            data-testid="undo-btn"
            disabled={!canUndo}
            onClick={onUndo}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </Button>
        </Tooltip>
        <Tooltip content={t('redo')} shortcut="⌘⇧Z" position="bottom">
          <Button
            size="icon"
            variant="ghost"
            data-testid="redo-btn"
            disabled={!canRedo}
            onClick={onRedo}
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </Button>
        </Tooltip>
      </div>

      {/* 3. 右侧精炼操作区 (Streamlined Right Controls: Strictly 4 actions per state) */}
      <div className="flex items-center gap-2 shrink-0">
        {/* 3.1 受众全屏演播 (Play) */}
        <Tooltip content={t('presentTip')} shortcut="F5" position="bottom" align="end">
          <Button
            size="sm"
            variant="outline"
            data-testid="audience-btn"
            onClick={onOpenAudience}
            className="gap-1.5 h-8 border-primary/30 text-primary hover:bg-primary/10 px-2.5 font-medium shadow-xs"
          >
            <Play className="w-3.5 h-3.5 text-primary fill-primary" />
            <span className="hidden sm:inline">{t('present')}</span>
          </Button>
        </Tooltip>

        {/* 3.2 保存草稿 / 物化上云 (Save / Save to Cloud) - 仅已登录态展示 */}
        {isAuthenticated && user && (
          <Tooltip
            content={isDraft ? t('saveToCloudTip', '保存工程至云端 (⌘S)') : t('saveDraftTip')}
            shortcut="⌘S"
            position="bottom"
            align="end"
          >
            <Button
              size="sm"
              variant={isDraft ? "primary" : "secondary"}
              onClick={onSave}
              data-testid="save-draft-btn"
              className={`gap-1.5 h-8 px-2.5 shadow-xs ${
                isDraft ? 'ff-btn-primary font-medium' : ''
              }`}
            >
              {isDraft ? (
                <UploadCloud className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5 text-muted-foreground" />
              )}
              <span className="hidden md:inline">
                {isDraft ? t('saveToCloud', '保存至云端') : t('saveDraft')}
              </span>
            </Button>
          </Tooltip>
        )}

        {/* 3.3 核心导出中心 (暖珊瑚橙 CTA) */}
        <Tooltip content={t('exportHtmlTip')} shortcut="⌘E" position="bottom" align="end">
          <Button 
            size="sm" 
            variant="cta" 
            data-testid="export-btn"
            onClick={onExport} 
            className="gap-1.5 h-8 px-3 font-semibold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('exportHtml')}</span>
          </Button>
        </Tooltip>

        {/* 3.4 双态收敛：已登录头像胶囊 vs. 访客偏好菜单与登录 */}
        {isAuthenticated && user ? (
          <UserAccountMenu
            onOpenProjects={onOpenProjects}
            onOpenTemplates={onOpenTemplates}
            onOpenImport={onOpenImport}
            onOpenAutoTour={onOpenAutoTour}
            onOpenShare={onOpenShare}
            onOpenDslEditor={onOpenDslEditor}
            showPlayerControls={showPlayerControls}
            onTogglePlayerControls={onTogglePlayerControls}
          />
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            {/* 访客登录入口 */}
            <Button
              size="sm"
              variant="outline"
              data-testid="topbar-signin-btn"
              onClick={handleSignIn}
              className="h-8 px-2.5 text-xs text-foreground hover:bg-muted/70 font-medium gap-1"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('auth:guestSignIn', '登录')}</span>
            </Button>

            {/* 访客偏好设置与工具胶囊 */}
            <GuestMenu
              onOpenProjects={onOpenProjects}
              onOpenTemplates={onOpenTemplates}
              onOpenImport={onOpenImport}
              onOpenAutoTour={onOpenAutoTour}
              onOpenDslEditor={onOpenDslEditor}
              showPlayerControls={showPlayerControls}
              onTogglePlayerControls={onTogglePlayerControls}
            />
          </div>
        )}
      </div>
    </header>
  );
}

export const TopBar = React.memo(TopBarComponent);
