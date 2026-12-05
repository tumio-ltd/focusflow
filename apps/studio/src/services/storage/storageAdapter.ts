import { isUserAuthenticated } from './index';
import { getActiveWorkspaceId } from '@/api/custom-instance';
import {
  platformAssetsControllerRequestPresignedUpload,
  platformAssetsControllerConfirmUpload,
} from '@/api/generated/platform-assets/platform-assets';
import { parseImageFile, ImageMeta } from '@/utils/imageDecoder';

export interface UploadProgressCallback {
  (progress: number): void; // 0 to 100
}

export interface DirectUploadResult {
  url: string;
  assetId?: string;
  storageKey?: string;
  isCloud: boolean;
  meta: ImageMeta;
}

export class StorageAdapter {
  /**
   * Uploads an image asset using the dual-track architecture:
   * - Unauthenticated Guest: Fallback to local Base64/Blob (IndexedDB/offline friendly)
   * - Authenticated User: Presigned Direct R2 PUT with progress bar, then confirm asset
   * - Network failure on Cloud PUT: Fallback to local Base64
   */
  static async uploadImage(
    file: File,
    options?: {
      onProgress?: UploadProgressCallback;
      projectId?: string;
      workspaceId?: string;
    },
  ): Promise<DirectUploadResult> {
    const isAuth = isUserAuthenticated();
    const workspaceId = options?.workspaceId || getActiveWorkspaceId();

    // 1. If not authenticated or no workspaceId, fallback immediately to local base64/blob
    if (!isAuth || !workspaceId) {
      return this.fallbackToLocal(file, options?.onProgress);
    }

    try {
      options?.onProgress?.(5);

      // 2. Request Presigned Upload URL from API Gateway
      const presign = await platformAssetsControllerRequestPresignedUpload({
        workspaceId,
        type: 'BACKGROUND_IMAGE',
        name: file.name,
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        projectId: options?.projectId,
      });

      options?.onProgress?.(25);

      // 3. Direct Browser PUT to Cloudflare R2 / S3
      await this.directPutWithProgress(
        presign.uploadUrl,
        file,
        (presign as any).headers || { 'Content-Type': file.type || 'image/png' },
        (pct) => {
          // Map 25% -> 85%
          const mapped = Math.round(25 + pct * 0.6);
          options?.onProgress?.(mapped);
        },
      );

      options?.onProgress?.(90);

      // 4. Confirm upload with API Gateway to finalize ledger and record
      const confirmed = await platformAssetsControllerConfirmUpload({
        workspaceId,
        assetId: presign.assetId,
      });

      options?.onProgress?.(100);

      const localMeta = await parseImageFile(file);
      return {
        url: confirmed.publicUrl || presign.publicUrl,
        assetId: presign.assetId,
        storageKey: presign.storageKey,
        isCloud: true,
        meta: {
          ...localMeta,
          url: confirmed.publicUrl || presign.publicUrl,
        },
      };
    } catch (cloudErr) {
      console.warn(
        '[StorageAdapter] Direct R2 upload failed or offline. Falling back to local Base64 cache:',
        cloudErr,
      );
      return this.fallbackToLocal(file, options?.onProgress);
    }
  }

  private static async fallbackToLocal(
    file: File,
    onProgress?: UploadProgressCallback,
  ): Promise<DirectUploadResult> {
    onProgress?.(50);
    const meta = await parseImageFile(file);
    onProgress?.(100);
    return {
      url: meta.url,
      isCloud: false,
      meta,
    };
  }

  private static directPutWithProgress(
    uploadUrl: string,
    file: File,
    headers?: Record<string, string>,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);

      if (headers) {
        Object.entries(headers).forEach(([key, val]) => {
          // Content-Length is forbidden to set via setRequestHeader in browsers
          if (key.toLowerCase() !== 'content-length') {
            try {
              xhr.setRequestHeader(key, val);
            } catch {
              // ignore restricted headers
            }
          }
        });
      } else {
        xhr.setRequestHeader('Content-Type', file.type || 'image/png');
      }

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            const percent = Math.round((evt.loaded / evt.total) * 100);
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`Direct PUT failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during direct storage PUT transfer'));
      xhr.onabort = () => reject(new Error('Direct storage PUT upload aborted'));

      xhr.send(file);
    });
  }
}
