import { z } from 'zod';
import { ProjectStore } from '../state/projectStore.js';
import {
  CreateProjectSchema,
  InspectProjectSchema,
  SetVariantSchema
} from '../schemas/toolSchemas.js';

export function handleCreateProject(
  store: ProjectStore,
  params: z.infer<typeof CreateProjectSchema>
) {
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  const projectId = `proj-${timestamp}-${randomSuffix}`;

  const resolvedMotionProfile = params.motionProfile ?? 'smooth';
  const resolvedBackdrop =
    params.backdrop ??
    (resolvedMotionProfile === 'smooth' || resolvedMotionProfile === 'cinematic' ? 'obsidian' : 'none');

  const initialDsl: Record<string, any> = {
    meta: {
      title: params.title,
      description: params.description || '',
      viewport: {
        width: params.viewportWidth,
        height: params.viewportHeight
      },
      theme: {
        mode: params.theme,
        primaryColor: '#38bdf8',
        bg: params.theme === 'light' ? '#ffffff' : '#0a0e17'
      },
      motionProfile: resolvedMotionProfile,
      backdrop: resolvedBackdrop,
      ...(params.cinematic3D !== undefined ? { cinematic3D: params.cinematic3D } : {})
    },
    asset: {
      url: params.imageUrl,
      width: params.viewportWidth,
      height: params.viewportHeight
    },
    elements: {
      boxes: [],
      paths: [],
      dots: [],
      images: []
    },
    scenes: [
      {
        id: 'scene-0',
        title: '全局总览',
        camera: {
          x: 0,
          y: 0,
          zoom: 1.0,
          duration: 1.2
        },
        activeElements: {
          boxes: [],
          paths: [],
          dots: [],
          images: [],
          callouts: []
        }
      }
    ]
  };

  const { dir, configPath } = store.initProject(projectId, initialDsl);

  return {
    projectId,
    projectPath: dir,
    projectDir: dir, // Backward-compatible ergonomic alias
    configPath,
    meta: initialDsl.meta,
    asset: initialDsl.asset,
    scenesCount: 1,
    defaultScene: initialDsl.scenes[0]
  };
}

/**
 * Upserts a dual-state simulation variant into dsl.meta.variants and optionally binds it
 * globally or to specific scene indices.
 */
export function handleSetVariant(
  store: ProjectStore,
  params: z.infer<typeof SetVariantSchema>
) {
  const dsl = store.loadDsl(params.projectId);
  if (!dsl.meta) dsl.meta = {};

  const boxes = dsl.elements?.boxes || [];
  const dots = dsl.elements?.dots || [];
  const images = dsl.elements?.images || [];
  const paths = dsl.elements?.paths || [];

  const knownElementIds = new Set<string>([
    ...boxes.map((b: any) => b.id),
    ...dots.map((d: any) => d.id),
    ...images.map((i: any) => i.id)
  ]);
  const knownPathIds = new Set<string>(paths.map((p: any) => p.id));

  for (const ov of params.elementOverrides) {
    if (!knownElementIds.has(ov.elementId)) {
      throw new Error(
        `Referential Integrity Error: elementOverrides elementId "${ov.elementId}" does not exist in elements.`
      );
    }
  }
  for (const ov of params.pathOverrides) {
    if (!knownPathIds.has(ov.pathId)) {
      throw new Error(
        `Referential Integrity Error: pathOverrides pathId "${ov.pathId}" does not exist in elements.paths.`
      );
    }
  }

  const boundScenes: number[] = [];
  if (params.sceneIndices) {
    const scenesCount = Array.isArray(dsl.scenes) ? dsl.scenes.length : 0;
    for (const idx of params.sceneIndices) {
      if (idx < 0 || idx >= scenesCount) {
        throw new Error(
          `Scene index ${idx} is out of bounds (scenes available: 0 ~ ${Math.max(0, scenesCount - 1)}).`
        );
      }
    }
    for (const idx of params.sceneIndices) {
      dsl.scenes[idx].variantId = params.id;
      boundScenes.push(idx);
    }
  }

  if (!Array.isArray(dsl.meta.variants)) {
    dsl.meta.variants = [];
  }

  const variantObj = {
    id: params.id,
    name: params.name,
    ...(params.preset ? { preset: params.preset } : {}),
    elementOverrides: params.elementOverrides,
    pathOverrides: params.pathOverrides
  };

  const existingIdx = dsl.meta.variants.findIndex((v: any) => v.id === params.id);
  if (existingIdx >= 0) {
    dsl.meta.variants[existingIdx] = variantObj;
  } else {
    dsl.meta.variants.push(variantObj);
  }

  if (params.activateGlobally) {
    dsl.meta.activeVariantId = params.id;
  }

  store.saveDsl(params.projectId, dsl);

  return {
    success: true,
    projectId: params.projectId,
    variantId: params.id,
    name: params.name,
    preset: params.preset || null,
    elementOverridesCount: params.elementOverrides.length,
    pathOverridesCount: params.pathOverrides.length,
    activeVariantId: dsl.meta.activeVariantId || null,
    boundScenes,
    totalVariantsCount: dsl.meta.variants.length
  };
}

