/**
 * TTS Configuration Store and Presets
 * Supports Offline Web Speech, Official OpenAI, SiliconFlow, and custom OpenAI-compatible endpoints.
 * Automatically persists settings in localStorage.
 */

export type TTSMode = 'managed' | 'byok' | 'offline' | 'cloud';

export type TTSPresetKey = 'openai' | 'siliconflow' | 'gemini' | 'custom';

export interface TTSVoiceItem {
  id: string;
  name: string;
  nameEn?: string;
  lang: string;
  description?: string;
}

export interface TTSPresetDefinition {
  name: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  voices: TTSVoiceItem[];
  helpUrl?: string;
}

export interface TTSStoredConfig {
  mode: TTSMode;
  preset: TTSPresetKey;
  baseUrl: string;
  apiKey: string;
  model: string;
  voice: string;
  speed: number;
  managedVoice?: string;
}

import {
  type AIProviderId,
  getProviderCredentials,
  setProviderCredentials,
} from '@/services/ai/aiProviderVault';
import { isUserAuthenticated } from '@/services/storage';

export const TTS_PRESETS: Record<TTSPresetKey, TTSPresetDefinition> = {
  openai: {
    name: 'OpenAI 官方',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'tts-1',
    models: ['tts-1', 'tts-1-hd', 'gpt-4o-mini-tts'],
    voices: [
      { id: 'alloy', name: 'Alloy (自然通用)', nameEn: 'Alloy (Versatile & Natural)', lang: 'multilingual' },
      { id: 'echo', name: 'Echo (沉稳男声)', nameEn: 'Echo (Warm & Steady Male)', lang: 'multilingual' },
      { id: 'fable', name: 'Fable (叙事解说)', nameEn: 'Fable (Expressive Narrative)', lang: 'multilingual' },
      { id: 'onyx', name: 'Onyx (磁性男声)', nameEn: 'Onyx (Deep & Resonant Male)', lang: 'multilingual' },
      { id: 'nova', name: 'Nova (知性女声)', nameEn: 'Nova (Warm & Energetic Female)', lang: 'multilingual' },
      { id: 'shimmer', name: 'Shimmer (明快女声)', nameEn: 'Shimmer (Bright & Clear Female)', lang: 'multilingual' },
    ],
    helpUrl: 'https://platform.openai.com/api-keys',
  },
  siliconflow: {
    name: '硅基流动 (SiliconFlow)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'FunAudioLLM/CosyVoice2-0.5B',
    models: [
      'FunAudioLLM/CosyVoice2-0.5B',
      'fishaudio/fish-speech-1.5',
      'FunAudioLLM/SenseVoiceSmall',
    ],
    voices: [
      { id: 'alex', name: 'Alex (沉稳解说)', nameEn: 'Alex (Steady Narration)', lang: 'zh/en' },
      { id: 'benjamin', name: 'Benjamin (质感男声)', nameEn: 'Benjamin (Textured Male)', lang: 'zh/en' },
      { id: 'claire', name: 'Claire (知性女声)', nameEn: 'Claire (Gentle & Wise Female)', lang: 'zh/en' },
      { id: 'david', name: 'David (标准男声)', nameEn: 'David (Standard Male)', lang: 'zh/en' },
    ],
    helpUrl: 'https://cloud.siliconflow.cn/account/ak',
  },
  gemini: {
    name: 'Google Gemini (官方)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.1-flash-tts-preview',
    models: [
      'gemini-3.1-flash-tts-preview',
      'gemini-3.8-live',
      'gemini-2.5-flash-preview-tts',
      'gemini-2.5-pro-preview-tts',
      'gemini-2.0-flash',
    ],
    voices: [
      { id: 'Puck', name: 'Puck (活力自然男声)', nameEn: 'Puck (Energetic Natural Male)', lang: 'multilingual' },
      { id: 'Charon', name: 'Charon (沉稳厚重男声)', nameEn: 'Charon (Deep & Steady Male)', lang: 'multilingual' },
      { id: 'Kore', name: 'Kore (知性温婉女声)', nameEn: 'Kore (Gentle & Wise Female)', lang: 'multilingual' },
      { id: 'Fenrir', name: 'Fenrir (清爽磁性男声)', nameEn: 'Fenrir (Crisp & Magnetic Male)', lang: 'multilingual' },
      { id: 'Aoede', name: 'Aoede (典雅叙事女声)', nameEn: 'Aoede (Elegant Narrative Female)', lang: 'multilingual' },
    ],
    helpUrl: 'https://ai.google.dev/gemini-api/docs/speech-generation',
  },
  custom: {
    name: '自定义兼容接口 (OneAPI / LocalAI / 私有中转)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'tts-1',
    models: ['tts-1', 'tts-1-hd', 'gpt-4o-mini-tts'],
    voices: [
      { id: 'alloy', name: 'Alloy', lang: 'multilingual' },
      { id: 'echo', name: 'Echo', lang: 'multilingual' },
      { id: 'fable', name: 'Fable', lang: 'multilingual' },
      { id: 'onyx', name: 'Onyx', lang: 'multilingual' },
      { id: 'nova', name: 'Nova', lang: 'multilingual' },
      { id: 'shimmer', name: 'Shimmer', lang: 'multilingual' },
    ],
  },
};

