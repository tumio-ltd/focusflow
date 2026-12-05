import type { FocusFlowDSL } from '@focusflow/dsl';
import {
  focusflowProjectsControllerCreateProject0,
  focusflowProjectsControllerDeleteProject0,
  focusflowProjectsControllerDuplicateProject0,
  focusflowProjectsControllerGetProject0,
  focusflowProjectsControllerListProjects0,
  focusflowProjectsControllerUpdateProject0,
} from '@/api/generated/focusflow-projects/focusflow-projects';
import type { ProjectResponseDto } from '@/api/model';
import { getActiveWorkspaceId } from '@/api/custom-instance';
import type {
  IProjectRepository,
  ProjectMetaIndex,
  ProjectRecord,
} from './project-repository.interface';
import { IndexedDbStorageAdapter } from './indexeddb-storage-adapter';
import { materializeDslBlobs } from './cloud-sync';

/**
 * Mode-B Cloud REST Storage Adapter communicating with NestJS API using Orval React-Query / Axios SDK
 */
export class CloudRestStorageAdapter implements IProjectRepository {
  readonly storageType = 'cloud' as const;

  async listProjects(): Promise<ProjectMetaIndex[]> {
    try {
      const workspaceId = getActiveWorkspaceId() || undefined;
      const response = await focusflowProjectsControllerListProjects0({
        workspaceId,
        limit: 100,
      });

      return (response.projects || []).map((item: ProjectResponseDto) => {
        const dsl = (item.dslJson || {}) as unknown as Partial<FocusFlowDSL>;
        return {
          id: item.id,
          title: item.title,
          createdAt: new Date(item.createdAt).getTime(),
          updatedAt: new Date(item.updatedAt).getTime(),
          sceneCount: dsl.scenes?.length || 0,
          thumbnail: item.bgImageUrl || undefined,
          isCloud: true,
          slug: item.slug,
          workspaceId: item.workspaceId,
          versionNo: item.versionNo,
        };
      });
    } catch (err) {
      console.error('[CloudRestStorageAdapter] Failed to list cloud projects:', err);
      throw err;
    }
  }

  async loadProject(id: string): Promise<ProjectRecord | null> {
    // Mode-A draft IDs (format 'proj_...') only exist locally in IndexedDB, never on cloud REST backend
    if (!id || id.startsWith('proj_') || id === 'local') {
      return null;
    }

    try {
      const project = await focusflowProjectsControllerGetProject0(id);
      if (!project) return null;

      const dsl = (project.dslJson || {}) as unknown as FocusFlowDSL;

      // 🌟 Re-hydrate binary assets (imageBlob, audioBlob, sceneAudioBlobs) from local IndexedDB cache if present
      let localCached: ProjectRecord | null = null;
      try {
        const localRepo = new IndexedDbStorageAdapter();
        localCached = await localRepo.loadProject(project.id);
      } catch {
        // Ignore cache lookup error
      }

      return {
        id: project.id,
        title: project.title,
        createdAt: new Date(project.createdAt).getTime(),
        updatedAt: new Date(project.updatedAt).getTime(),
        sceneCount: dsl.scenes?.length || 0,
        thumbnail: project.bgImageUrl || undefined,
        isCloud: true,
        slug: project.slug,
        workspaceId: project.workspaceId,
        versionNo: project.versionNo,
        dsl,
        imageBlob: localCached?.imageBlob,
        audioBlob: localCached?.audioBlob,
        sceneAudioBlobs: localCached?.sceneAudioBlobs,
      };
    } catch (err: any) {
      if (err?.response?.status === 404) {
        return null;
      }
      console.error(`[CloudRestStorageAdapter] Failed to load cloud project ${id}:`, err);
      return null;
    }
  }

