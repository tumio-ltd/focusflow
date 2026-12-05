import axios from 'axios';
import type { FocusFlowDSL } from '@focusflow/dsl';
import {
  platformAssetsControllerConfirmUpload,
  platformAssetsControllerRequestPresignedUpload,
} from '@/api/generated/platform-assets/platform-assets';
import { RequestPresignedUploadDtoType } from '@/api/model/requestPresignedUploadDtoType';
import { getActiveWorkspaceId } from '@/api/custom-instance';
import { IndexedDbStorageAdapter } from './indexeddb-storage-adapter';
import { CloudRestStorageAdapter } from './cloud-rest-storage-adapter';
import type { ProjectRecord } from './project-repository.interface';

/**
 * Uploads a local Blob to cloud object storage using presigned URL workflow
 */
export async function uploadBlobToCloud(
  blob: Blob,
  filename: string,
  type: RequestPresignedUploadDtoType,
  workspaceId: string,
  projectId?: string,
): Promise<string> {
  const mimeType = blob.type || (type === RequestPresignedUploadDtoType.BACKGROUND_IMAGE ? 'image/png' : 'audio/webm');
  const sizeBytes = blob.size;

  // 1. Request presigned upload URL from Platform Assets API
  const presigned = await platformAssetsControllerRequestPresignedUpload({
    workspaceId,
    name: filename,
    mimeType,
    sizeBytes,
    type,
    projectId,
  });

  // 2. Direct binary transfer to S3 / Object Storage (bypassing main API)
  await axios.put(presigned.uploadUrl, blob, {
    headers: {
      'Content-Type': mimeType,
    },
    // Prevent default interceptors from adding Authorization header to third-party S3 URL
    transformRequest: [(data) => data],
  });

  // 3. Confirm asset upload with platform
  const confirmed = await platformAssetsControllerConfirmUpload({
    workspaceId,
    assetId: presigned.assetId,
  });

  return confirmed.publicUrl || presigned.publicUrl;
}

/**
 * Scans a DSL object for any ephemeral in-memory `blob:` URLs (background image, main audio tracks, scene voiceovers),
 * uploads their binary payloads to cloud S3/R2 storage via presigned URLs, and substitutes the `blob:` URLs with
 * permanent HTTPS S3/CDN URLs.
 * 
 * Returns { dsl: FocusFlowDSL, hasMaterialized: boolean }.
 */
export async function materializeDslBlobs(
  dsl: FocusFlowDSL,
  workspaceId: string,
  projectId?: string,
): Promise<{ dsl: FocusFlowDSL; hasMaterialized: boolean }> {
  let hasMaterialized = false;
  if (!dsl) return { dsl, hasMaterialized: false };

  // Deep copy DSL to prevent unexpected side effects on the caller
  const updatedDsl: FocusFlowDSL = JSON.parse(JSON.stringify(dsl));

  // 1. Materialize background image if it is a blob:
  const assetUrl = updatedDsl.asset?.url;
  if (assetUrl?.startsWith('blob:')) {
    try {
      const resp = await fetch(assetUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        const cloudImageUrl = await uploadBlobToCloud(
          blob,
          'backdrop-architecture.png',
          RequestPresignedUploadDtoType.BACKGROUND_IMAGE,
          workspaceId,
          projectId,
        );
        if (updatedDsl.asset) {
          updatedDsl.asset.url = cloudImageUrl;
          hasMaterialized = true;
        }
      }
    } catch (err) {
      console.warn('[CloudSync] Failed to materialize background image blob:', err);
    }
  }

  // 2. Materialize main audio tracks (all tracks in audio.tracks that start with blob:)
  if (updatedDsl.audio?.tracks && Array.isArray(updatedDsl.audio.tracks)) {
    for (let i = 0; i < updatedDsl.audio.tracks.length; i++) {
      const track = updatedDsl.audio.tracks[i];
      if (track.url?.startsWith('blob:')) {
        try {
          const resp = await fetch(track.url);
          if (resp.ok) {
            const blob = await resp.blob();
            const ext = blob.type.includes('wav') ? 'wav' : blob.type.includes('mp3') ? 'mp3' : 'webm';
            const cloudAudioUrl = await uploadBlobToCloud(
              blob,
              `track-${track.id || i}.${ext}`,
              RequestPresignedUploadDtoType.VOICEOVER_AUDIO,
              workspaceId,
              projectId,
            );
            track.url = cloudAudioUrl;
            hasMaterialized = true;
          }
        } catch (err) {
          console.warn(`[CloudSync] Failed to materialize audio track ${track.id || i}:`, err);
        }
      }
    }
  }

  // 3. Materialize scene voiceovers
  if (updatedDsl.scenes && Array.isArray(updatedDsl.scenes)) {
    for (const scene of updatedDsl.scenes) {
      const sceneAudioUrl = scene.voiceoverAudio?.url;
      if (sceneAudioUrl?.startsWith('blob:')) {
        try {
          const resp = await fetch(sceneAudioUrl);
          if (resp.ok) {
            const blob = await resp.blob();
            const ext = blob.type.includes('wav') ? 'wav' : blob.type.includes('mp3') ? 'mp3' : 'webm';
            const cloudSceneAudioUrl = await uploadBlobToCloud(
              blob,
              `scene-${scene.id}-voiceover.${ext}`,
              RequestPresignedUploadDtoType.VOICEOVER_AUDIO,
              workspaceId,
              projectId,
            );
            if (scene.voiceoverAudio) {
              scene.voiceoverAudio.url = cloudSceneAudioUrl;
              hasMaterialized = true;
            }
          }
        } catch (err) {
          console.warn(`[CloudSync] Failed to materialize scene ${scene.id} audio blob:`, err);
        }
      }
    }
  }

  return { dsl: updatedDsl, hasMaterialized };
}

