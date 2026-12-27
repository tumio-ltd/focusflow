import { z } from 'zod';
import { ProjectStore } from '../state/projectStore.js';
import { AddBoxSchema, AddCalloutSchema, AddRouteSchema } from '../schemas/toolSchemas.js';

const THEME_COLORS: Record<string, string> = {
  accent: '#38bdf8',
  warn: '#f43f5e',
  green: '#34d399',
  emerald: '#34d399',
  rose: '#f43f5e',
  pink: '#ec4899',
  amber: '#fbbf24',
  cyan: '#06b6d4',
  purple: '#a855f7'
};

export function handleAddBox(
  store: ProjectStore,
  params: z.infer<typeof AddBoxSchema>
) {
  const dsl = store.loadDsl(params.projectId);
  if (!dsl.elements) dsl.elements = {};
  if (!Array.isArray(dsl.elements.boxes)) dsl.elements.boxes = [];

  const borderColor = THEME_COLORS[params.theme] || '#38bdf8';

  const newBox = {
    id: params.id,
    type: 'rect',
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
    rx: 14,
    ry: 14,
    label: params.label || '',
    sceneIndices: params.sceneIndices || [0],
    style: {
      stroke: borderColor,
      strokeWidth: 2,
      glow: true
    }
  };

  // Upsert into elements.boxes
  const existingIdx = dsl.elements.boxes.findIndex((b: any) => b.id === params.id);
  if (existingIdx >= 0) {
    dsl.elements.boxes[existingIdx] = newBox;
  } else {
    dsl.elements.boxes.push(newBox);
  }

  // Activate in specified scenes
  const activatedScenes: number[] = [];
  if (Array.isArray(dsl.scenes)) {
    params.sceneIndices.forEach((sIdx) => {
      if (sIdx >= 0 && sIdx < dsl.scenes.length) {
        const scene = dsl.scenes[sIdx];
        if (!scene.activeElements) scene.activeElements = {};
        if (!Array.isArray(scene.activeElements.boxes)) scene.activeElements.boxes = [];
        if (!scene.activeElements.boxes.includes(params.id)) {
          scene.activeElements.boxes.push(params.id);
        }
        activatedScenes.push(sIdx);
      }
    });
  }

  store.saveDsl(params.projectId, dsl);

  return {
    success: true,
    projectId: params.projectId,
    boxId: params.id,
    bounds: { x: params.x, y: params.y, width: params.width, height: params.height },
    label: params.label,
    theme: params.theme,
    activatedScenes
  };
}

export function handleAddCallout(
  store: ProjectStore,
  params: z.infer<typeof AddCalloutSchema>
) {
  const dsl = store.loadDsl(params.projectId);
  const boxes = dsl.elements?.boxes || [];
  const targetBox = boxes.find((b: any) => b.id === params.targetBoxId);

  if (!targetBox) {
    throw new Error(
      `Referential Integrity Error: Target box "${params.targetBoxId}" does not exist in elements.boxes. Create the box first before attaching a callout.`
    );
  }

  if (!Array.isArray(dsl.scenes) || params.sceneIndex < 0 || params.sceneIndex >= dsl.scenes.length) {
    throw new Error(
      `Scene index ${params.sceneIndex} is out of bounds (scenes available: 0 ~ ${(dsl.scenes?.length || 1) - 1}).`
    );
  }

  const calloutId = params.id || `callout-${params.targetBoxId}-${Date.now().toString(36).substring(3, 7)}`;
  const scene = dsl.scenes[params.sceneIndex];
  if (!scene.activeElements) scene.activeElements = {};
  if (!Array.isArray(scene.activeElements.callouts)) scene.activeElements.callouts = [];

  const viewportWidth = Number(dsl.meta?.viewport?.width) || 1920;
  const viewportHeight = Number(dsl.meta?.viewport?.height) || 1080;
  const centerX = Number(targetBox.x || 0) + Number(targetBox.width || 0) / 2;
  const centerY = Number(targetBox.y || 0) + Number(targetBox.height || 0) / 2;
  const offsetPctX = params.direction.includes('left') ? -10 : params.direction.includes('right') ? 10 : 0;
  const offsetPctY = params.direction.includes('top') ? -10 : params.direction.includes('bottom') ? 10 : 0;
  const leftPct = Math.max(2, Math.min(92, (centerX / viewportWidth) * 100 + offsetPctX));
  const topPct = Math.max(2, Math.min(92, (centerY / viewportHeight) * 100 + offsetPctY));
  const primaryAnchor = params.direction.startsWith('top')
    ? 'top'
    : params.direction.startsWith('bottom')
      ? 'bottom'
      : params.direction.startsWith('left')
        ? 'left'
        : 'right';

  const calloutObj = {
    id: calloutId,
    targetBoxId: params.targetBoxId,
    position: {
      left: `${leftPct.toFixed(1)}%`,
      top: `${topPct.toFixed(1)}%`
    },
    docking: {
      mode: 'relative',
      anchor: primaryAnchor
    },
    title: params.title,
    desc: params.description,
    direction: params.direction,
    theme: params.theme || 'cyan'
  };

  // Ensure target box is active in this scene
  if (!Array.isArray(scene.activeElements.boxes)) scene.activeElements.boxes = [];
  if (!scene.activeElements.boxes.includes(params.targetBoxId)) {
    scene.activeElements.boxes.push(params.targetBoxId);
  }

  // Upsert callout into activeElements
  const existingIdx = scene.activeElements.callouts.findIndex((c: any) => c.id === calloutId);
  if (existingIdx >= 0) {
    scene.activeElements.callouts[existingIdx] = calloutObj;
  } else {
    scene.activeElements.callouts.push(calloutObj);
  }

  store.saveDsl(params.projectId, dsl);

  return {
    success: true,
    projectId: params.projectId,
    calloutId,
    targetBoxId: params.targetBoxId,
    sceneIndex: params.sceneIndex,
    direction: params.direction,
    title: params.title
  };
}

