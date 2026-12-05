import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { FocusFlowDSL, WatermarkMode, CustomBrandingBadge } from '@focusflow/dsl';
import { 
  FileCode2, 
  Archive, 
  Video, 
  Download, 
  Check, 
  Sparkles, 
  ShieldCheck, 
  Laptop,
  X,
  Volume2,
  VolumeX,
  Cloud,
  AlertTriangle,
  ArrowRight,
  Gauge,
  Crown,
  Zap,
  Play,
  Film,
  ExternalLink,
  Loader2,
  Lock,
  Upload,
  Trash2,
  Link2,
  Building2,
} from 'lucide-react';
import { Button, toast } from '@/components/ui';
import { AXIOS_INSTANCE } from '@/api/custom-instance';
import { InSituAddonPicker, SubscriptionModal } from '@/components/billing';
import { useAuthStore } from '@/stores/useAuthStore';
import { downloadStandaloneHtml } from '@/services/standalonePackager';
import { exportProjectZip } from '@/services/zipExporter';
import { getStoredTTSConfig } from '@/services/audio';
import { isNativeMp4Supported, resolveStandardVideoResolution } from '@/services/screenRecorder';
import { isUserAuthenticated } from '@/services/storage';
import { StorageAdapter } from '@/services/storage/storageAdapter';
import { validateLogoFile, sanitizeWebsiteUrl, sanitizeBrandName } from '@/utils/brandingSecurity';
import { platformEntitlementsControllerGetWorkspaceEntitlements0 } from '@/api/generated/platform-entitlements-double-entry-ledger/platform-entitlements-double-entry-ledger';
import {
  focusflowRendersControllerSubmitRenderJob,
  focusflowRendersControllerGetDownloadTicket,
  focusflowRendersControllerListProjectRenders,
  focusflowRendersControllerGetRenderJob,
  focusflowRendersControllerCancelRenderJob,
} from '@/api/generated/focusflow-renders/focusflow-renders';
import type { RenderJobResponseDto } from '@/api/model';
import { materializeDslBlobs } from '@/services/storage/cloud-sync';
import { CloudRestStorageAdapter } from '@/services/storage/cloud-rest-storage-adapter';
import { useProjectStore } from '@/stores/useProjectStore';

interface WatermarkModeSelectorProps {
  value: WatermarkMode;
  onChange: (mode: WatermarkMode) => void;
  canRemoveWatermark: boolean;
  onLockedClick: () => void;
  customBranding?: CustomBrandingBadge;
  onCustomBrandingChange?: (custom: CustomBrandingBadge) => void;
  workspaceId?: string;
  projectId?: string;
  t: (key: any, defaultValue?: any) => any;
}