/**
 * WBS 8.4.3: Promotes a local Mode-A offline draft in IndexedDB to a fully cloud-hosted Mode-B Project
 * - Direct cloud upload of background image blob
 * - Direct cloud upload of audio narration blobs
 * - Replaces blob: URLs in DSL with permanent CDN/S3 URLs
 * - Persists structured DSL to cloud REST API
 */
export async function promoteLocalProjectToCloud(
  localProjectId: string,
  customWorkspaceId?: string,
): Promise<ProjectRecord> {
  const localAdapter = new IndexedDbStorageAdapter();
  const cloudAdapter = new CloudRestStorageAdapter();

  const record = await localAdapter.loadProject(localProjectId);
  if (!record) {
    throw new Error(`Local project with ID ${localProjectId} not found in IndexedDB`);
  }

  const workspaceId = customWorkspaceId || getActiveWorkspaceId();
  if (!workspaceId) {
    throw new Error('Active workspace context is required to promote project to cloud');
  }

  // 1. Explicit local binary blobs upload if present
  if (record.imageBlob && record.dsl.asset) {
    const cloudImageUrl = await uploadBlobToCloud(
      record.imageBlob,
      'backdrop-architecture.png',
      RequestPresignedUploadDtoType.BACKGROUND_IMAGE,
      workspaceId,
      record.id,
    );
    record.dsl.asset.url = cloudImageUrl;
    record.imageBlob = undefined;
  }

  if (record.audioBlob && record.dsl.audio?.tracks?.[0]) {
    const cloudAudioUrl = await uploadBlobToCloud(
      record.audioBlob,
      'main-narration.webm',
      RequestPresignedUploadDtoType.VOICEOVER_AUDIO,
      workspaceId,
      record.id,
    );
    record.dsl.audio.tracks[0].url = cloudAudioUrl;
    record.audioBlob = undefined;
  }

  if (record.sceneAudioBlobs && record.dsl.scenes) {
    for (const scene of record.dsl.scenes) {
      const sceneBlob = record.sceneAudioBlobs[scene.id];
      if (sceneBlob && scene.voiceoverAudio) {
        const cloudSceneAudioUrl = await uploadBlobToCloud(
          sceneBlob,
          `scene-${scene.id}-voiceover.webm`,
          RequestPresignedUploadDtoType.VOICEOVER_AUDIO,
          workspaceId,
          record.id,
        );
        scene.voiceoverAudio.url = cloudSceneAudioUrl;
      }
    }
    record.sceneAudioBlobs = undefined;
  }

  // 2. Materialize any remaining in-memory blob: URLs
  const { dsl: finalizedDsl } = await materializeDslBlobs(record.dsl, workspaceId, record.id);
  record.dsl = finalizedDsl;

  // 3. Save to Cloud API
  record.workspaceId = workspaceId;
  await cloudAdapter.saveProject(record);

  return record;
}