export function handleAddRoute(
  store: ProjectStore,
  params: z.infer<typeof AddRouteSchema>
) {
  const dsl = store.loadDsl(params.projectId);
  if (!dsl.elements) dsl.elements = {};
  if (!Array.isArray(dsl.elements.paths)) dsl.elements.paths = [];

  const boxes = dsl.elements.boxes || [];
  const fromBaseId = params.fromBoxId.split('.')[0];
  const toBaseId = params.toBoxId.split('.')[0];

  const fromExists = boxes.some((b: any) => b.id === fromBaseId);
  const toExists = boxes.some((b: any) => b.id === toBaseId);

  if (!fromExists) {
    throw new Error(
      `Referential Integrity Error: fromBoxId "${fromBaseId}" does not exist in elements.boxes.`
    );
  }
  if (!toExists) {
    throw new Error(
      `Referential Integrity Error: toBoxId "${toBaseId}" does not exist in elements.boxes.`
    );
  }

  if (!Array.isArray(dsl.scenes) || params.sceneIndex < 0 || params.sceneIndex >= dsl.scenes.length) {
    throw new Error(`Scene index ${params.sceneIndex} is out of bounds.`);
  }

  const pathId = params.id || `path-${fromBaseId}-${toBaseId}`;

  const flowMode = params.style === 'dashed' ? 'draw' : params.style === 'pulse' ? 'pulse' : 'stream';

  const pathObj = {
    id: pathId,
    from: params.fromBoxId,
    to: params.toBoxId,
    label: params.label || '',
    style: {
      stroke: '#38bdf8',
      strokeWidth: 2,
      mode: flowMode,
      glow: params.animated
    }
  };

  const existingIdx = dsl.elements.paths.findIndex((p: any) => p.id === pathId);
  if (existingIdx >= 0) {
    dsl.elements.paths[existingIdx] = pathObj;
  } else {
    dsl.elements.paths.push(pathObj);
  }

  // Activate in scene
  const scene = dsl.scenes[params.sceneIndex];
  if (!scene.activeElements) scene.activeElements = {};
  if (!Array.isArray(scene.activeElements.paths)) scene.activeElements.paths = [];
  if (!scene.activeElements.paths.includes(pathId)) {
    scene.activeElements.paths.push(pathId);
  }

  store.saveDsl(params.projectId, dsl);

  return {
    success: true,
    projectId: params.projectId,
    pathId,
    from: params.fromBoxId,
    to: params.toBoxId,
    label: params.label,
    sceneIndex: params.sceneIndex
  };
}