function WatermarkModeSelector({
  value,
  onChange,
  canRemoveWatermark,
  onLockedClick,
  customBranding,
  onCustomBrandingChange,
  workspaceId,
  projectId,
  t,
}: WatermarkModeSelectorProps) {
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const handleLogoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateLogoFile(file);
    if (!validation.valid) {
      toast.error(validation.error || t('unsupportedImageFormat', '文件格式不支持'));
      e.target.value = '';
      return;
    }

    setIsUploadingLogo(true);
    try {
      const result = await StorageAdapter.uploadImage(file, {
        workspaceId,
        projectId,
      });
      onCustomBrandingChange?.({
        ...customBranding,
        logoUrl: result.url,
      });
      toast.success(t('logoUploadSuccess', '品牌 Logo 上传成功'));
    } catch (err) {
      console.error('Failed to upload custom branding logo:', err);
      toast.error(t('logoUploadFailed', '上传 Logo 失败，请检查网络后重试'));
    } finally {
      setIsUploadingLogo(false);
      e.target.value = '';
    }
  };

  return (
    <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3" data-testid="watermark-mode-card">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          <span className="text-xs font-semibold text-foreground">
            {t('watermarkCardTitle', '品牌角标与水印 (Branding Badge)')}
          </span>
        </div>
        {canRemoveWatermark ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <Check className="w-3 h-3" />
            {t('proWatermarkUnlocked', 'Pro 特权已解锁')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Lock className="w-3 h-3" />
            {t('freeWatermarkLocked', 'Free 社区版')}
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={t('watermarkCardTitle', '品牌角标与水印')}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
      >
        {/* 1. 纯净无水印 (None) */}
        <button
          type="button"
          role="radio"
          aria-checked={value === 'NONE'}
          aria-disabled={!canRemoveWatermark}
          data-testid="watermark-mode-none-option"
          onClick={() => {
            if (!canRemoveWatermark) {
              onLockedClick();
            } else {
              onChange('NONE');
            }
          }}
          className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            !canRemoveWatermark
              ? 'opacity-70 cursor-pointer border-border/60 bg-muted/20 hover:border-amber-500/40 hover:bg-muted/40'
              : value === 'NONE'
              ? 'border-primary bg-primary/10 shadow-xs'
              : 'border-border bg-card hover:border-border/80 hover:bg-muted/30 cursor-pointer'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5 mb-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-foreground">
                  {t('watermarkModeNone', '纯净无水印')}
                </span>
                {!canRemoveWatermark ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-0.5 shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Pro</span>
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                    {t('recommendedBadge', '首选')}
                  </span>
                )}
              </div>
            </div>
            <div
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                value === 'NONE' && canRemoveWatermark
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40'
              }`}
            >
              {value === 'NONE' && canRemoveWatermark && (
                <div className="w-1.5 h-1.5 rounded-full bg-background" />
              )}
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {t('watermarkModeNoneDesc', '0 像素无微标 DOM · B2B 商业演示纯净出片')}
          </p>
        </button>

        {/* 2. FocusFlow 官方微标 (Official) */}
        <button
          type="button"
          role="radio"
          aria-checked={value === 'OFFICIAL'}
          data-testid="watermark-mode-official-option"
          onClick={() => onChange('OFFICIAL')}
          className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer ${
            value === 'OFFICIAL'
              ? 'border-primary bg-primary/10 shadow-xs'
              : 'border-border bg-card hover:border-border/80 hover:bg-muted/30'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5 mb-2">
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-foreground">
                {t('watermarkModeOfficial', 'FocusFlow 官方微标')}
              </span>
            </div>
            <div
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                value === 'OFFICIAL'
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40'
              }`}
            >
              {value === 'OFFICIAL' && (
                <div className="w-1.5 h-1.5 rounded-full bg-background" />
              )}
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {t('watermarkModeOfficialDesc', '挂载玻璃拟态霓虹角标 · 官方物料/开源社区布道')}
          </p>
        </button>

        {/* 3. 团队专属微标 (Custom Team Logo) - Spec 73 §6.1 */}
        <button
          type="button"
          role="radio"
          aria-checked={value === 'CUSTOM'}
          aria-disabled={!canRemoveWatermark}
          data-testid="watermark-mode-custom-option"
          onClick={() => {
            if (!canRemoveWatermark) {
              onLockedClick();
            } else {
              onChange('CUSTOM');
            }
          }}
          className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            !canRemoveWatermark
              ? 'opacity-70 cursor-pointer border-border/60 bg-muted/20 hover:border-amber-500/40 hover:bg-muted/40'
              : value === 'CUSTOM'
              ? 'border-primary bg-primary/10 shadow-xs'
              : 'border-border bg-card hover:border-border/80 hover:bg-muted/30 cursor-pointer'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5 mb-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-foreground">
                  {t('watermarkModeCustom', '团队专属微标')}
                </span>
                {!canRemoveWatermark ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-0.5 shrink-0">
                    <Lock className="w-2.5 h-2.5" />
                    <span>Pro</span>
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 shrink-0">
                    {t('customBrandingBadgeTag', '定制')}
                  </span>
                )}
              </div>
            </div>
            <div
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                value === 'CUSTOM' && canRemoveWatermark
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/40'
              }`}
            >
              {value === 'CUSTOM' && canRemoveWatermark && (
                <div className="w-1.5 h-1.5 rounded-full bg-background" />
              )}
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            {t('watermarkModeCustomDesc', '展示企业 Logo、全称与官网 · 尊享品牌专属定制')}
          </p>
        </button>
      </div>

      {/* 团队专属微标配置抽屉 (Spec 73 §6.1 Phase 3) */}
      {value === 'CUSTOM' && canRemoveWatermark && (
        <div
          data-testid="custom-branding-config-panel"
          className="p-3.5 bg-card/90 border border-primary/25 rounded-xl space-y-3.5 mt-2 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between border-b border-border/50 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Building2 className="w-3.5 h-3.5 text-primary" />
              <span>{t('customBrandingTitle', '团队品牌微标配置 (Brand Identity)')}</span>
            </div>
            <span className="text-[10px] text-muted-foreground">
              {t('customBrandingHint', '角标将优雅挂载于演播与导出成品右下角')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* 1. 品牌 Logo 图片上传 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <label htmlFor="custom-branding-logo-file" className="cursor-pointer">
                  {t('brandLogoLabel', '团队 Logo 图片')}
                </label>
                <span className="text-[10px] text-muted-foreground">PNG/JPG/WebP/SVG ≤2MB</span>
              </div>

              {customBranding?.logoUrl ? (
                <div className="flex items-center gap-2 p-2 rounded-lg border border-border bg-muted/20">
                  <div className="w-10 h-8 rounded bg-slate-900 border border-slate-700/60 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                    <img
                      src={customBranding.logoUrl}
                      alt="Brand Logo"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-medium text-foreground truncate">
                      {t('logoUploaded', 'Logo 已成功加载')}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {customBranding.logoUrl.startsWith('data:')
                        ? t('cachedLocally', '已内联本地缓存')
                        : t('syncedToCloud', '云端存储已同步')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <label
                      htmlFor="custom-branding-logo-file"
                      className="cursor-pointer px-2 py-1 text-[10px] font-medium rounded bg-secondary hover:bg-secondary/80 text-secondary-foreground transition"
                    >
                      {t('replace', '替换')}
                    </label>
                    <button
                      type="button"
                      aria-label={t('removeLogo', '移除 Logo')}
                      onClick={() => onCustomBrandingChange?.({ ...customBranding, logoUrl: undefined })}
                      className="p-1 text-muted-foreground hover:text-destructive rounded transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="custom-branding-logo-file"
                    className={`flex flex-col items-center justify-center p-3 rounded-lg border border-dashed border-border/80 hover:border-primary/50 bg-muted/10 hover:bg-muted/30 cursor-pointer transition text-center ${
                      isUploadingLogo ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    {isUploadingLogo ? (
                      <div className="flex items-center gap-2 text-xs text-primary py-1">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{t('uploadingLogo', '正在上传并生成公网凭证...')}</span>
                      </div>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-muted-foreground mb-1" />
                        <span className="text-xs font-medium text-foreground">
                          {t('uploadLogoBtn', '点击或拖拽上传团队 Logo')}
                        </span>
                      </>
                    )}
                  </label>
                </div>
              )}

              <input
                type="file"
                id="custom-branding-logo-file"
                name="customBrandingLogoFile"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                disabled={isUploadingLogo}
                onChange={handleLogoFileSelect}
              />
            </div>

            {/* 2. 团队名称与官网跳转链接 */}
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="custom-brand-name-input"
                  className="text-xs font-medium text-foreground block"
                >
                  {t('brandNameLabel', '团队/品牌显示名称')}
                </label>
                <input
                  type="text"
                  id="custom-brand-name-input"
                  name="customBrandName"
                  maxLength={40}
                  placeholder={t('brandNamePlaceholder', '例如: Acme Cloud')}
                  value={customBranding?.brandName || ''}
                  onChange={(e) =>
                    onCustomBrandingChange?.({
                      ...customBranding,
                      brandName: sanitizeBrandName(e.target.value),
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground focus-visible:outline-2 focus-visible:outline-primary placeholder:text-muted-foreground"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-medium text-foreground">
                  <label htmlFor="custom-website-url-input">
                    {t('websiteUrlLabel', '官网跳转外链 (可选)')}
                  </label>
                  {customBranding?.websiteUrl && !sanitizeWebsiteUrl(customBranding.websiteUrl) && (
                    <span className="text-[10px] text-amber-500 font-normal">
                      {t('websiteUrlFormatHint', '需包含 http(s)://')}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    id="custom-website-url-input"
                    name="customWebsiteUrl"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    placeholder="https://acme.org"
                    value={customBranding?.websiteUrl || ''}
                    onChange={(e) =>
                      onCustomBrandingChange?.({
                        ...customBranding,
                        websiteUrl: e.target.value,
                      })
                    }
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-border bg-background text-foreground focus-visible:outline-2 focus-visible:outline-primary placeholder:text-muted-foreground"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 3. 微标即时拟真预览 (Live Capsule Preview) */}
          <div className="pt-2 border-t border-border/50 flex items-center justify-between flex-wrap gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">
              {t('badgeLivePreview', '微标即时效果预览:')}
            </span>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/85 border border-slate-700/60 shadow-md backdrop-blur-md">
              {customBranding?.logoUrl ? (
                <img
                  src={customBranding.logoUrl}
                  alt={customBranding?.brandName || 'Brand'}
                  className="max-h-4 max-w-[64px] object-contain rounded"
                />
              ) : (
                <div className="w-3.5 h-3.5 rounded bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-[9px] text-sky-400 font-bold">
                  ★
                </div>
              )}
              <span className="text-[11px] font-semibold text-slate-200">
                {customBranding?.brandName?.trim() || t('brandNameDefault', 'Acme Cloud')}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  dsl: FocusFlowDSL;
  projectId?: string;
  workspaceId?: string;
  onStartRecording?: (format: 'mp4' | 'webm') => void;
  onEnsureCloudProject?: () => Promise<string>;
}

export function ExportModal({
  isOpen,
  onClose,
  dsl,
  projectId,
  workspaceId,
  onStartRecording,
  onEnsureCloudProject,
}: ExportModalProps) {
  const { t, i18n } = useTranslation('export');
  const isZh = (i18n.language || 'zh').startsWith('zh');
  const [activeTab, setActiveTab] = useState<'html' | 'zip' | 'video' | 'cloud'>('html');
  const [isExporting, setIsExporting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Cloud 4K Render states (Task 5.5)
  const [cloudResolution, setCloudResolution] = useState<'4K' | '2K' | '1080P'>('4K');
  const [cloudFps, setCloudFps] = useState<60 | 30>(60);
  const [cloudFormat, setCloudFormat] = useState<'mp4' | 'gif'>('mp4');
  const [isSubmittingCloud, setIsSubmittingCloud] = useState(false);
  const [_cloudSuccessJobId, setCloudSuccessJobId] = useState<string | null>(null);
  const [activeRenderJob, setActiveRenderJob] = useState<RenderJobResponseDto | null>(null);
  const [isDownloadingTicket, setIsDownloadingTicket] = useState(false);
  const [cloudQuota, setCloudQuota] = useState<{ availableMinutes: number; totalGranted: number } | null>(null);
  const [isLoadingQuota, setIsLoadingQuota] = useState(false);
  const [showInSituTopup, setShowInSituTopup] = useState(false);
  const [renderHistory, setRenderHistory] = useState<RenderJobResponseDto[]>([]);
  const [_isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [previewJobId, setPreviewJobId] = useState<string | null>(null);
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  // 商业会员与去水印特权仲裁 (Spec 73 & Spec 77)
  const { user, getActiveWorkspace } = useAuthStore();
  const activeWorkspace = getActiveWorkspace();
  const userTier = (user?.tier || activeWorkspace?.role || 'FREE').toUpperCase();
  const isProOrEnterprise = userTier === 'PRO' || userTier === 'ENTERPRISE';

  const [activeProjectPass, setActiveProjectPass] = useState<any>(null);
  const [unboundVoucherCount, setUnboundVoucherCount] = useState<number>(0);
  const [isActivatingPass, setIsActivatingPass] = useState<boolean>(false);

  const hasSprintPass = Boolean((dsl as any)?.hasSprintPass || activeProjectPass);
  const canRemoveWatermark = isProOrEnterprise || hasSprintPass;

  const refreshProjectPassAndVouchers = useCallback(async () => {
    if (!isOpen) return;
    const wsId = activeWorkspace?.id || workspaceId;
    if (projectId && !projectId.startsWith('proj_') && projectId !== 'local') {
      try {
        const res = await AXIOS_INSTANCE.get('/api/platform/project-passes/status', {
          params: { projectId },
        });
        if (res.data?.hasActivePass) {
          setActiveProjectPass(res.data.pass);
        } else {
          setActiveProjectPass(null);
        }
      } catch (err) {
        console.warn('Failed to query project pass status:', err);
      }
    }
    if (wsId) {
      try {
        const res = await AXIOS_INSTANCE.get('/api/platform/project-passes/vouchers', {
          params: { workspaceId: wsId },
        });
        setUnboundVoucherCount(res.data?.unboundCount || 0);
      } catch (err) {
        console.warn('Failed to query pass vouchers:', err);
      }
    }
  }, [isOpen, projectId, activeWorkspace?.id, workspaceId]);

  useEffect(() => {
    refreshProjectPassAndVouchers();
  }, [refreshProjectPassAndVouchers]);

  const handleActivateVoucher = async () => {
    if (!projectId) return;
    setIsActivatingPass(true);
    try {
      const wsId = activeWorkspace?.id || workspaceId;
      const res = await AXIOS_INSTANCE.post(
        '/api/platform/project-passes/activate',
        { projectId },
        { params: { workspaceId: wsId } },
      );
      if (res.data?.success) {
        setActiveProjectPass(res.data.pass);
        setUnboundVoucherCount((prev) => Math.max(0, prev - 1));
        setSelectedWatermarkMode('NONE');
        useProjectStore.getState().setWatermarkMode('NONE', customBranding);
        toast.success(
          isZh
            ? 'Sprint Pass 激活成功！已为当前工程开启 7 天 4K 60FPS 极速压制与无水印纯净导出特权！'
            : 'Sprint Pass successfully activated! 7-day 4K rendering & watermark removal unlocked!',
        );
      }
    } catch (err: any) {
      console.error('Failed to activate pass voucher:', err);
      toast.error(
        err.response?.data?.message ||
          (isZh ? '激活通行证失败，请稍后重试' : 'Failed to activate pass'),
      );
    } finally {
      setIsActivatingPass(false);
    }
  };

  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [selectedWatermarkMode, setSelectedWatermarkMode] = useState<WatermarkMode>(() => {
    if (!canRemoveWatermark) return 'OFFICIAL';
    return dsl.meta?.branding?.mode || 'NONE';
  });

  const [customBranding, setCustomBranding] = useState<CustomBrandingBadge>(() => {
    return dsl.meta?.branding?.custom || {};
  });

  useEffect(() => {
    if (dsl.meta?.branding?.custom) {
      setCustomBranding(dsl.meta.branding.custom);
    }
  }, [dsl.meta?.branding?.custom]);

  useEffect(() => {
    if (!canRemoveWatermark) {
      setSelectedWatermarkMode('OFFICIAL');
    } else {
      setSelectedWatermarkMode(dsl.meta?.branding?.mode || 'NONE');
    }
  }, [canRemoveWatermark, dsl.meta?.branding?.mode]);

  const handleCustomBrandingChange = (newCustom: CustomBrandingBadge) => {
    setCustomBranding(newCustom);
    useProjectStore.getState().setWatermarkMode(selectedWatermarkMode, newCustom);
  };

  const handleWatermarkModeChange = (mode: WatermarkMode) => {
    if (!canRemoveWatermark && mode !== 'OFFICIAL') {
      setShowSubscriptionModal(true);
      return;
    }
    setSelectedWatermarkMode(mode);
    useProjectStore.getState().setWatermarkMode(mode, customBranding);
  };

  // 当切换项目或关闭弹窗时，严格清理在线播放态，防止跨工程残留 (Task GOLIVE-18)
  useEffect(() => {
    setPreviewVideoUrl(null);
    setPreviewJobId(null);
    setPreviewPlayingId(null);
  }, [projectId, isOpen]);

  const effectiveWorkspaceId = workspaceId || 'tumio-dev';

  const loadRenderHistory = useCallback(async () => {
    const isUnmaterialized = !projectId || projectId.startsWith('proj_') || projectId === 'local';
    if (isUnmaterialized) {
      setRenderHistory([]);
      return;
    }
    const targetId = projectId;
    setIsLoadingHistory(true);
    try {
      const res = await focusflowRendersControllerListProjectRenders(targetId);
      if (res?.items) {
        setRenderHistory(res.items);
      }
    } catch (err) {
      console.warn('Failed to load project render history:', err);
    } finally {
      setIsLoadingHistory(false);
    }
  }, [projectId]);

  const handlePlayPreview = async (jobId: string) => {
    setPreviewPlayingId(jobId);
    try {
      const ticket = await focusflowRendersControllerGetDownloadTicket(jobId, {
        inline: 'true',
      });
      if (ticket?.downloadUrl) {
        setPreviewVideoUrl(ticket.downloadUrl);
        setPreviewJobId(jobId);
      }
    } catch {
      toast.error(t('fetchTicketFail', '获取 4K 成片在线播放凭证失败'));
    } finally {
      setPreviewPlayingId(null);
    }
  };

  const handleDownloadJob = async (jobId: string, customFileName?: string) => {
    setIsDownloadingTicket(true);
    try {
      const ticket = await focusflowRendersControllerGetDownloadTicket(jobId);
      if (ticket?.downloadUrl) {
        const a = document.createElement('a');
        a.href = ticket.downloadUrl;
        a.download = ticket.fileName || customFileName || `render_${jobId}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success(t('downloadTicketSuccess', '已获取高防临时下载凭证，开始高速下载 4K 成片'));
      }
    } catch {
      toast.error(t('downloadTicketFail', '获取成片下载凭证失败'));
    } finally {
      setIsDownloadingTicket(false);
    }
  };

  const handleCancelRender = async () => {
    if (!activeRenderJob?.id || isCancelling) return;
    setIsCancelling(true);
    try {
      const res = await focusflowRendersControllerCancelRenderJob(activeRenderJob.id);
      if (res?.quotaRefunded && res.refundTier === 'FULL_REFUND') {
        toast.success(t('cloudRefundFullToast', '任务已取消，算力配额已全额退还。'));
      } else {
        toast.info(t('cloudRefundPartialToast', '任务已取消，已按规则核销实际消耗的算力分钟数。'));
      }
      setActiveRenderJob((prev) => (prev ? { ...prev, status: 'CANCELED' } : null));
      await fetchQuota();
      await loadRenderHistory();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t('cancelTaskFail', '取消任务失败'));
    } finally {
      setIsCancelling(false);
      setShowCancelConfirm(false);
    }
  };

  const fetchQuota = useCallback(async () => {
    setIsLoadingQuota(true);
    try {
      const records = await platformEntitlementsControllerGetWorkspaceEntitlements0({
        workspaceId: effectiveWorkspaceId,
      });
      if (Array.isArray(records)) {
        const renderEnt = records.find((r) => r.quotaType === 'RENDER_4K_MINUTES');
        if (renderEnt) {
          setCloudQuota({
            availableMinutes: Number(renderEnt.balance),
            totalGranted: Number(renderEnt.totalGranted),
          });
          return;
        }
      }
      setCloudQuota({ availableMinutes: 60, totalGranted: 120 });
    } catch {
      setCloudQuota({ availableMinutes: 60, totalGranted: 120 });
    } finally {
      setIsLoadingQuota(false);
    }
  }, [effectiveWorkspaceId]);

  // 计算压制 ETA 预估剩余时长
  const calculateEtaText = useCallback((job: RenderJobResponseDto | null) => {
    if (!job || job.status !== 'RUNNING') return null;
    const percent = job.progressPercent || 0;
    if (percent <= 2) return null;
    const elapsedSec = (Date.now() - new Date(job.createdAt).getTime()) / 1000;
    if (elapsedSec <= 2) return null;
    const estimatedTotal = elapsedSec / (percent / 100);
    const remainingSec = Math.max(0, Math.round(estimatedTotal - elapsedSec));
    if (remainingSec <= 0) return null;
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  }, []);

  // 轮询活跃压制任务状态及实时进度 (Task GOLIVE-14 & GOLIVE-19)
  useEffect(() => {
    if (!activeRenderJob?.id) return;
    const status = activeRenderJob.status;
    if (status === 'COMPLETED' || status === 'FAILED' || status === 'CANCELED') return;

    const interval = setInterval(async () => {
      try {
        const updated = await focusflowRendersControllerGetRenderJob(activeRenderJob.id);
        if (updated) {
          setActiveRenderJob(updated);
          if (updated.status === 'COMPLETED') {
            toast.success(t('cloudRenderDoneToast', '🎉 4K 渲染完成！成片已就绪'));
            loadRenderHistory();
            fetchQuota();
          } else if (updated.status === 'FAILED') {
            toast.error(updated.errorMessage || t('cloudRenderFail', '4K 渲染任务中断'));
            loadRenderHistory();
          } else if (updated.status === 'CANCELED') {
            loadRenderHistory();
            fetchQuota();
          }
        }
      } catch (err) {
        console.warn('Failed to poll render job status:', err);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [activeRenderJob?.id, activeRenderJob?.status, loadRenderHistory, fetchQuota, t]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'cloud') return;
    fetchQuota();
    loadRenderHistory();
  }, [isOpen, activeTab, fetchQuota, loadRenderHistory]);

  const handleInSituPaymentSuccess = useCallback(
    async (_grantedMinutes?: number) => {
      await fetchQuota();
      setShowInSituTopup(false);
    },
    [fetchQuota],
  );

  const mp4Supported = typeof window !== 'undefined' && isNativeMp4Supported();
  const [videoFormat, setVideoFormat] = useState<'mp4' | 'webm'>(() => {
    try {
      const saved = localStorage.getItem('focusflow_video_format');
      if (saved === 'mp4' || saved === 'webm') {
        return saved;
      }
    } catch {}
    return isNativeMp4Supported() ? 'mp4' : 'webm';
  });

  if (!isOpen) return null;

  const navigateTo = (path: string) => {
    onClose();
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleExportHtml = async () => {
    setIsExporting(true);
    try {
      const effectiveDsl: FocusFlowDSL = {
        ...dsl,
        meta: {
          ...dsl.meta,
          branding: {
            mode: selectedWatermarkMode,
            custom: customBranding,
          },
        },
      };
      await downloadStandaloneHtml(effectiveDsl);
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        onClose();
      }, 1200);
    } catch (err) {
      console.error('HTML Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportZip = async () => {
    setIsExporting(true);
    try {
      const effectiveDsl: FocusFlowDSL = {
        ...dsl,
        meta: {
          ...dsl.meta,
          branding: {
            mode: selectedWatermarkMode,
            custom: customBranding,
          },
        },
      };
      await exportProjectZip(effectiveDsl);
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        onClose();
      }, 1200);
    } catch (err) {
      console.error('ZIP Export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSubmitCloudRender = async () => {
    if (!isUserAuthenticated()) {
      toast.info(t('loginRequiredForRender', '发起云端 4K 压制前请先登录您的账号'));
      const redirect = encodeURIComponent(window.location.pathname + window.location.search);
      window.history.pushState(null, '', `/login?redirect=${redirect}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }

    let targetProjectId = projectId;
    const isUnmaterialized = !targetProjectId || targetProjectId.startsWith('proj_') || targetProjectId === 'local';
    if (isUnmaterialized) {
      if (onEnsureCloudProject) {
        try {
          toast(t('persistingBeforeRender', '正在将工程保存至云端以发起 4K 压制...'));
          targetProjectId = await onEnsureCloudProject();
        } catch (promoteErr) {
          console.error('Failed to promote draft before cloud render:', promoteErr);
          toast(t('persistFailed', '保存工程至云端失败，无法发起云端渲染'));
          return;
        }
      } else {
        targetProjectId = 'prj_ecommerce_microservices';
      }
    }
    setIsSubmittingCloud(true);
    try {
      const targetDsl: FocusFlowDSL = {
        ...dsl,
        meta: {
          ...dsl.meta,
          branding: {
            mode: selectedWatermarkMode,
            custom: customBranding,
          },
        },
      };

      // 🌟 Preflight Gate: Ensure all in-memory blob: URLs (audio tracks, scene voiceovers, background image)
      // are 100% materialized and uploaded to S3/R2 before queuing render job on remote worker
      if (effectiveWorkspaceId && targetProjectId) {
        try {
          const { dsl: materializedDsl, hasMaterialized } = await materializeDslBlobs(
            targetDsl,
            effectiveWorkspaceId,
            targetProjectId,
          );
          if (hasMaterialized) {
            toast(t('persistingAudioToCloud', '正在将母带音频持久化至云端存储...'));
            // 1. Update remote cloud DB with permanent URLs
            const cloudAdapter = new CloudRestStorageAdapter();
            await cloudAdapter.saveProject({
              id: targetProjectId,
              title: materializedDsl.meta?.title || 'Untitled Project',
              dsl: materializedDsl,
              workspaceId: effectiveWorkspaceId,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              sceneCount: materializedDsl.scenes?.length || 0,
            });
            // 2. Update local Zustand state so Studio UI reflects permanent URLs
            useProjectStore.getState().setDSL(materializedDsl);
          }
        } catch (materializeErr) {
          console.error('[ExportModal] Failed to materialize audio blobs before render:', materializeErr);
        }
      }

      const res = await focusflowRendersControllerSubmitRenderJob(
        targetProjectId!,
        {
          resolution: cloudResolution,
          fps: cloudFps,
          outputFormat: cloudFormat,
          workspaceId: effectiveWorkspaceId,
        },
      );
      setActiveRenderJob(res);
      setCloudSuccessJobId(res.id);
      setIsSuccess(true);
      if (cloudQuota) {
        setCloudQuota({
          ...cloudQuota,
          availableMinutes: Math.max(0, cloudQuota.availableMinutes - 1),
        });
      }
      try {
        const hist = await focusflowRendersControllerListProjectRenders(targetProjectId!);
        if (hist?.items) {
          setRenderHistory(hist.items);
        }
      } catch {}
    } catch (err: any) {
      console.error('Cloud 4K render failed:', err);
      // If 402 QUOTA_EXHAUSTED returned, dynamically zero out quota to trigger guard
      if (err?.status === 402 || err?.response?.status === 402) {
        setCloudQuota({
          availableMinutes: 0,
          totalGranted: cloudQuota?.totalGranted || 0,
        });
      }
      toast(t('cloudRenderFail', '提交云端 4K 压制任务失败，请检查算力余额'));
    } finally {
      setIsSubmittingCloud(false);
    }
  };

  return (
    <div
      data-testid="export-modal"
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div className="bg-card border border-border/40 rounded-2xl w-full max-w-2xl max-h-[90vh] shadow-elevation-modal overflow-hidden flex flex-col text-card-foreground transition-colors duration-200">
        {/* 顶部标题栏 */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">{t('exportCenter')}</h2>
              <p className="text-xs text-muted-foreground">{t('exportSubtitle')}</p>
            </div>
          </div>

          <Button
            size="icon"
            variant="ghost"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* 选项卡导航 */}
        <div className="px-6 pt-4 flex gap-2 border-b border-border bg-muted/40 shrink-0">
          <button
            onClick={() => setActiveTab('html')}
            data-testid="tab-html"
            className={`flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition -mb-px ${
              activeTab === 'html'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileCode2 className="w-4 h-4" />
            <span>{t('tabHtml')}</span>
          </button>

          <button
            onClick={() => setActiveTab('zip')}
            data-testid="tab-zip"
            className={`flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition -mb-px ${
              activeTab === 'zip'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>{t('tabZip')}</span>
          </button>

          <button
            onClick={() => setActiveTab('video')}
            data-testid="tab-video"
            className={`flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition -mb-px ${
              activeTab === 'video'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>{t('tabVideo')}</span>
          </button>

          <button
            onClick={() => setActiveTab('cloud')}
            data-testid="tab-cloud"
            className={`flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium border-b-2 transition -mb-px ${
              activeTab === 'cloud'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Cloud className="w-4 h-4 text-cyan-500" />
            <span>{t('tabCloudRender', '云端 4K 压制')}</span>
          </button>
        </div>

        {/* 选项卡内容 */}
        <div className="p-6 space-y-4 overflow-y-auto min-h-0 flex-1 scrollbar-thin">
          {/* Unbound Sprint Pass Voucher Alert Banner */}
          {!isProOrEnterprise && !activeProjectPass && unboundVoucherCount > 0 && (
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-500/15 via-primary/10 to-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3 shadow-xs shrink-0">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-amber-500 shrink-0 animate-pulse" />
                <div>
                  <div className="text-xs font-bold text-foreground flex items-center gap-2">
                    <span>
                      {isZh
                        ? `检测到当前工作区有 ${unboundVoucherCount} 张待激活的 7 天项目通行证`
                        : `${unboundVoucherCount} Unbound Sprint Pass Voucher(s) Available`}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 font-semibold">
                      {isZh ? '免额外付费' : 'Included'}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {isZh
                      ? '立即绑定到当前工程，即刻开通 7 天无水印 4K 60FPS 极速压制特权（7天有效期自激活时起算）'
                      : 'Bind to this project to unlock 7-day 4K 60FPS rendering and watermark removal'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isActivatingPass}
                onClick={handleActivateVoucher}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs shrink-0 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isActivatingPass && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isZh ? '立即绑定并激活' : 'Activate & Unlock'}</span>
              </button>
            </div>
          )}

          {/* Active Sprint Pass Status Indicator */}
          {activeProjectPass && !isProOrEnterprise && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {isZh
                    ? `当前工程已激活 Sprint Pass 7 天通行证（有效期至 ${new Date(activeProjectPass.expiresAt).toLocaleDateString()}），4K 极速压制与无水印特权生效中`
                    : `Active Sprint Pass on this project valid until ${new Date(activeProjectPass.expiresAt).toLocaleDateString()}`}
                </span>
              </div>
            </div>
          )}
          {activeTab === 'html' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">{t('htmlDescTitle')}</h3>
                    <p className="text-muted-foreground text-xs leading-relaxed mt-1.5">
                      {t('htmlDescText')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-border text-xs text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5 text-primary" />
                    <span>{t('crossPlatform')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>{t('fps60')}</span>
                  </div>
                </div>
              </div>

              {/* 品牌角标与水印配置 */}
              <WatermarkModeSelector
                value={selectedWatermarkMode}
                onChange={handleWatermarkModeChange}
                canRemoveWatermark={canRemoveWatermark}
                onLockedClick={() => setShowSubscriptionModal(true)}
                customBranding={customBranding}
                onCustomBrandingChange={handleCustomBrandingChange}
                workspaceId={effectiveWorkspaceId}
                projectId={projectId}
                t={t}
              />

              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={onClose}>
                  {t('cancel')}
                </Button>
                <Button
                  variant="cyan"
                  data-testid="export-html-btn"
                  onClick={handleExportHtml}
                  disabled={isExporting}
                  className="gap-2"
                >
                  {isSuccess ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  <span>{isSuccess ? t('successExport') : isExporting ? t('packaging') : t('downloadHtml')}</span>
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'zip' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <Archive className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">{t('zipDescTitle')}</h3>
                    <p className="text-muted-foreground text-xs leading-relaxed mt-1.5">
                      {t('zipDescText')}
                    </p>
                  </div>
                </div>
              </div>

              {/* 品牌角标与水印配置 */}
              <WatermarkModeSelector
                value={selectedWatermarkMode}
                onChange={handleWatermarkModeChange}
                canRemoveWatermark={canRemoveWatermark}
                onLockedClick={() => setShowSubscriptionModal(true)}
                customBranding={customBranding}
                onCustomBrandingChange={handleCustomBrandingChange}
                workspaceId={effectiveWorkspaceId}
                projectId={projectId}
                t={t}
              />

              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={onClose}>
                  {t('cancel')}
                </Button>
                <Button
                  variant="cyan"
                  data-testid="export-zip-btn"
                  onClick={handleExportZip}
                  disabled={isExporting}
                  className="gap-2"
                >
                  {isSuccess ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  <span>{isSuccess ? t('successArchive') : isExporting ? t('compressing') : t('downloadZip')}</span>
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'video' && (
            <div className="space-y-4 animate-in fade-in duration-100">
              <div className="bg-muted/30 border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <Video className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-foreground text-sm">{t('videoDescTitle', '本地 60FPS 高清视频录制')}</h3>
                    <p className="text-muted-foreground text-xs leading-relaxed mt-1.5">
                      {t('videoDescText', '直接通过浏览器端 MediaRecorder API 将画布连贯运镜与流光动效录制为高清视频（支持 MP4/WebM），带官方微型品牌角标，无需任何服务端。')}
                    </p>
                    <div className="mt-2.5 p-2.5 bg-primary/10 border border-primary/20 rounded-lg text-xs text-primary leading-relaxed">
                      {t('videoTip', '💡 提示：点击后请在浏览器分享弹窗中选择【Chrome 标签页】->【当前 FocusFlow 标签页】进行录制。录制过程中鼠标静止 3 秒自动隐藏控制浮岛，右下角优雅展现官方微型角标！')}
                    </div>

                    {/* 视频格式切换选择 */}
                    <div className="mt-3 pt-3 border-t border-border space-y-2">
                      <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                        <span>{t('formatSelectorTitle', '视频导出格式')}</span>
                        {(() => {
                          const projectAspectRatio = dsl.meta?.viewport?.aspectRatio || '16:9';
                          const targetRes = resolveStandardVideoResolution(projectAspectRatio);
                          return (
                            <span className="text-[11px] font-normal text-muted-foreground flex items-center gap-1">
                              <span>{t('targetResolutionHint', '取景框比例')}:</span>
                              <span className="font-semibold text-primary">{projectAspectRatio}</span>
                              <span className="text-muted-foreground/80">({targetRes.width}×{targetRes.height})</span>
                            </span>
                          );
                        })()}
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {/* MP4 Card */}
                        <button
                          type="button"
                          data-testid="format-mp4-option"
                          disabled={!mp4Supported}
                          onClick={() => {
                            setVideoFormat('mp4');
                            try { localStorage.setItem('focusflow_video_format', 'mp4'); } catch {}
                          }}
                          className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                            !mp4Supported
                              ? 'opacity-50 cursor-not-allowed border-border/50 bg-muted/20'
                              : videoFormat === 'mp4'
                              ? 'border-primary bg-primary/10 shadow-sm'
                              : 'border-border bg-card hover:border-border/80 hover:bg-muted/30'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-foreground">
                                {t('formatMp4Title', 'MP4 (H.264)')}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                {t('recommendedBadge', '推荐')}
                              </span>
                            </div>
                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              videoFormat === 'mp4' ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40'
                            }`}>
                              {videoFormat === 'mp4' && <div className="w-1.5 h-1.5 rounded-full bg-background" />}
                            </div>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {t('formatMp4Desc', '强烈推荐 · 微信/iOS/Android 手机无障碍秒开播放')}
                          </p>
                        </button>

                        {/* WebM Card */}
                        <button
                          type="button"
                          data-testid="format-webm-option"
                          onClick={() => {
                            setVideoFormat('webm');
                            try { localStorage.setItem('focusflow_video_format', 'webm'); } catch {}
                          }}
                          className={`relative p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                            videoFormat === 'webm'
                              ? 'border-primary bg-primary/10 shadow-sm'
                              : 'border-border bg-card hover:border-border/80 hover:bg-muted/30'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-bold text-foreground">
                              {t('formatWebmTitle', 'WebM (VP9)')}
                            </span>
                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              videoFormat === 'webm' ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40'
                            }`}>
                              {videoFormat === 'webm' && <div className="w-1.5 h-1.5 rounded-full bg-background" />}
                            </div>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {t('formatWebmDesc', '高画质压缩比 · 适合专业视频剪辑与网页内嵌')}
                          </p>
                        </button>
                      </div>
                      {!mp4Supported && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                          {t('browserNotSupportMp4', '当前浏览器不支持原生 MP4 编码，已自动回退至 WebM')}
                        </p>
                      )}
                    </div>

                    {/* 音频合流状态与提示卡片 */}
                    {(() => {
                      const mainTrack = dsl.audio?.tracks?.[0];
                      const ttsConfig = getStoredTTSConfig();
                      const hasRealMasterAudio = Boolean(
                        mainTrack?.url &&
                        !mainTrack.isOfflineTTS &&
                        mainTrack.type !== 'offline-tts' &&
                        (!mainTrack.id?.startsWith('track-ai-') || ttsConfig.mode === 'cloud')
                      );

                      if (hasRealMasterAudio) {
                        return (
                          <div className="mt-2.5 p-2.5 bg-emerald-500/10 border border-emerald-500/25 rounded-lg text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                            <Volume2 className="w-4 h-4 text-emerald-500 shrink-0" />
                            <span>{t('audioTrackDetected', '🎵 已检测到实体母带音轨，录制时将自动为您音画同步合流导出！')}</span>
                          </div>
                        );
                      }

                      return (
                        <div className="mt-2.5 p-2.5 bg-amber-500/10 border border-amber-500/25 rounded-lg text-xs text-amber-700 dark:text-amber-400 flex items-start gap-2.5 leading-relaxed">
                          <VolumeX className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold text-amber-800 dark:text-amber-300 text-xs">{t('offlineTtsNoticeTitle', '⚠️ 音频录制与内录提示')}</div>
                            <div className="text-amber-700/90 dark:text-amber-400/90 text-xs mt-1 leading-relaxed">
                              {t('offlineTtsNoticeDesc')}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* 品牌角标与水印配置 */}
              <WatermarkModeSelector
                value={selectedWatermarkMode}
                onChange={handleWatermarkModeChange}
                canRemoveWatermark={canRemoveWatermark}
                onLockedClick={() => setShowSubscriptionModal(true)}
                customBranding={customBranding}
                onCustomBrandingChange={handleCustomBrandingChange}
                workspaceId={effectiveWorkspaceId}
                projectId={projectId}
                t={t}
              />

              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={onClose}>
                  {t('cancel')}
                </Button>
                <Button
                  variant="cyan"
                  data-testid="start-video-recording-btn"
                  onClick={() => {
                    onClose();
                    onStartRecording?.(mp4Supported ? videoFormat : 'webm');
                  }}
                  className="gap-2"
                >
                  <Video className="w-4 h-4" />
                  <span>{t('startRecording')}</span>
                </Button>
              </div>
            </div>
          )}

          {activeTab === 'cloud' && (
            <div className="space-y-4 animate-in fade-in duration-100" data-testid="tab-cloud-content">
              {/* 0. 4K 原生在线预览播放器 */}
              {previewVideoUrl && (
                <div className="relative bg-black/95 border border-primary/40 rounded-xl p-3.5 space-y-2 shadow-elevation-modal animate-in fade-in duration-150">
                  {/* 右上角显眼悬浮关闭徽标 (绝对定位，确保不受标题长度挤压且高对比度清晰可见) */}
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewVideoUrl(null);
                      setPreviewJobId(null);
                      setPreviewPlayingId(null);
                    }}
                    className="absolute top-2.5 right-2.5 z-20 w-6 h-6 rounded-full bg-black/80 hover:bg-black text-white/80 hover:text-white border border-white/20 flex items-center justify-center transition-all shadow-md backdrop-blur-sm cursor-pointer"
                    title={t('cloudClosePlayer', '关闭播放器')}
                    aria-label={t('cloudClosePlayer', '关闭播放器')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center justify-between text-xs px-1 pr-8">
                    <span className="font-semibold text-primary flex items-center gap-1.5 min-w-0 truncate">
                      <Film className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t('cloudPlayerTitle', '4K 60FPS 超高清成片在线预览')}</span>
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">({previewJobId?.slice(-8)})</span>
                    </span>
                    <a
                      href={previewVideoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline text-[11px] flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-white/10 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{t('cloudOpenNewWindow', '新窗口全屏')}</span>
                    </a>
                  </div>
                  <video
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[240px] rounded-lg bg-black object-contain shadow-inner"
                    src={previewVideoUrl}
                  />
                </div>
              )}

              {/* 1. 活跃压制任务状态卡片 (三态状态机: 压制中 / 成功 / 失败) */}
              {activeRenderJob ? (
                activeRenderJob.status === 'COMPLETED' ? (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-5 text-center space-y-3 animate-in fade-in duration-150">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto">
                      <Check className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {t('cloudRenderSuccess', '🎉 4K 渲染任务已成功完成！')}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1 font-mono">
                        Job ID: {activeRenderJob.id}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                      <Button
                        variant="cyan"
                        size="sm"
                        disabled={previewPlayingId === activeRenderJob.id}
                        onClick={() => handlePlayPreview(activeRenderJob.id)}
                        className="gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{previewPlayingId === activeRenderJob.id ? t('cloudStreamingBtn', '串流中...') : t('cloudPlayMaster', '在线播放 4K 成片')}</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        data-testid="download-ticket-btn"
                        disabled={isDownloadingTicket}
                        onClick={() => handleDownloadJob(activeRenderJob.id)}
                        className="gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isDownloadingTicket ? '...' : t('cloudDownloadMaster', '下载 4K 成片')}</span>
                      </Button>
                    </div>
                  </div>
                ) : activeRenderJob.status === 'FAILED' ? (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-5 text-center space-y-3 animate-in fade-in duration-150">
                    <div className="w-12 h-12 rounded-full bg-red-500/20 text-red-500 flex items-center justify-center mx-auto">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {t('cloudRenderFailedTitle', '4K 渲染任务异常中断')}
                      </h3>
                      <p className="text-xs text-red-500/90 mt-1 font-mono">
                        {activeRenderJob.errorMessage || t('cloudRenderFail', '提交云端 4K 压制任务失败，请检查算力余额')}
                      </p>
                    </div>
                    <div className="flex justify-center gap-3 pt-2">
                      <Button variant="outline" size="sm" onClick={() => { setActiveRenderJob(null); setCloudSuccessJobId(null); }}>
                        {t('cloudRenderRetry', '重新发起压制')}
                      </Button>
                    </div>
                  </div>
                ) : activeRenderJob.status === 'CANCELED' ? (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-5 text-center space-y-3 animate-in fade-in duration-150">
                    <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center mx-auto">
                      <X className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {t('cloudRenderCanceled', '4K 压制已取消')}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {t('cloudRenderCanceledDesc', '任务已由用户主动终止。')}
                      </p>
                      <p className="text-[11px] text-muted-foreground/80 mt-0.5 font-mono">
                        Job ID: {activeRenderJob.id}
                      </p>
                    </div>
                    <div className="flex justify-center gap-3 pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveRenderJob(null);
                          setCloudSuccessJobId(null);
                        }}
                      >
                        {t('cloudRenderRetry', '重新发起压制')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  /* 压制中状态 (QUEUED / RUNNING / PENDING) */
                  <div className="bg-primary/5 border border-primary/25 rounded-xl p-5 text-center space-y-3.5 animate-in fade-in duration-150">
                    <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                      <Loader2 className="w-6 h-6 animate-spin" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground flex items-center justify-center gap-2">
                        <span>{t('cloudRenderingTitle', '🚀 4K 视频渲染集群压制中...')}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-primary/15 text-primary">
                          {activeRenderJob.status}
                        </span>
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1 font-mono">
                        Job ID: {activeRenderJob.id}
                      </p>
                    </div>

                    {/* 进度条与遥测数据 */}
                    <div className="max-w-md mx-auto space-y-1.5 pt-1">
                      <div className="w-full bg-muted/60 rounded-full h-2 overflow-hidden border border-border/40">
                        <div
                          className="bg-primary h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, Math.min(100, activeRenderJob.progressPercent || 0))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground px-0.5">
                        <span>
                          {activeRenderJob.status === 'QUEUED'
                            ? t('cloudRenderQueued', '任务排队中，正在调度 GPU 算力容器...')
                            : `${Math.round(activeRenderJob.progressPercent || 0)}% ${
                                activeRenderJob.totalFrames > 0
                                  ? `· ${activeRenderJob.currentFrame}/${activeRenderJob.totalFrames} ${t('cloudFramesProgress', '帧')}`
                                  : ''
                              }`}
                        </span>
                        {calculateEtaText(activeRenderJob) && (
                          <span className="text-primary font-medium">
                            {t('cloudEstRemaining', '预计剩余')} ~{calculateEtaText(activeRenderJob)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-center items-center gap-3 pt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setActiveRenderJob(null); setCloudSuccessJobId(null); }}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        {t('cloudRunInBackground', '后台运行')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowCancelConfirm(true)}
                        className="text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      >
                        {t('cloudCancelRender', '取消压制')}
                      </Button>
                    </div>

                    {showCancelConfirm && (
                      <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-center space-y-2.5 animate-in fade-in duration-150 mt-3">
                        <p className="text-xs font-semibold text-red-400">
                          {t('cloudCancelConfirmTitle', '确认取消 4K 视频压制？')}
                        </p>
                        <p className="text-[11px] text-muted-foreground max-w-sm mx-auto leading-relaxed">
                          {t('cloudCancelConfirmDesc', '取消任务将立即终止云端计算以释放资源。在 30 秒宽限期内取消将 100% 全额退还算力配额。')}
                        </p>
                        <div className="flex justify-center gap-2 pt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isCancelling}
                            onClick={() => setShowCancelConfirm(false)}
                            className="text-xs h-7 px-3"
                          >
                            {t('cloudKeepRendering', '继续压制')}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={isCancelling}
                            onClick={handleCancelRender}
                            className="text-xs h-7 px-3 gap-1"
                          >
                            {isCancelling && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{isCancelling ? t('cloudCancelling', '正在取消...') : t('cloudConfirmCancel', '确认取消压制')}</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              ) : (
                <>
                  {/* Guest Mode Guard Banner */}
                  {!isUserAuthenticated() && (
                    <div className="bg-primary/10 border border-primary/25 rounded-xl p-4 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Lock className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground text-xs">
                            {t('cloudGuestTitle', '登录解锁 4K 60FPS Serverless GPU 云端硬件压制')}
                          </h4>
                          <p className="text-muted-foreground text-[11px] leading-relaxed mt-1">
                            {t('cloudGuestDesc', '您当前处于未登录访客模式（本地录屏仍完全免费畅通）。登录后即可绑定工作空间、享有高帧率硬件压制算力与历史成片库。')}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="cyan"
                        size="sm"
                        onClick={() => {
                          const redirect = encodeURIComponent(window.location.pathname + window.location.search);
                          window.history.pushState(null, '', `/login?redirect=${redirect}`);
                          window.dispatchEvent(new PopStateEvent('popstate'));
                        }}
                        className="text-xs h-8 px-3 shrink-0"
                      >
                        {t('signInBtn', '立即登录')}
                      </Button>
                    </div>
                  )}

                  {/* 2. 算力水位概览卡片 */}
                  <div className="bg-muted/30 border border-border rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-500">
                        <Gauge className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">{t('cloudRenderQuotaLabel', '当前 4K 渲染剩余算力')}</div>
                        <div className="text-sm font-bold text-foreground flex items-center gap-1.5 mt-0.5">
                          {isLoadingQuota ? (
                            <span className="text-muted-foreground text-xs font-normal">{t('queryingQuota', '正在查询实时配额...')}</span>
                          ) : (
                            <>
                              <span
                                data-testid="cloud-render-remaining-quota"
                                className={
                                  (cloudQuota?.availableMinutes || 0) <= 0
                                    ? 'text-red-500'
                                    : (cloudQuota?.availableMinutes || 0) <= 10
                                    ? 'text-amber-500'
                                    : 'text-primary'
                                }
                              >
                                {cloudQuota?.availableMinutes ?? 0}
                              </span>
                              <span className="text-xs font-normal text-muted-foreground">
                                / {cloudQuota?.totalGranted ?? 0} {t('cloudRenderMinutesUnit', '分钟')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowInSituTopup(!showInSituTopup)}
                        className="text-xs gap-1.5 h-7 border-primary/30 text-primary hover:bg-primary/10"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>{showInSituTopup ? t('collapse', '收起') : t('addQuota', '加购算力')}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigateTo('/billing')}
                        className="text-xs text-muted-foreground hover:text-foreground gap-1 h-7"
                      >
                        <span>{t('usageCenter', '用量中心')}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>

                  {/* 3. 额度耗尽优雅拦截卡片 (Task 5.5 Quota Guard & FE-GAP-01 In-situ Cashier) */}
                  {!isLoadingQuota && cloudQuota && cloudQuota.availableMinutes <= 0 ? (
                    <div
                      data-testid="cloud-quota-exhausted-guard"
                      className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground text-xs flex items-center gap-2">
                            <span>{t('cloudRenderQuotaExhaustedTitle', '4K 视频渲染算力已耗尽')}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-red-500/20 text-red-500 font-bold">
                              0 MIN
                            </span>
                          </h4>
                          <p className="text-muted-foreground text-[11px] leading-relaxed mt-1">
                            {t(
                              'cloudRenderQuotaExhaustedDesc',
                              '当前工作区 4K 视频渲染可用算力为 0 分钟。请在下方原位扫码加购加油包（即时到账无需离开），或升级 Pro 套餐。',
                            )}
                          </p>
                        </div>
                      </div>

                      {/* 原位扫码收银台 (避免丢失导出状态与跳出编辑器) */}
                      <InSituAddonPicker
                        workspaceId={effectiveWorkspaceId}
                        projectId={projectId}
                        onSuccess={handleInSituPaymentSuccess}
                      />

                      <div className="flex items-center justify-between pt-2 border-t border-border/50 text-xs">
                        <span className="text-muted-foreground text-[11px]">
                          {t('needProMonthlyHint', '需要月度大额算力或开通全部 Pro 专属权益？')}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid="upgrade-pro-from-export-btn"
                          onClick={() => navigateTo('/pricing')}
                          className="gap-1 text-xs text-primary hover:text-primary/80 h-7 px-2"
                        >
                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                          <span>{t('upgradeProBtn', '💎 查看套餐升级')}</span>
                          <ArrowRight className="w-3 h-3 opacity-70" />
                        </Button>
                      </div>
                    </div>
                  ) : showInSituTopup ? (
                    <div className="border border-border/60 bg-card rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-border/50">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-primary" />
                          <span className="text-xs font-semibold text-foreground">{t('cloudAddonTopupTitle', '快速加购云端 4K 算力加油包')}</span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowInSituTopup(false)}
                          className="text-xs h-6 px-2 text-muted-foreground hover:text-foreground"
                        >
                          {t('collapse', '收起')}
                        </Button>
                      </div>
                      <InSituAddonPicker
                        workspaceId={effectiveWorkspaceId}
                        projectId={projectId}
                        onSuccess={handleInSituPaymentSuccess}
                        onCancel={() => setShowInSituTopup(false)}
                      />
                    </div>
                  ) : (
                    /* 4. 离线转码参数选择配置面板 */
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {/* 分辨率 */}
                        <div className="p-2.5 rounded-lg border border-border bg-card space-y-1.5">
                          <div className="text-[11px] font-semibold text-muted-foreground">{t('cloudOutputRes', '输出分辨率')}</div>
                          <div className="flex gap-1">
                            {(['4K', '2K', '1080P'] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setCloudResolution(r)}
                                className={`px-2 py-1 text-xs rounded font-medium flex-1 transition ${
                                  cloudResolution === r
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 帧率 */}
                        <div className="p-2.5 rounded-lg border border-border bg-card space-y-1.5">
                          <div className="text-[11px] font-semibold text-muted-foreground">{t('cloudOutputFps', '渲染帧率')}</div>
                          <div className="flex gap-1">
                            {([60, 30] as const).map((fps) => (
                              <button
                                key={fps}
                                type="button"
                                onClick={() => setCloudFps(fps)}
                                className={`px-2 py-1 text-xs rounded font-medium flex-1 transition ${
                                  cloudFps === fps
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {fps}fps
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 格式 */}
                        <div className="p-2.5 rounded-lg border border-border bg-card space-y-1.5">
                          <div className="text-[11px] font-semibold text-muted-foreground">{t('cloudOutputFormat', '输出格式')}</div>
                          <div className="flex gap-1">
                            {(['mp4', 'gif'] as const).map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setCloudFormat(f)}
                                className={`px-2 py-1 text-xs rounded font-medium flex-1 transition uppercase ${
                                  cloudFormat === f
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* 品牌角标与水印配置 */}
                      <WatermarkModeSelector
                        value={selectedWatermarkMode}
                        onChange={handleWatermarkModeChange}
                        canRemoveWatermark={canRemoveWatermark}
                        onLockedClick={() => setShowSubscriptionModal(true)}
                        customBranding={customBranding}
                        onCustomBrandingChange={handleCustomBrandingChange}
                        workspaceId={effectiveWorkspaceId}
                        projectId={projectId}
                        t={t}
                      />

                      <div className="flex justify-end gap-3 pt-2">
                        <Button variant="outline" onClick={onClose}>
                          {t('cancel')}
                        </Button>
                        <Button
                          variant="cyan"
                          data-testid="submit-cloud-render-btn"
                          disabled={isSubmittingCloud || (cloudQuota?.availableMinutes || 0) <= 0}
                          onClick={handleSubmitCloudRender}
                          className="gap-2"
                        >
                          <Cloud className="w-4 h-4" />
                          <span>
                            {isSubmittingCloud
                              ? t('cloudRenderSubmitting', '正在调度 GPU 集群...')
                              : t('startCloudRender', '🚀 提交云端 4K 压制')}
                          </span>
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* 5. 云端 4K 压制历史成片列表 */}
              {renderHistory.length > 0 && (
                <div className="border border-border/60 bg-card/60 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-primary" />
                      <span>{t('cloudHistoryTitle', '云端 4K 压制历史与成片')} ({renderHistory.length})</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground">{t('cloudHistorySubtitle', '已就绪成片支持即时在线点播')}</span>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1 scrollbar-thin">
                    {renderHistory.map((job) => {
                      const isDone = job.status === 'COMPLETED';
                      const isProcessing = job.status === 'RUNNING' || job.status === 'QUEUED';
                      return (
                        <div
                          key={job.id}
                          className="flex items-center justify-between p-2.5 rounded-lg border border-border/70 bg-background/50 hover:bg-background/90 transition text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-medium text-foreground">{job.id.slice(-10)}</span>
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-primary/10 text-primary">
                                {job.resolution} {job.fps}fps
                              </span>
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${
                                  isDone
                                    ? 'bg-emerald-500/10 text-emerald-500'
                                    : isProcessing
                                    ? 'bg-blue-500/10 text-blue-500'
                                    : 'bg-red-500/10 text-red-500'
                                }`}
                              >
                                {job.status}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {new Date(job.createdAt).toLocaleString(undefined, { hour12: false })}
                              {job.renderTimeSec ? ` · ${t('cloudTimeElapsed', '耗时')} ${job.renderTimeSec}s` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {isDone && (
                              <>
                                <Button
                                  variant="cyan"
                                  size="sm"
                                  disabled={previewPlayingId === job.id}
                                  onClick={() => handlePlayPreview(job.id)}
                                  className="h-7 text-xs px-2.5 gap-1"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>{previewPlayingId === job.id ? t('cloudStreamingBtn', '串流中...') : t('cloudPlayBtn', '在线播放')}</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={isDownloadingTicket}
                                  onClick={() => handleDownloadJob(job.id)}
                                  className="h-7 text-xs px-2 gap-1"
                                  title={t('cloudDownloadBtnTitle', '高速下载 4K 成片')}
                                >
                                  <Download className="w-3 h-3" />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 升级商业会员弹窗 (未解锁去水印特权引导) */}
      <SubscriptionModal
        isOpen={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        workspaceId={effectiveWorkspaceId}
      />
    </div>
  );
}
