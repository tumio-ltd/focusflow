import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  X,
  Volume2,
  Sparkles,
  KeyRound,
  Globe2,
  Sliders,
  Check,
  AlertCircle,
  Play,
  RotateCcw,
  Eye,
  EyeOff,
  Cpu,
  RefreshCw,
} from 'lucide-react';
import { Button, toast } from '@/components/ui';
import {
  getStoredTTSConfig,
  saveStoredTTSConfig,
  TTS_PRESETS,
  type TTSMode,
  type TTSPresetKey,
  type TTSStoredConfig,
} from '@/services/audio/tts/ttsConfigStore';
import { UserKeyOpenAITTSProvider } from '@/services/audio/tts/UserKeyOpenAITTSProvider';
import { GeminiTTSProvider, GEMINI_DEFAULT_VOICES } from '@/services/audio/tts/GeminiTTSProvider';
import { PlatformManagedTTSProvider, TtsQuotaExhaustedError } from '@/services/audio/tts/PlatformManagedTTSProvider';
import { speakWebSpeech } from '@/services/audio/tts/WebSpeechTTSProvider';
import { AIQuotaBanner, InSituAddonPicker } from '@/components/billing';
import { isUserAuthenticated } from '@/services/storage';
import { getActiveWorkspaceId } from '@/api/custom-instance';
import { useProjectStore } from '@/stores/useProjectStore';
import { calculateTotalSceneVoiceoverChars } from '@/services/audio/tts/aiTtsSynthesizer';

interface AIVoiceoverSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSynthesizeBatch?: () => Promise<void>;
  initialShowTopup?: boolean;
}