const STORAGE_KEY = 'focusflow_tts_settings';

export const DEFAULT_TTS_CONFIG: TTSStoredConfig = {
  mode: 'offline',
  preset: 'openai',
  baseUrl: TTS_PRESETS.openai.baseUrl,
  apiKey: '',
  model: TTS_PRESETS.openai.defaultModel,
  voice: 'alloy',
  speed: 1.0,
  managedVoice: 'Puck',
};

let memoryTTSConfig: TTSStoredConfig = { ...DEFAULT_TTS_CONFIG };

export function getStoredTTSConfig(): TTSStoredConfig {
  const isAuth = isUserAuthenticated();

  if (typeof window === 'undefined' || !window.localStorage) {
    const config = { ...memoryTTSConfig };
    if (!config.apiKey.trim()) {
      const vaultCreds = getProviderCredentials(config.preset as AIProviderId);
      if (vaultCreds.apiKey.trim()) {
        config.apiKey = vaultCreds.apiKey;
      }
    }
    if (isAuth && (!config.mode || config.mode === 'offline')) {
      config.mode = 'managed';
    } else if (!isAuth && config.mode === 'managed') {
      config.mode = config.apiKey ? 'byok' : 'offline';
    }
    return config;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;

    // Smart default: if no saved config in localStorage, authenticated users default to 'managed'
    const defaultMode: TTSMode = isAuth ? 'managed' : 'offline';

    const config: TTSStoredConfig = {
      ...DEFAULT_TTS_CONFIG,
      mode: defaultMode,
      ...(parsed || {}),
    };

    // Ensure managedVoice is set
    if (!config.managedVoice) {
      config.managedVoice = 'Puck';
    }

    // Check shared aiProviderVault if apiKey is empty
    if (!config.apiKey.trim()) {
      const vaultCreds = getProviderCredentials(config.preset as AIProviderId);
      if (vaultCreds.apiKey.trim()) {
        config.apiKey = vaultCreds.apiKey;
      }
    }

    // Migration logic for legacy 'cloud' mode or state transitions
    if (parsed) {
      if (config.mode === 'cloud') {
        if (config.apiKey.trim()) {
          config.mode = 'byok';
        } else if (isAuth) {
          config.mode = 'managed';
        } else {
          config.mode = 'offline';
        }
      } else if (config.mode === 'managed' && !isAuth) {
        // Safe runtime downgrade if user logged out
        config.mode = config.apiKey.trim() ? 'byok' : 'offline';
      }
    }

    // 自动清洗与自愈：若保存的模型属于不具备音频合成能力的通用文本 Flash/Lite 模型，自动迁移至有效音频模型
    if (config.preset === 'gemini') {
      const geminiDef = TTS_PRESETS.gemini;
      const isKnownTTS = geminiDef.models.includes(config.model);
      if (!isKnownTTS && (config.model.includes('flash-lite') || (!config.model.includes('tts') && !config.model.includes('2.0-flash')))) {
        config.model = geminiDef.defaultModel;
      }
    }

    return config;
  } catch (e) {
    console.warn('Failed to read TTS config from localStorage:', e);
    return {
      ...DEFAULT_TTS_CONFIG,
      mode: isAuth ? 'managed' : 'offline',
    };
  }
}

export function saveStoredTTSConfig(config: Partial<TTSStoredConfig>): TTSStoredConfig {
  const current = getStoredTTSConfig();
  const next: TTSStoredConfig = {
    ...current,
    ...config,
  };

  memoryTTSConfig = { ...next };

  // Sync updated credentials to the shared aiProviderVault
  if (next.apiKey.trim() || next.baseUrl.trim()) {
    setProviderCredentials(next.preset as AIProviderId, {
      apiKey: next.apiKey,
      baseUrl: next.baseUrl,
    });
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('Failed to save TTS config to localStorage:', e);
    }
  }

  return next;
}