  async saveProject(record: ProjectRecord): Promise<void> {
    try {
      // 🌟 Safety Circuit Breaker: Do NOT send unmaterialized local drafts to the cloud!
      if (!record.id || record.id === '__local_draft__' || record.id.startsWith('draft_')) {
        console.warn('[CloudRestStorageAdapter] Refusing to persist unmaterialized draft to cloud API. Materialize explicitly.');
        try {
          const localRepo = new IndexedDbStorageAdapter();
          await localRepo.saveProject(record);
        } catch (cacheErr) {
          console.warn('[CloudRestStorageAdapter] Failed to cache draft to IndexedDB:', cacheErr);
        }
        return;
      }

      // If project has a local draft ID format ('proj_...'), create it on the cloud first
      const isLocalDraftId = record.id.startsWith('proj_');
      const workspaceId = record.workspaceId || getActiveWorkspaceId() || undefined;

      // 🌟 Materialize ephemeral in-memory blobs (audio narration, backdrop) to S3/R2 before cloud persistence
      if (workspaceId && record.dsl) {
        try {
          const { dsl: materializedDsl, hasMaterialized } = await materializeDslBlobs(
            record.dsl,
            workspaceId,
            record.id,
          );
          if (hasMaterialized) {
            record.dsl = materializedDsl;
          }
        } catch (matErr) {
          console.warn('[CloudRestStorageAdapter] Background blob materialization warning:', matErr);
        }
      }

      if (!isLocalDraftId) {
        try {
          const updated = await focusflowProjectsControllerUpdateProject0(record.id, {
            title: record.title,
            dslJson: record.dsl as unknown as Record<string, unknown>,
          });
          record.updatedAt = new Date(updated.updatedAt).getTime();
          record.versionNo = updated.versionNo;
          record.isCloud = true;

          // 🌟 Persist binary assets to local IndexedDB shadow cache so refreshing browser never loses Blobs
          try {
            const localRepo = new IndexedDbStorageAdapter();
            await localRepo.saveProject(record);
          } catch (cacheErr) {
            console.warn('[CloudRestStorageAdapter] Failed to cache binary assets to IndexedDB:', cacheErr);
          }
          return;
        } catch (err: any) {
          // If not found on cloud, fall through to create
          if (err?.response?.status !== 404) {
            throw err;
          }
        }
      }

      // Create new project on cloud
      const created = await focusflowProjectsControllerCreateProject0({
        title: record.title,
        workspaceId,
        dslJson: record.dsl as unknown as Record<string, unknown>,
      });

      record.id = created.id;
      record.title = created.title;
      record.slug = created.slug;
      record.workspaceId = created.workspaceId;
      record.versionNo = created.versionNo;
      record.createdAt = new Date(created.createdAt).getTime();
      record.updatedAt = new Date(created.updatedAt).getTime();
      record.isCloud = true;

      // 🌟 Persist binary assets to local IndexedDB shadow cache under the new cloud ID
      try {
        const localRepo = new IndexedDbStorageAdapter();
        await localRepo.saveProject(record);
      } catch (cacheErr) {
        console.warn('[CloudRestStorageAdapter] Failed to cache binary assets to IndexedDB:', cacheErr);
      }
    } catch (err) {
      console.error('[CloudRestStorageAdapter] Failed to save cloud project:', err);
      throw err;
    }
  }

  async deleteProject(id: string): Promise<void> {
    try {
      await focusflowProjectsControllerDeleteProject0(id);
    } catch (err) {
      console.error(`[CloudRestStorageAdapter] Failed to delete cloud project ${id}:`, err);
      throw err;
    }
  }

  async duplicateProject(id: string): Promise<string> {
    try {
      const existing = await this.loadProject(id);
      const title = existing ? `${existing.title} (副本)` : undefined;

      const duplicated = await focusflowProjectsControllerDuplicateProject0(id, {
        title,
      });

      return duplicated.id;
    } catch (err) {
      console.error(`[CloudRestStorageAdapter] Failed to duplicate cloud project ${id}:`, err);
      throw err;
    }
  }

  async renameProject(id: string, newTitle: string): Promise<void> {
    try {
      await focusflowProjectsControllerUpdateProject0(id, {
        title: newTitle,
      });
    } catch (err) {
      console.error(`[CloudRestStorageAdapter] Failed to rename cloud project ${id}:`, err);
      throw err;
    }
  }
}