export const AIVoiceoverSettingsModal: React.FC<AIVoiceoverSettingsModalProps> = ({
  isOpen,
  onClose,
  onSynthesizeBatch,
  initialShowTopup = false,
}) => {
  const { t, i18n } = useTranslation('audio');
  const isEn = i18n.language?.startsWith('en');
  const [config, setConfig] = useState<TTSStoredConfig>(getStoredTTSConfig());
  const [showApiKey, setShowApiKey] = useState(false);
  const [testText, setTestText] = useState(
    t('previewSampleText', isEn ? 'Welcome to FocusFlow, the next-generation architecture evolution visualization system.' : '欢迎体验 FocusFlow 智能视频演播导览。')
  );
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<{ type: 'idle' | 'success' | 'error'; message: string }>({
    type: 'idle',
    message: '',
  });
  const [isBatchLoading, setIsBatchLoading] = useState(false);
  const [showInSituTopup, setShowInSituTopup] = useState(initialShowTopup);
  const [quotaRefreshKey, setQuotaRefreshKey] = useState(0);

  const isAuthenticated = isUserAuthenticated();
  const effectiveWorkspaceId = getActiveWorkspaceId() || 'tumio-dev';

  // Calculate estimated voiceover chars from project scenes
  const scenes = useProjectStore((state) => state.dsl.scenes);
  const estimatedChars = calculateTotalSceneVoiceoverChars(scenes, i18n.language);

  // Sync state when modal opens
  useEffect(() => {
    if (isOpen) {
      setConfig(getStoredTTSConfig());
      setTestStatus({ type: 'idle', message: '' });
      setTestText(
      t('previewSampleText', isEn ? 'Welcome to FocusFlow, the next-generation architecture evolution visualization system.' : '欢迎体验 FocusFlow 智能视频演播导览。')
    );
      setShowInSituTopup(initialShowTopup);
      setQuotaRefreshKey((k) => k + 1);
    }
  }, [isOpen, t, initialShowTopup]);

  if (!isOpen) return null;

  const currentPresetDef = TTS_PRESETS[config.preset] || TTS_PRESETS.openai;

  const handleModeChange = (mode: TTSMode) => {
    const updated = { ...config, mode };
    setConfig(updated);
    saveStoredTTSConfig(updated);
    setTestStatus({ type: 'idle', message: '' });
  };

  const handlePresetChange = (preset: TTSPresetKey) => {
    const presetDef = TTS_PRESETS[preset];
    const updated: TTSStoredConfig = {
      ...config,
      preset,
      baseUrl: presetDef.baseUrl,
      model: presetDef.defaultModel,
      voice: presetDef.voices[0]?.id || 'alloy',
    };
    setConfig(updated);
    saveStoredTTSConfig(updated);
    setTestStatus({ type: 'idle', message: '' });
  };

  const handleResetBaseUrl = () => {
    const updated = { ...config, baseUrl: currentPresetDef.baseUrl };
    setConfig(updated);
    saveStoredTTSConfig(updated);
  };

  const handleTestTTS = async () => {
    setTestStatus({ type: 'idle', message: '' });
    setIsTesting(true);

    // 1. Offline Mode
    if (config.mode === 'offline') {
      try {
        speakWebSpeech(testText, config.speed, undefined, config.voice);
        setTestStatus({
          type: 'success',
          message: t('previewSuccessOffline', isEn ? 'Preview spoken aloud via browser native speech engine' : '离线语音预览成功'),
        });
      } catch (err: any) {
        setTestStatus({
          type: 'error',
          message: err?.message || t('previewErrorRequest', isEn ? 'Request failed. Please check network connection' : '发音测试失败'),
        });
      } finally {
        setIsTesting(false);
      }
      return;
    }

    // 2. Managed Mode (FocusFlow Cloud)
    if (config.mode === 'managed') {
      if (!isAuthenticated) {
        setTestStatus({
          type: 'error',
          message: isEn
            ? '⚠️ Please sign in to your FocusFlow account to use official managed AI voiceover.'
            : '⚠️ 托管官方 AI 音色需登录账号以使用配额，请先登录绑定工作空间。',
        });
        setIsTesting(false);
        return;
      }
      try {
        const provider = new PlatformManagedTTSProvider({
          voiceId: config.managedVoice || 'Puck',
          speed: config.speed,
        });

        const res = await provider.synthesize(testText, config.managedVoice || 'Puck', config.speed);
        const audioUrl = URL.createObjectURL(res.audioBlob);
        const audio = new Audio(audioUrl);
        audio.onended = () => URL.revokeObjectURL(audioUrl);
        try {
          await audio.play();
        } catch {
          // Ignore autoplay restriction in headless/mock
        }

        setQuotaRefreshKey((k) => k + 1);
        setTestStatus({
          type: 'success',
          message: isEn
            ? `Voice test succeeded (${(res.durationMs / 1000).toFixed(1)}s)`
            : `发音测试成功 (耗时 ${(res.durationMs / 1000).toFixed(1)}s)`,
        });
      } catch (err: any) {
        console.error('Managed TTS test failed:', err);
        if (err instanceof TtsQuotaExhaustedError || err?.code === 'TTS_QUOTA_EXHAUSTED' || err?.message?.includes('配额已耗尽')) {
          setShowInSituTopup(true);
          setTestStatus({
            type: 'error',
            message: isEn
              ? '⚠️ Cloud voice quota exhausted. Please top up below.'
              : '⚠️ 云端语音字符配额已耗尽，请在下方原位扫码加购',
          });
        } else {
          setTestStatus({
            type: 'error',
            message: err?.message || (isEn ? 'Cloud voice synthesis failed, please try again later' : '云端语音合成失败，请稍后重试'),
          });
        }
      } finally {
        setIsTesting(false);
      }
      return;
    }

    // 3. BYOK (Bring Your Own Key) Mode
    const effectiveMode = config.mode === 'cloud' ? 'byok' : config.mode;
    if (effectiveMode === 'byok' && !config.apiKey.trim()) {
      setTestStatus({
        type: 'error',
        message: t('previewErrorNoKey', isEn ? 'Please enter an API Key before testing' : '请先填写 API Key'),
      });
      setIsTesting(false);
      return;
    }

    try {
      const provider = config.preset === 'gemini'
        ? new GeminiTTSProvider({
            apiKey: config.apiKey,
            baseUrl: config.baseUrl,
            model: config.model,
            customVoices: currentPresetDef.voices,
          })
        : new UserKeyOpenAITTSProvider({
            apiKey: config.apiKey,
            baseUrl: config.baseUrl,
            model: config.model,
            customVoices: currentPresetDef.voices,
          });

      const res = await provider.synthesize(testText, config.voice, config.speed);
      const audioUrl = URL.createObjectURL(res.audioBlob);
      const audio = new Audio(audioUrl);
      audio.onended = () => URL.revokeObjectURL(audioUrl);
      try {
        await audio.play();
      } catch {
        // Ignore autoplay or audio device errors in headless environment
      }

      setTestStatus({
        type: 'success',
        message: t('previewSuccessCloud', { duration: (res.durationMs / 1000).toFixed(1) }),
      });
    } catch (err: any) {
      console.error('BYOK Test TTS failed:', err);
      setTestStatus({
        type: 'error',
        message: err?.message || t('previewErrorRequest', isEn ? 'Request failed. Please check network connection' : '发音测试失败'),
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveOnly = () => {
    saveStoredTTSConfig(config);
    onClose();
  };

  const handleSaveAndBatchSynthesize = async () => {
    if (config.mode === 'managed' && !isAuthenticated) {
      toast.info(isEn ? 'Please sign in to synthesize audio with official managed voices' : '使用托管官方音色生成配音需先登录账号');
      const redirect = encodeURIComponent(window.location.pathname + window.location.search);
      window.history.pushState(null, '', `/login?redirect=${redirect}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    saveStoredTTSConfig(config);
    if (onSynthesizeBatch) {
      try {
        setIsBatchLoading(true);
        await onSynthesizeBatch();
        onClose();
      } catch (err) {
        console.error('Batch synthesis failed:', err);
      } finally {
        setIsBatchLoading(false);
      }
    } else {
      onClose();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-background/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col text-card-foreground transition-colors duration-200"
        onClick={(e) => e.stopPropagation()}
        data-testid="ai-voiceover-settings-modal"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-wide flex items-center gap-2 text-foreground">
                {t('settingsTitle', isEn ? 'AI Voiceover & TTS Settings' : 'AI 语音合成与播音设置')}
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-medium">
                  {isAuthenticated ? t('triModeBadge', isEn ? 'Adaptive Tri-Mode' : '自适应三模架构') : t('dualModeBadge', isEn ? 'Dual Modes' : '离线/自备密钥双模')}
                </span>
              </h2>
              <p className="text-xs text-muted-foreground">
                {t('settingsSubtitle', isEn ? 'Choose keyless offline browser voices, or configure cloud broadcast-grade master AI audio' : '配置全分幕自动语音解说与多音色播报引擎')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector Tabs (Adaptive 3-Mode or 2-Mode) */}
        <div className="px-6 pt-4 pb-3 border-b border-border bg-muted/30 flex gap-2.5">
          {isAuthenticated && (
            <button
              onClick={() => handleModeChange('managed')}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-2 border ${
                config.mode === 'managed'
                  ? 'bg-primary/15 border-primary text-foreground shadow-sm ring-1 ring-primary/40'
                  : 'bg-background border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              }`}
              data-testid="tts-mode-managed-btn"
            >
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <div className="text-left">
                <div className="font-semibold text-foreground flex items-center gap-1">
                  <span>{t('modeManagedTitle', isEn ? 'Cloud Managed TTS' : '云端托管语音')}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold border border-amber-500/30">
                    {t('modeManagedBadge', isEn ? 'Recommended · No Key' : '推荐 · 免 Key')}
                  </span>
                </div>
                <div className="text-[10px] text-muted-foreground">{t('modeManagedDesc', isEn ? 'Directly powered by platform character quota, one-click master neural narration' : '订阅或加油包额度直连')}</div>
              </div>
            </button>
          )}

          <button
            onClick={() => handleModeChange('byok')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-2 border ${
              config.mode === 'byok' || config.mode === 'cloud'
                ? 'bg-primary/15 border-primary text-foreground shadow-sm ring-1 ring-primary/40'
                : 'bg-background border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            }`}
            data-testid="tts-mode-byok-btn"
          >
            <KeyRound className="w-4 h-4 text-cyan-500 shrink-0" />
            <div className="text-left">
              <div className="font-semibold text-foreground flex items-center gap-1">
                <span>{t('modeCloudBadge', isEn ? 'Bring Your Own Key (BYOK)' : '自备密钥 (BYOK)')}</span>
              </div>
              <div className="text-[10px] text-muted-foreground">{isEn ? 'OpenAI / Gemini / SiliconFlow' : 'OpenAI / Gemini / 硅基'}</div>
            </div>
          </button>

          <button
            onClick={() => handleModeChange('offline')}
            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-2 border ${
              config.mode === 'offline'
                ? 'bg-primary/15 border-primary text-foreground shadow-sm ring-1 ring-primary/40'
                : 'bg-background border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            }`}
            data-testid="tts-mode-offline-btn"
          >
            <Cpu className="w-4 h-4 text-emerald-500 shrink-0" />
            <div className="text-left">
              <div className="font-semibold text-foreground flex items-center gap-1">
                <span>{t('modeOfflineTitle', isEn ? 'Offline Native Speech' : '离线原生')}</span>
                <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  {t('modeOfflineBadge', isEn ? 'No Key / Zero Setup' : '零成本')}
                </span>
              </div>
              <div className="text-[10px] text-muted-foreground">{t('modeOfflineDesc', isEn ? 'Native OS voices read aloud with zero buzzing drones' : 'Web Speech 浏览器发音')}</div>
            </div>
          </button>
        </div>

        {/* Modal Body */}
        <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
          {/* Mode 1: Platform Managed Mode */}
          {config.mode === 'managed' && (
            <div className="space-y-4">
              {/* Guest Guard Notice */}
              {!isAuthenticated && (
                <div className="bg-primary/10 border border-primary/25 rounded-xl p-3.5 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                  <div className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <Sparkles className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-foreground text-xs">
                        {isEn ? 'Sign in to use Managed AI Voiceover' : '登录解锁托管官方 AI 拟真音色'}
                      </h4>
                      <p className="text-muted-foreground text-[11px] leading-relaxed mt-0.5">
                        {isEn
                          ? 'Guest mode supports offline native speech. Sign in to consume workspace AI quota with Gemini voices.'
                          : '访客模式支持离线原生发音。登录后即可使用工作空间配额体验 Gemini 播音级音色。'}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="cyan"
                    size="xs"
                    onClick={() => {
                      const redirect = encodeURIComponent(window.location.pathname + window.location.search);
                      window.history.pushState(null, '', `/login?redirect=${redirect}`);
                      window.dispatchEvent(new PopStateEvent('popstate'));
                    }}
                    className="text-xs h-7 px-2.5 shrink-0"
                  >
                    {isEn ? 'Sign In' : '立即登录'}
                  </Button>
                </div>
              )}

              {/* AI Quota Banner */}
              <AIQuotaBanner
                key={quotaRefreshKey}
                quotaType="AI_TTS_CHARS"
                estimatedUsage={estimatedChars}
                onTopupClick={() => setShowInSituTopup((prev) => !prev)}
              />

              {/* In-situ Topup Drawer */}
              {showInSituTopup && (
                <div className="pt-1 animate-in fade-in duration-200">
                  <InSituAddonPicker
                    workspaceId={effectiveWorkspaceId}
                    quotaType="AI_TTS_CHARS"
                    onSuccess={(delta) => {
                      setShowInSituTopup(false);
                      setQuotaRefreshKey((k) => k + 1);
                      setTestStatus({
                        type: 'success',
                        message: isEn
                          ? `🎉 Successfully recharged ${delta ? delta.toLocaleString() : ''} characters, quota updated!`
                          : `🎉 成功充值 ${delta ? delta.toLocaleString() : ''} 字符，配额已实时更新！`,
                      });
                    }}
                    onCancel={() => setShowInSituTopup(false)}
                  />
                </div>
              )}

              {/* Managed Voice Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  {isEn ? 'Official Multilingual Neural Voices' : '托管官方拟真音色 (多语言母带)'}
                </label>
                <select
                  value={config.managedVoice || 'Puck'}
                  onChange={(e) => {
                    const managedVoice = e.target.value;
                    const updated = { ...config, managedVoice };
                    setConfig(updated);
                    saveStoredTTSConfig(updated);
                  }}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                  data-testid="tts-managed-voice-select"
                >
                  {GEMINI_DEFAULT_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {isEn ? (v.nameEn || v.name) : v.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  {t(
                    'managedVoiceModelDesc',
                    isEn
                      ? 'Powered by official multimodal end-to-end audio models, featuring natural prosody and broadcast-grade fidelity.'
                      : '由官方多模态端到端音频大模型驱动，自然断句与高保真播音级拟真发音。'
                  )}
                </p>
              </div>

              {/* Speed Slider */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('speechSpeed', isEn ? 'Speech Speed' : '语音语速调节')}
                  </span>
                  <span className="text-primary font-mono font-semibold">{config.speed.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={config.speed}
                  onChange={(e) => {
                    const speed = parseFloat(e.target.value);
                    const updated = { ...config, speed };
                    setConfig(updated);
                    saveStoredTTSConfig(updated);
                  }}
                  className="w-full accent-primary cursor-pointer h-1.5 bg-muted rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Mode 2: BYOK Mode */}
          {(config.mode === 'byok' || config.mode === 'cloud') && (
            <div className="space-y-4">
              {/* Presets Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-foreground">
                  {t('presetLabel', isEn ? 'Provider Preset' : '服务商预设 (Preset)')}
                </label>
                <select
                  value={config.preset}
                  onChange={(e) => handlePresetChange(e.target.value as TTSPresetKey)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                  data-testid="tts-preset-select"
                >
                  <option value="openai">{t('presetOpenAI', isEn ? 'Official OpenAI (api.openai.com)' : 'OpenAI 官方')}</option>
                  <option value="siliconflow">{t('presetSiliconFlow', isEn ? 'SiliconFlow (api.siliconflow.cn)' : '硅基流动 (SiliconFlow)')}</option>
                  <option value="gemini">{t('presetGemini', isEn ? 'Google Gemini (Official)' : 'Google Gemini (官方)')}</option>
                  <option value="custom">{t('presetCustom', isEn ? 'Custom Compatible Endpoint' : '自定义 OpenAI 兼容中转')}</option>
                </select>
              </div>

              {/* Base URL */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-medium text-foreground flex items-center gap-1.5">
                    <Globe2 className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('apiEndpointLabel', isEn ? 'API Endpoint / Base URL' : '接口 Endpoint')}
                  </label>
                  <button
                    onClick={handleResetBaseUrl}
                    className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t('resetDefault', isEn ? 'Reset Default' : '重置默认')}
                  </button>
                </div>
                <input
                  type="text"
                  value={config.baseUrl}
                  onChange={(e) => {
                    const baseUrl = e.target.value;
                    const updated = { ...config, baseUrl };
                    setConfig(updated);
                    saveStoredTTSConfig(updated);
                  }}
                  placeholder="https://api.openai.com/v1"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                  data-testid="tts-base-url-input"
                />
              </div>

              {/* API Key */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-medium text-foreground flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('apiKeyLabel', isEn ? 'API Key' : '私有 API Key')}
                  </label>
                  {currentPresetDef.helpUrl && (
                    <a
                      href={currentPresetDef.helpUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-primary hover:underline"
                    >
                      {t('getKeyLink', isEn ? 'Get Key →' : '获取密钥 ↗')}
                    </a>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={config.apiKey}
                    onChange={(e) => {
                      const apiKey = e.target.value;
                      const updated = { ...config, apiKey };
                      setConfig(updated);
                      saveStoredTTSConfig(updated);
                    }}
                    placeholder="sk-..."
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground pr-9 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                    data-testid="tts-api-key-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  🔒 {t('apiKeyStorageNotice', isEn ? 'Your key is securely saved only in your local browser and shared with Vision LLM vault.' : '密钥仅保存在本地浏览器端，与视觉大模型凭据保险库共享。')}
                </p>
              </div>

              {/* Model and Voice */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-foreground">
                    {t('modelLabel', isEn ? 'Model' : '语音模型')}
                  </label>
                  <input
                    type="text"
                    value={config.model}
                    onChange={(e) => {
                      const model = e.target.value;
                      const updated = { ...config, model };
                      setConfig(updated);
                      saveStoredTTSConfig(updated);
                    }}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                    data-testid="tts-model-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-foreground">
                    {t('voiceLabel', isEn ? 'Voice' : '发音人音色')}
                  </label>
                  <select
                    value={config.voice}
                    onChange={(e) => {
                      const voice = e.target.value;
                      const updated = { ...config, voice };
                      setConfig(updated);
                      saveStoredTTSConfig(updated);
                    }}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition"
                    data-testid="tts-voice-select"
                  >
                    {currentPresetDef.voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        {isEn ? (v.nameEn || v.name) : v.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Speed Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('speechSpeed', isEn ? 'Speech Speed' : '语音语速调节')}
                  </span>
                  <span className="text-primary font-mono font-semibold">{config.speed.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={config.speed}
                  onChange={(e) => {
                    const speed = parseFloat(e.target.value);
                    const updated = { ...config, speed };
                    setConfig(updated);
                    saveStoredTTSConfig(updated);
                  }}
                  className="w-full accent-primary cursor-pointer h-1.5 bg-muted rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Mode 3: Offline Mode */}
          {config.mode === 'offline' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-2">
                <div className="font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  {t('offlineEnabledTitle', isEn ? 'Offline Native Speech Mode Enabled' : '纯前端离线合成已就绪')}
                </div>
                <ul className="list-disc list-inside space-y-1 text-foreground/80 text-[11px] leading-relaxed">
                  <li>
                    <strong>{t('offlineBullet1Title', isEn ? 'Natural Voice Narration' : '零费用无需 Key')}</strong>：{t('offlineBullet1Desc', isEn ? 'Native operating system voices (e.g. Mac Ting-Ting/Samantha, Windows Xiaoxiao) read your scene lines.' : '调用系统底层 Web Speech API，完全免联网。')}
                  </li>
                  <li>
                    <strong>{t('offlineBullet2Title', isEn ? 'Eliminated Electronic Drone' : '极速本地处理')}</strong>：{t('offlineBullet2Desc', isEn ? 'Smooth, clean master audio alignment completely eliminates the previous annoying 320Hz sine-wave electronic buzz.' : '毫秒级响应，适合快速过审分幕台词节奏。')}
                  </li>
                  <li>
                    <strong>{t('offlineBullet3Title', isEn ? '100% Offline & Free' : '音质提醒')}</strong>：{t('offlineBullet3Desc', isEn ? 'No API Key required, zero network quota consumed, perfect for quick local rehearsals.' : '离线发音机械感较强；追求商业播音级品质建议使用托管或自备密钥。')}
                  </li>
                </ul>
              </div>

              {/* Speed Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-foreground">
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-muted-foreground" />
                    {t('speechSpeed', isEn ? 'Speech Speed' : '语音语速调节')}
                  </span>
                  <span className="text-primary font-mono font-semibold">{config.speed.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={config.speed}
                  onChange={(e) => {
                    const speed = parseFloat(e.target.value);
                    const updated = { ...config, speed };
                    setConfig(updated);
                    saveStoredTTSConfig(updated);
                  }}
                  className="w-full accent-primary cursor-pointer h-1.5 bg-muted rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Audio Preview & Test Synthesizer */}
          <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-2.5">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium text-foreground flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5 text-primary" />
                {t('previewTestSection', isEn ? 'Preview Voice Quality' : '试听发音音质')}
              </span>
              <button
                type="button"
                onClick={handleTestTTS}
                disabled={isTesting}
                className="text-xs px-2.5 py-1 rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition flex items-center gap-1 font-medium"
                data-testid="tts-test-play-btn"
              >
                {isTesting ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                <span>{isTesting ? t('previewGenerating', '合成中...') : t('testVoiceBtn', isEn ? 'Test Voice' : '测试发音')}</span>
              </button>
            </div>

            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              placeholder={t('previewSamplePlaceholder', isEn ? 'Enter preview sample text...' : '输入试听测试语句...')}
              className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary transition"
            />

            {testStatus.message && (
              <div
                className={`text-[11px] p-2 rounded-lg flex items-center gap-1.5 ${
                  testStatus.type === 'success'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                }`}
              >
                {testStatus.type === 'success' ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{testStatus.message}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between bg-muted/20">
          <Button variant="ghost" size="sm" onClick={onClose} className="text-xs">
            {t('closeBtn', isEn ? 'Cancel' : '取消')}
          </Button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveOnly}
              className="text-xs"
              data-testid="tts-save-only-btn"
            >
              {t('saveConfigBtn', isEn ? 'Save Settings' : '保存配置')}
            </Button>

            {onSynthesizeBatch && (
              <Button
                variant="ai"
                size="sm"
                onClick={handleSaveAndBatchSynthesize}
                disabled={isBatchLoading}
                className="text-xs gap-1.5"
                data-testid="tts-save-and-batch-btn"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isBatchLoading
                    ? t('batchSynthesizing', isEn ? 'Synthesizing...' : '批量合成中...')
                    : t('saveAndBatchBtn', isEn ? 'Save & Synthesize All Scenes' : '保存并生成全分幕配音')}
                </span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
