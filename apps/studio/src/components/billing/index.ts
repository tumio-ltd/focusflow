export interface SubscriptionModalProps {
  isOpen?: boolean;
  workspaceId?: string;
  onClose?: () => void;
  onSuccess?: () => void;
}

export function SubscriptionModal(_props: SubscriptionModalProps) {
  return null;
}

export type InSituQuotaType = 'RENDER_4K_MINUTES' | 'AI_TTS_CHARS' | 'COMPUTE_CREDITS';

export interface InSituAddonPickerProps {
  workspaceId?: string;
  projectId?: string;
  quotaType?: InSituQuotaType;
  onSuccess?: (grantedDelta?: number) => void;
  onCancel?: () => void;
}

export function InSituAddonPicker(_props: InSituAddonPickerProps) {
  return null;
}

export interface AIQuotaBannerProps {
  quotaType: 'AI_TTS_CHARS' | 'COMPUTE_CREDITS';
  estimatedUsage?: number;
  onTopupClick?: () => void;
  className?: string;
}

export function AIQuotaBanner(_props: AIQuotaBannerProps) {
  return null;
}
