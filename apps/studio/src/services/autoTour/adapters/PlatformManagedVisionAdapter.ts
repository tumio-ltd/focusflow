/**
 * FocusFlow Platform Managed Vision LLM Adapter
 * Calls backend /api/platform/ai/chat/completions with tenant workspace quota attribution.
 */

import {
  type IVisionLLMProvider,
  type VisionLLMRequest,
  type VisionLLMResponse,
} from './IVisionLLMProvider';
import {
  buildVisionDirectorSystemPrompt,
  buildVisionUserPrompt,
} from '../visionPromptTemplates';
import { sanitizeVisionLLMOutput } from '../dslSanitizer';
import { AXIOS_INSTANCE, getActiveWorkspaceId } from '@/api/custom-instance';

export class CreditsQuotaExhaustedError extends Error {
  readonly code = 'CREDITS_QUOTA_EXHAUSTED';
  readonly statusCode = 402;

  constructor(message = '云端 AI 算力点已耗尽，请加购算力加油包') {
    super(message);
    this.name = 'CreditsQuotaExhaustedError';
  }
}

export interface PlatformManagedVisionOptions {
  model?: string;
}

export class PlatformManagedVisionAdapter implements IVisionLLMProvider {
  readonly providerId = 'gemini' as const;
  readonly baseUrl = '/api/platform/ai/chat/completions';
  readonly model: string;

  constructor(options?: PlatformManagedVisionOptions) {
    this.model = options?.model || 'gemini-3.8-flash';
  }

  async analyzeArchitectureDiagram(req: VisionLLMRequest): Promise<VisionLLMResponse> {
    const workspaceId = getActiveWorkspaceId() || 'tumio-dev';

    const systemPrompt = buildVisionDirectorSystemPrompt({
      viewportWidth: req.imageMeta.width,
      viewportHeight: req.imageMeta.height,
      language: req.language,
    });

    const userPrompt = buildVisionUserPrompt(req.language);

    const provider = this.model.includes('gpt') ? 'OPENAI' : undefined;
    try {
      const response = await AXIOS_INSTANCE.post('/api/platform/ai/chat/completions', {
        workspaceId,
        provider,
        model: this.model,
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: userPrompt,
          },
        ],
        temperature: req.temperature ?? 0.2,
        maxTokens: req.maxTokens ?? 4096,
        imageDataUrl: req.imageMeta.base64DataUrl,
        taskType: 'VISION_AUTO_TOUR',
      });

      const data = response.data;
      const rawText = data?.message?.content;
      if (!rawText) {
        throw new Error('FocusFlow Cloud AI returned an empty completion content');
      }

      const sanitizedResult = sanitizeVisionLLMOutput(
        rawText,
        req.imageMeta.width,
        req.imageMeta.height,
        req.language
      );

      return {
        result: sanitizedResult,
        usage: {
          totalTokens: data.creditsUsed ? data.creditsUsed * 100 : undefined,
        },
        rawText,
      };
    } catch (err: any) {
      const status = err.response?.status;
      const respData = err.response?.data;

      if (
        status === 402 ||
        respData?.code === 'CREDITS_QUOTA_EXHAUSTED' ||
        respData?.error === 'Payment Required' ||
        (typeof respData?.message === 'string' && respData.message.includes('Insufficient AI Compute Credits'))
      ) {
        throw new CreditsQuotaExhaustedError(
          respData?.message || '云端 AI 算力点已耗尽，请加购算力加油包'
        );
      }

      throw new Error(respData?.message || err.message || 'Managed Vision analysis failed');
    }
  }

  /**
   * Quick non-billing connectivity ping test via PING_TEST taskType
   */
  async ping(): Promise<boolean> {
    const workspaceId = getActiveWorkspaceId() || 'tumio-dev';
    const provider = this.model.includes('gpt') ? 'OPENAI' : undefined;
    try {
      const response = await AXIOS_INSTANCE.post('/api/platform/ai/chat/completions', {
        workspaceId,
        provider,
        model: this.model,
        messages: [
          {
            role: 'user',
            content: 'PING',
          },
        ],
        taskType: 'PING_TEST',
      });

      return response.data?.message?.content === 'PONG';
    } catch (err) {
      console.warn('[PlatformManagedVisionAdapter] Ping failed:', err);
      return false;
    }
  }
}
