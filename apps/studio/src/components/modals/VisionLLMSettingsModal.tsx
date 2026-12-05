import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  X,
  Sparkles,
  KeyRound,
  Globe2,
  Check,
  AlertCircle,
  RotateCcw,
  Eye,
  EyeOff,
  ExternalLink,
  Trash2,
  Link2,
  Cpu,
  ShieldCheck,
  Bot,
} from 'lucide-react';
import { Button } from '@/components/ui';
import {
  type AIProviderId,
  getProviderCredentials,
  purgeAllCredentials,
  PROVIDER_DEFAULT_BASE_URLS,
} from '@/services/ai/aiProviderVault';
import {
  getStoredVisionConfig,
  saveStoredVisionConfig,
  VISION_PRESETS,
  MANAGED_VISION_MODELS,
  type VisionLLMStoredConfig,
  type VisionConfigMode,
} from '@/services/autoTour/visionLLMConfigStore';
import { testAIProviderConnection } from '@/services/ai/aiConnectivityTester';
import { PlatformManagedVisionAdapter } from '@/services/autoTour/adapters/PlatformManagedVisionAdapter';
import { AIQuotaBanner, InSituAddonPicker } from '@/components/billing';
import { isUserAuthenticated } from '@/services/storage';
import { getActiveWorkspaceId } from '@/api/custom-instance';

