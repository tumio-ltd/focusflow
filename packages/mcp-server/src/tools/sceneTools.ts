import { z } from 'zod';
import { ProjectStore } from '../state/projectStore.js';
import { AddSceneSchema, InheritSceneSchema } from '../schemas/toolSchemas.js';
import { calculateCameraForBox } from '../utils/cameraMath.js';

export function handleAddScene(
  store: ProjectStore,
  params: z.infer<typeof AddSceneSchema>
) {
  const dsl = store.loadDsl(params.projectId);
  if (!Array.isArray(dsl.scenes)) {
    dsl.scenes = [];
  }

  let finalCameraX = params.camera.x ?? 0;
  let finalCameraY = params.camera.y ?? 0;
  let autoFocusedBoxLabel = '';

  if (params.focusBoxId) {
    const boxes = dsl.elements?.boxes || [];
    const targetBox = boxes.find((b: any) => b.id === params.focusBoxId);
    if (!targetBox) {
      throw new Error(
        `Cannot focus camera on box "${params.focusBoxId}": box does not exist in elements.boxes.`
      );
    }
    const computed = calculateCameraForBox(targetBox, dsl.asset || { width: 1920, height: 1080 });
    finalCameraX = computed.x;
    finalCameraY = computed.y;
    autoFocusedBoxLabel = targetBox.label || targetBox.id;
  }

  const sceneIndex = dsl.scenes.length;
  const sceneId = `scene-${sceneIndex}`;

  // Reactive Box-Scene Association (Plan B):
  // Automatically scan all pre-registered boxes in elements.boxes that declared this sceneIndex
  const preRegisteredBoxes: string[] = (dsl.elements?.boxes || [])
    .filter((b: any) => Array.isArray(b.sceneIndices) && b.sceneIndices.includes(sceneIndex))
    .map((b: any) => b.id);

  const initialBoxes = Array.from(
    new Set([
      ...(params.focusBoxId ? [params.focusBoxId] : []),
      ...preRegisteredBoxes
    ])
  );

  if (params.multiFocus?.primaryFocus?.boxId) {
    const boxes = dsl.elements?.boxes || [];
    if (!boxes.some((b: any) => b.id === params.multiFocus?.primaryFocus?.boxId)) {
      throw new Error(
        `MultiFocus primaryFocus box "${params.multiFocus.primaryFocus.boxId}" does not exist in elements.boxes.`
      );
    }
  }
  if (params.multiFocus?.secondaryFocus?.boxId) {
    const boxes = dsl.elements?.boxes || [];
    if (!boxes.some((b: any) => b.id === params.multiFocus?.secondaryFocus?.boxId)) {
      throw new Error(
        `MultiFocus secondaryFocus box "${params.multiFocus.secondaryFocus.boxId}" does not exist in elements.boxes.`
      );
    }
  }

  const newScene: Record<string, any> = {
    id: sceneId,
    title: params.title,
    camera: {
      x: finalCameraX,
      y: finalCameraY,
      zoom: params.camera.zoom,
      duration: params.camera.duration,
      ...(params.camera.transitionCurve ? { transitionCurve: params.camera.transitionCurve } : {})
    },
    transition: params.transition,
    ...(params.cinematic3D !== undefined ? { cinematic3D: params.cinematic3D } : {}),
    ...(params.maxTiltAngle !== undefined ? { maxTiltAngle: params.maxTiltAngle } : {}),
    ...(params.parallaxStrength !== undefined ? { parallaxStrength: params.parallaxStrength } : {}),
    ...(params.multiFocus !== undefined ? { multiFocus: params.multiFocus } : {}),
    ...(params.variantId !== undefined ? { variantId: params.variantId } : {}),
    activeElements: {
      boxes: initialBoxes,
      paths: [],
      dots: [],
      images: [],
      callouts: []
    }
  };

  dsl.scenes.push(newScene);
  store.saveDsl(params.projectId, dsl);

  return {
    success: true,
    projectId: params.projectId,
    sceneIndex,
    sceneId,
    title: params.title,
    camera: newScene.camera,
    autoFocusedBox: params.focusBoxId ? { id: params.focusBoxId, label: autoFocusedBoxLabel } : null,
    activatedBoxes: initialBoxes,
    totalScenesCount: dsl.scenes.length
  };
}

export function handleInheritScene(
  store: ProjectStore,
  params: z.infer<typeof InheritSceneSchema>
) {
  const dsl = store.loadDsl(params.projectId);
  if (!Array.isArray(dsl.scenes) || dsl.scenes.length === 0) {
    throw new Error(`Project "${params.projectId}" has no scenes to inherit.`);
  }

  const targetIdx = params.targetSceneIndex;
  if (targetIdx < 0 || targetIdx >= dsl.scenes.length) {
    throw new Error(
      `Target scene index ${targetIdx} is out of bounds (0 ~ ${dsl.scenes.length - 1}).`
    );
  }

  const sourceIdx = params.sourceSceneIndex !== undefined ? params.sourceSceneIndex : targetIdx - 1;
  if (sourceIdx < 0 || sourceIdx >= dsl.scenes.length) {
    throw new Error(
      `Source scene index ${sourceIdx} is out of bounds (0 ~ ${dsl.scenes.length - 1}).`
    );
  }

  const sourceScene = dsl.scenes[sourceIdx];
  const targetScene = dsl.scenes[targetIdx];

  const srcActive = sourceScene.activeElements || {};
  const tgtActive = targetScene.activeElements || {};

  // Merge uniquely
  const mergedBoxes = Array.from(new Set([...(tgtActive.boxes || []), ...(srcActive.boxes || [])]));
  const mergedPaths = Array.from(new Set([...(tgtActive.paths || []), ...(srcActive.paths || [])]));
  const mergedDots = Array.from(new Set([...(tgtActive.dots || []), ...(srcActive.dots || [])]));
  const mergedImages = Array.from(new Set([...(tgtActive.images || []), ...(srcActive.images || [])]));

  // Merge callouts by ID
  const calloutMap = new Map();
  (srcActive.callouts || []).forEach((c: any) => {
    if (c.id) calloutMap.set(c.id, c);
  });
  (tgtActive.callouts || []).forEach((c: any) => {
    if (c.id) calloutMap.set(c.id, c);
  });

  targetScene.activeElements = {
    boxes: mergedBoxes,
    paths: mergedPaths,
    dots: mergedDots,
    images: mergedImages,
    callouts: Array.from(calloutMap.values())
  };

  store.saveDsl(params.projectId, dsl);

  return {
    success: true,
    projectId: params.projectId,
    targetSceneIndex: targetIdx,
    sourceSceneIndex: sourceIdx,
    inheritedElements: {
      boxesCount: mergedBoxes.length,
      pathsCount: mergedPaths.length,
      dotsCount: mergedDots.length,
      imagesCount: mergedImages.length,
      calloutsCount: calloutMap.size
    }
  };
}
