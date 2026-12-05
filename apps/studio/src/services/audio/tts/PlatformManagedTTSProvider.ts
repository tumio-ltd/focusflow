/**
 * FocusFlow Platform Managed TTS Provider
 * Calls official backend /api/platform/ai/tts/synthesize with tenant workspace quota attribution.
 */

import type { ITTSProvider, TTSVoiceOption, TTSResult } from './ttsProvider';
import { GEMINI_DEFAULT_VOICES } from './GeminiTTSProvider';
import { AXIOS_INSTANCE, getActiveWorkspaceId } from '@/api/custom-instance';

export class TtsQuotaExhaustedError extends Error {
  readonly code = 'TTS_QUOTA_EXHAUSTED';
  readonly statusCode = 402;

  constructor(message = '云端 AI 语音字符配额已耗尽，请加购字符加油包') {
    super(message);
    this.name = 'TtsQuotaExhaustedError';
  }
}

export interface PlatformManagedTTSOptions {
  voiceId?: string;
  speed?: number;
}

export class PlatformManagedTTSProvider implements ITTSProvider {
  readonly name = 'FocusFlow Cloud Managed TTS';
  private defaultVoice: string;
  private defaultSpeed: number;

  constructor(options?: PlatformManagedTTSOptions) {
    this.defaultVoice = options?.voiceId || 'Puck';
    this.defaultSpeed = options?.speed ?? 1.0;
  }

  async getVoices(): Promise<TTSVoiceOption[]> {
    return GEMINI_DEFAULT_VOICES;
  }

  async synthesize(text: string, voiceId?: string, speed?: number): Promise<TTSResult> {
    const trimmed = (text || '').trim();
    if (!trimmed) {
      throw new Error('TTS text cannot be empty');
    }

    const workspaceId = getActiveWorkspaceId() || 'tumio-dev';
    const effectiveVoice = voiceId || this.defaultVoice;
    const effectiveSpeed = speed ?? this.defaultSpeed;

    try {
      const response = await AXIOS_INSTANCE.post('/api/platform/ai/tts/synthesize', {
        workspaceId,
        text: trimmed,
        voice: effectiveVoice,
        speed: effectiveSpeed,
        format: 'wav',
      });

      const data = response.data;
      if (!data?.audioBase64) {
        throw new Error('No audioBase64 returned from managed TTS service');
      }

      // Detect MIME type accurately from returned format or header bytes
      let mimeType = 'audio/wav';
      if (
        data.format === 'mp3' ||
        (!data.audioBase64.startsWith('UklGR') &&
          (data.audioBase64.startsWith('//') || data.audioBase64.startsWith('SUQ')))
      ) {
        mimeType = 'audio/mp3';
      } else {
        mimeType = 'audio/wav';
      }

      // Convert Base64 to Blob
      const audioBlob = this.base64ToBlob(data.audioBase64, mimeType);

      // Accurately decode duration via Web Audio API
      const durationMs = await this.decodeAudioDuration(audioBlob, trimmed.length);

      return {
        audioBlob,
        durationMs,
      };
    } catch (err: any) {
      const status = err.response?.status;
      const respData = err.response?.data;

      if (status === 402 || respData?.code === 'TTS_QUOTA_EXHAUSTED' || respData?.error === 'Payment Required') {
        throw new TtsQuotaExhaustedError(
          respData?.message || '云端 AI 语音字符配额已耗尽，请加购字符加油包',
        );
      }

      throw new Error(respData?.message || err.message || 'Managed TTS synthesis failed');
    }
  }

  private base64ToBlob(base64: string, mimeType = 'audio/mp3'): Blob {
    const byteChars = atob(base64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    return new Blob([byteArray], { type: mimeType });
  }

  private async decodeAudioDuration(audioBlob: Blob, textLength: number): Promise<number> {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        return Math.max(1000, Math.round((textLength / 4) * 1000));
      }
      const ctx = new AudioCtx();
      try {
        const arrayBuffer = await audioBlob.slice(0).arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        return Math.round(decoded.duration * 1000);
      } finally {
        ctx.close().catch(() => {});
      }
    } catch {
      return Math.max(1000, Math.round((textLength / 4) * 1000));
    }
  }
}