/**
 * Returns a token-compact structural summary of an existing FocusFlow project.
 */
export function handleInspectProject(
  store: ProjectStore,
  params: z.infer<typeof InspectProjectSchema>
) {
  const dir = store.resolveProjectDir(params.projectId);
  const dsl = store.loadDsl(params.projectId);

  const boxes = (dsl.elements?.boxes || []).map((b: any) => ({
    id: b.id,
    label: b.label || '',
    x: b.x,
    y: b.y,
    width: b.width,
    height: b.height
  }));
  const paths = (dsl.elements?.paths || []).map((p: any) => ({
    id: p.id,
    from: p.from || '',
    to: p.to || '',
    label: p.label || ''
  }));
  const dots = (dsl.elements?.dots || []).map((d: any) => ({
    id: d.id,
    cx: d.cx,
    cy: d.cy
  }));
  const images = (dsl.elements?.images || []).map((img: any) => ({
    id: img.id,
    x: img.x,
    y: img.y,
    width: img.width,
    height: img.height
  }));

  const scenes = (dsl.scenes || []).map((s: any, index: number) => ({
    index,
    id: s.id,
    title: s.title,
    camera: s.camera,
    transition: s.transition || 'smooth',
    variantId: s.variantId || null,
    multiFocusEnabled: Boolean(s.multiFocus?.enabled),
    activeCounts: {
      boxes: s.activeElements?.boxes?.length || 0,
      paths: s.activeElements?.paths?.length || 0,
      dots: s.activeElements?.dots?.length || 0,
      images: s.activeElements?.images?.length || 0,
      callouts: s.activeElements?.callouts?.length || 0
    }
  }));

  const variants = (dsl.meta?.variants || []).map((v: any) => ({
    id: v.id,
    name: v.name,
    preset: v.preset || null,
    elementOverridesCount: v.elementOverrides?.length || 0,
    pathOverridesCount: v.pathOverrides?.length || 0
  }));

  return {
    success: true,
    projectId: params.projectId,
    projectDir: dir,
    meta: {
      title: dsl.meta?.title || '',
      viewport: dsl.meta?.viewport || null,
      theme: dsl.meta?.theme?.mode || 'dark',
      motionProfile: dsl.meta?.motionProfile || 'classic',
      backdrop: dsl.meta?.backdrop || 'none',
      cinematic3D: dsl.meta?.cinematic3D ?? false,
      activeVariantId: dsl.meta?.activeVariantId || null
    },
    asset: dsl.asset || null,
    elements: { boxes, paths, dots, images },
    scenes,
    variants
  };
}