interface VisionLLMSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const VisionLLMSettingsModal: React.FC<VisionLLMSettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const { t, i18n } = useTranslation('common');
  const isEn = i18n.language?.startsWith('en');
  const isAuthenticated = isUserAuthenticated();
  const [config, setConfig] = useState<VisionLLMStoredConfig>(getStoredVisionConfig());
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<{
    type: 'idle' | 'success' | 'error';
    message: string;
  }>({
    type: 'idle',
    message: '',
  });
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);
  const [showInSituTopup, setShowInSituTopup] = useState(false);
  const [quotaRefreshKey, setQuotaRefreshKey] = useState(0);

  // Sync state when modal opens or provider changes
  useEffect(() => {
    if (isOpen) {
      const stored = getStoredVisionConfig();
      setConfig(stored);
      setTestStatus({ type: 'idle', message: '' });
      setShowPurgeConfirm(false);
      setShowInSituTopup(false);
      setQuotaRefreshKey((k) => k + 1);

      if (stored.inheritKeyFromVault) {
        const vaultCreds = getProviderCredentials(stored.provider);
        setApiKey(vaultCreds.apiKey);
        setBaseUrl(vaultCreds.baseUrl || PROVIDER_DEFAULT_BASE_URLS[stored.provider]);
      } else {
        setApiKey(stored.customApiKey || '');
        setBaseUrl(stored.customBaseUrl || PROVIDER_DEFAULT_BASE_URLS[stored.provider]);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentPreset = VISION_PRESETS[config.provider] || VISION_PRESETS.gemini;

  const handleModeChange = (mode: VisionConfigMode) => {
    const updated: VisionLLMStoredConfig = {
      ...config,
      mode,
    };
    setConfig(updated);
    saveStoredVisionConfig(updated);
    setTestStatus({ type: 'idle', message: '' });
  };

  const handleProviderChange = (provider: AIProviderId) => {
    const presetDef = VISION_PRESETS[provider];
    let nextApiKey = '';
    let nextBaseUrl = presetDef.defaultModel ? PROVIDER_DEFAULT_BASE_URLS[provider] : '';

    if (config.inheritKeyFromVault) {
      const vaultCreds = getProviderCredentials(provider);
      nextApiKey = vaultCreds.apiKey;
      nextBaseUrl = vaultCreds.baseUrl || PROVIDER_DEFAULT_BASE_URLS[provider];
    } else {
      nextApiKey = config.customApiKey || '';
      nextBaseUrl = config.customBaseUrl || PROVIDER_DEFAULT_BASE_URLS[provider];
    }

    const updated: VisionLLMStoredConfig = {
      ...config,
      provider,
      model: presetDef.defaultModel,
      isCustomModel: false,
    };

    setConfig(updated);
    setApiKey(nextApiKey);
    setBaseUrl(nextBaseUrl);
    setTestStatus({ type: 'idle', message: '' });
  };

  const handleInheritToggle = (inherit: boolean) => {
    const updated: VisionLLMStoredConfig = {
      ...config,
      inheritKeyFromVault: inherit,
    };
    setConfig(updated);

    if (inherit) {
      const vaultCreds = getProviderCredentials(config.provider);
      setApiKey(vaultCreds.apiKey);
      setBaseUrl(vaultCreds.baseUrl || PROVIDER_DEFAULT_BASE_URLS[config.provider]);
    } else {
      setApiKey(config.customApiKey || '');
      setBaseUrl(config.customBaseUrl || PROVIDER_DEFAULT_BASE_URLS[config.provider]);
    }
    setTestStatus({ type: 'idle', message: '' });
  };

  const handleResetBaseUrl = () => {
    const defaultUrl = PROVIDER_DEFAULT_BASE_URLS[config.provider] || 'https://api.openai.com/v1';
    setBaseUrl(defaultUrl);
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestStatus({ type: 'idle', message: '' });

    try {
      if (config.mode === 'managed') {
        const managedAdapter = new PlatformManagedVisionAdapter({
          model: config.managedModel || 'gemini-3.8-flash',
        });
        const ok = await managedAdapter.ping();
        if (ok) {
          setTestStatus({
            type: 'success',
            message: t('gatewayConnectedSuccess', isEn ? 'Gateway connected (0 credits)' : '网关连接正常 (免扣算力点)'),
          });
        } else {
          setTestStatus({
            type: 'error',
            message: t('gatewayConnectFailed', isEn ? 'Gateway connection failed' : '网关连接失败，请检查网络或稍后重试'),
          });
        }
      } else {
        if (!apiKey.trim()) {
          setTestStatus({
            type: 'error',
            message: t('connectionFailed', { error: 'API Key cannot be empty' }),
          });
          return;
        }

        const res = await testAIProviderConnection({
          provider: config.provider,
          apiKey: apiKey.trim(),
          baseUrl: baseUrl.trim() || PROVIDER_DEFAULT_BASE_URLS[config.provider],
          model: config.model,
        });

        if (res.ok) {
          setTestStatus({
            type: 'success',
            message: t('connectionSuccess', { latency: res.latencyMs }),
          });
        } else {
          setTestStatus({
            type: 'error',
            message: t('connectionFailed', { error: res.error || 'Unknown error' }),
          });
        }
      }
    } catch (e: any) {
      setTestStatus({
        type: 'error',
        message: t('connectionFailed', { error: e?.message || String(e) }),
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    saveStoredVisionConfig({
      ...config,
      apiKey: apiKey.trim(),
      baseUrl: baseUrl.trim(),
    });
    if (onSaved) onSaved();
    onClose();
  };

  const handlePurge = () => {
    purgeAllCredentials();
    setApiKey('');
    setBaseUrl(PROVIDER_DEFAULT_BASE_URLS[config.provider]);
    setShowPurgeConfirm(false);
    setTestStatus({ type: 'idle', message: '' });
  };

  const providerKeys: AIProviderId[] = ['gemini', 'openai', 'siliconflow', 'custom'];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl bg-background border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
        data-testid="vision-llm-settings-modal"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                {t('visionSettingsTitle', '视觉大模型智能导演设置')}
                <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  {isAuthenticated ? t('adaptiveDualModeBadge', '自适应双模架构') : 'Mode 2 Copilot'}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground">{t('visionSettingsSubtitle', '配置多模态视觉推理模型与鉴权凭据')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector Tabs (Authenticated: 2 Cards; Unauthenticated: Hidden) */}
        {isAuthenticated && (
          <div className="px-6 pt-4 pb-3 border-b border-border bg-muted/30 flex gap-2.5">
            <button
              type="button"
              onClick={() => handleModeChange('managed')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-2 border ${
                config.mode === 'managed'
                  ? 'bg-primary/15 border-primary text-foreground shadow-sm ring-1 ring-primary/40'
                  : 'bg-background border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              }`}
              data-testid="vision-mode-managed-btn"
            >
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <div className="text-left">
                <div className="font-semibold text-foreground flex items-center gap-1">
                  <span>{t('managedVisionTitle', '云端托管智能导演')}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30">
                    {t('managedVisionBadge', '推荐 · 免 Key')}
                  </span>
                </div>
                <div className="text-[10px] text-muted-foreground">{t('managedVisionSubtitle', '算力点点数直连推理')}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleModeChange('byok')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-2 border ${
                config.mode === 'byok'
                  ? 'bg-primary/15 border-primary text-foreground shadow-sm ring-1 ring-primary/40'
                  : 'bg-background border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              }`}
              data-testid="vision-mode-byok-btn"
            >
              <KeyRound className="w-4 h-4 text-cyan-500 shrink-0" />
              <div className="text-left">
                <div className="font-semibold text-foreground flex items-center gap-1">
                  <span>{t('byokTitle', '自备密钥 (BYOK)')}</span>
                </div>
                <div className="text-[10px] text-muted-foreground">{t('byokSubtitle', 'Gemini / OpenAI / 硅基流动')}</div>
              </div>
            </button>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="px-6 py-4 space-y-4 overflow-y-auto overflow-x-hidden flex-1 scrollbar-thin">
          {/* Mode 1: Cloud Managed Mode */}
          {config.mode === 'managed' && isAuthenticated ? (
            <div className="space-y-4">
              {/* Quota Banner */}
              <AIQuotaBanner
                key={quotaRefreshKey}
                quotaType="COMPUTE_CREDITS"
                estimatedUsage={10}
                onTopupClick={() => setShowInSituTopup((prev) => !prev)}
              />

              {/* In-Situ Cashier Accordion */}
              {showInSituTopup && (
                <div className="p-4 rounded-xl border border-border bg-card shadow-inner space-y-3 animate-in fade-in zoom-in-98 duration-150">
                  <div className="flex items-center justify-between pb-2 border-b border-border/60">
                    <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-primary" />
                      <span>{t('topupVisionAddon', '加购 AI 智能导演算力加油包')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowInSituTopup(false)}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      {t('collapse', '收起')}
                    </button>
                  </div>
                  <InSituAddonPicker
                    workspaceId={getActiveWorkspaceId() || 'tumio-dev'}
                    quotaType="COMPUTE_CREDITS"
                    onSuccess={() => {
                      setQuotaRefreshKey((k) => k + 1);
                      setShowInSituTopup(false);
                    }}
                  />
                </div>
              )}

              {/* Managed Model Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-primary" />
                  <span>{t('officialMultimodalModels', '官方推荐多模态视觉模型')}</span>
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {MANAGED_VISION_MODELS.map((item) => {
                    const isSelected = (config.managedModel || 'gemini-3.8-flash') === item.id;
                    const isDisabled = !!item.disabled;
                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (isDisabled) return;
                          const updated = { ...config, managedModel: item.id };
                          setConfig(updated);
                          saveStoredVisionConfig(updated);
                          setTestStatus({ type: 'idle', message: '' });
                        }}
                        className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                          isDisabled
                            ? 'opacity-60 bg-muted/20 border-border/60 cursor-not-allowed select-none'
                            : isSelected
                            ? 'bg-primary/10 border-primary ring-1 ring-primary/30 shadow-xs cursor-pointer'
                            : 'bg-muted/30 border-border hover:bg-muted/60 cursor-pointer'
                        }`}
                        data-testid={`managed-vision-model-${item.id}`}
                      >
                        <div className="space-y-0.5">
                          <div className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                            <span>{isEn ? (item.nameEn || item.name) : item.name}</span>
                            {item.id === 'gemini-3.8-flash' && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20">
                                {isEn ? 'Recommended' : '推荐'}
                              </span>
                            )}
                            {item.comingSoon && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-500/15 text-zinc-600 dark:text-zinc-400 font-medium border border-zinc-500/25">
                                {t('comingSoonBadge', isEn ? 'Coming Soon' : '即将推出')}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {isEn ? (item.descriptionEn || item.description) : item.description}
                          </p>
                        </div>
                        <span className={`text-[11px] font-mono font-medium px-2 py-0.5 rounded border shrink-0 ${
                          isDisabled
                            ? 'bg-muted/40 border-border/50 text-muted-foreground'
                            : 'bg-background border-border text-foreground'
                        }`}>
                          {item.creditsCost} {isEn ? 'pts/run' : '点/次'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Managed Mode Connectivity Test */}
              <div className="pt-1 flex items-center gap-2.5 min-w-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={isTesting}
                  className="text-xs shrink-0 flex items-center gap-1.5"
                  data-testid="vision-test-connection-btn"
                >
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  {isTesting ? t('verifyingGateway', '正在验证网关...') : t('testConnectionZeroCredits', '✨ 测试连通性 (免扣算力点)')}
                </Button>

                {testStatus.type === 'success' && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium min-w-0 flex-1">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate" title={testStatus.message}>{testStatus.message}</span>
                  </div>
                )}

                {testStatus.type === 'error' && (
                  <div className="flex items-center gap-1.5 text-xs text-destructive font-medium min-w-0 flex-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate" title={testStatus.message}>{testStatus.message}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Mode 2: BYOK Mode */
            <div className="space-y-4">
              {/* Provider Selector Pills */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  {t('providerLabel', 'AI 服务商')}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {providerKeys.map((p) => {
                    const isSelected = config.provider === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleProviderChange(p)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-all flex flex-col items-center justify-center gap-1 ${
                          isSelected
                            ? 'bg-primary/10 border-primary text-primary shadow-sm font-semibold'
                            : 'bg-background border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                        }`}
                        data-testid={`vision-provider-${p}`}
                      >
                        <span className="truncate w-full text-center">
                          {p === 'gemini'
                            ? 'Google Gemini'
                            : p === 'openai'
                            ? 'OpenAI'
                            : p === 'siliconflow'
                            ? 'SiliconFlow'
                            : 'Custom / Proxy'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Credentials Sharing Mode Switcher */}
              <div className="p-3 rounded-xl bg-muted/40 border border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div>
                    <div className="text-xs font-medium text-foreground">
                      {t('inheritKeyToggle', '复用已保存的服务商密钥')}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {config.inheritKeyFromVault
                        ? t('inheritedKeyNotice', '已从全局凭据保险库继承该服务商的 API Key')
                        : t('customKeyToggle', '使用独立的 API Key 与自定义端点')}
                    </div>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.inheritKeyFromVault}
                    onChange={(e) => handleInheritToggle(e.target.checked)}
                    className="sr-only peer"
                    data-testid="vision-inherit-key-toggle"
                  />
                  <div className="w-9 h-5 bg-muted-foreground/30 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                </label>
              </div>

              {/* API Key Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-foreground flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('apiKeyLabel', 'API Key')}
                    {config.inheritKeyFromVault && apiKey.trim() && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Shared Vault
                      </span>
                    )}
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    {currentPreset.apiKeyDashboardUrl && (
                      <a
                        href={currentPreset.apiKeyDashboardUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline flex items-center gap-0.5"
                      >
                        {t('apiKeyDashboardLabel', '获取密钥')}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setTestStatus({ type: 'idle', message: '' });
                    }}
                    placeholder={t('apiKeyPlaceholder', 'sk-...')}
                    className="w-full bg-background border border-border rounded-lg pl-3 pr-10 py-2 text-xs font-mono text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                    data-testid="vision-api-key-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                  >
                    {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Base URL Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-foreground flex items-center gap-1.5">
                    <Globe2 className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('baseUrlLabel', 'API Base URL')}
                  </label>
                  <button
                    type="button"
                    onClick={handleResetBaseUrl}
                    className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t('resetBaseUrl', '恢复默认')}
                  </button>
                </div>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    setTestStatus({ type: 'idle', message: '' });
                  }}
                  placeholder={PROVIDER_DEFAULT_BASE_URLS[config.provider]}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                  data-testid="vision-base-url-input"
                />
              </div>

              {/* Vision Model Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-foreground flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('modelLabel', '模型标识')}
                  </label>
                  <div className="flex items-center gap-2">
                    {currentPreset.officialDocUrl && (
                      <a
                        href={currentPreset.officialDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-0.5"
                      >
                        {t('officialDocLabel', '官方文档')}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({ ...config, isCustomModel: !config.isCustomModel })
                      }
                      className="text-[11px] text-primary hover:underline"
                    >
                      {config.isCustomModel ? t('selectPresetModel', '选择预设模型') : t('customModelToggle', '输入自定义模型')}
                    </button>
                  </div>
                </div>

                {config.isCustomModel ? (
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => setConfig({ ...config, model: e.target.value.trim() })}
                    placeholder={t('customModelPlaceholder', '例如：gpt-4o')}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                    data-testid="vision-custom-model-input"
                  />
                ) : (
                  <select
                    value={config.model}
                    onChange={(e) => setConfig({ ...config, model: e.target.value })}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                    data-testid="vision-model-select"
                  >
                    {currentPreset.models.map((m) => {
                      const desc = isEn ? (m.descriptionEn || m.description || m.id) : (m.description || m.id);
                      return (
                        <option key={m.id} value={m.id}>
                          {m.label} {m.tag ? `[${m.tag}]` : ''} - {desc}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              {/* Connectivity Test Bar */}
              <div className="pt-1 flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestConnection}
                  disabled={isTesting || !apiKey.trim()}
                  className="text-xs shrink-0 flex items-center gap-1.5"
                  data-testid="vision-test-connection-btn"
                >
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  {isTesting ? t('testingConnection', '正在测试...') : t('testConnectionBtn', '测试连通性')}
                </Button>

                {testStatus.type === 'success' && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{testStatus.message}</span>
                  </div>
                )}

                {testStatus.type === 'error' && (
                  <div className="flex items-center gap-1.5 text-xs text-destructive font-medium truncate">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{testStatus.message}</span>
                  </div>
                )}
              </div>

              {/* Zero-Leakage & Local Security Box */}
              <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 space-y-2 text-xs">
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  {t('securityPromiseTitle', 'FocusFlow 端侧零信任凭据安全承诺')}
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {t('zeroLeakageNotice', '所有自备密钥仅保存在本地浏览器端，绝不上云传输或持久化在任何服务端数据库中。')}
                </p>

                {/* Purge Button */}
                <div className="pt-1 flex items-center justify-between">
                  {showPurgeConfirm ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-destructive font-medium">
                        {t('purgeKeysConfirm', '确定永久抹除所有本地密钥？')}
                      </span>
                      <button
                        type="button"
                        onClick={handlePurge}
                        className="px-2 py-1 rounded bg-destructive text-destructive-foreground text-[11px] font-semibold hover:bg-destructive/90"
                      >
                        {t('confirmPurge', '确认抹除')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPurgeConfirm(false)}
                        className="px-2 py-1 rounded bg-muted text-muted-foreground text-[11px] hover:text-foreground"
                      >
                        {t('cancel', '取消')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowPurgeConfirm(true)}
                      className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      {t('purgeKeysBtn', '物理抹除本地密钥')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-muted/20 flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose} className="text-xs">
            {t('cancel', '取消')}
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleSave}
            className="text-xs font-semibold"
            data-testid="vision-save-btn"
          >
            {t('saveAndApply', '保存并应用')}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
