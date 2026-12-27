/**
 * Studio Backdrop Layer & Ambient Glow Resolver (ISSUE-16 Pillar 2 / ISS-PH4-DEC)
 * Pure 0-dependency helper shared across FocusFlowPlayer runtime and tests.
 */

export const VALID_MOTION_PROFILES = Object.freeze([
  'classic',
  'smooth',
  'cinematic',
]);

const VALID_MOTION_PROFILE_SET = new Set(VALID_MOTION_PROFILES);

/**
 * Resolve effective motion profile from DSL meta with legacy classic fallback.
 *
 * @param {import('../types/dsl.js').FocusFlowDSL['meta'] | undefined} meta
 * @returns {'classic' | 'smooth' | 'cinematic'}
 */
export function resolveMotionProfile(meta) {
  const profile = meta?.motionProfile;
  if (typeof profile === 'string' && VALID_MOTION_PROFILE_SET.has(profile)) {
    return /** @type {any} */ (profile);
  }
  return 'classic';
}

/**
 * Resolve effective 2.5D / 3D compositor config from DSL meta + optional scene override.
 * Preserves legacy projects as disabled unless motionProfile==='cinematic' or cinematic3D is enabled.
 *
 * @param {import('../types/dsl.js').FocusFlowDSL['meta'] | undefined} meta
 * @param {import('../types/dsl.js').SceneStep | undefined} scene
 */
export function resolveCinematic3DConfig(meta, scene) {
  const metaObj = typeof meta?.cinematic3D === 'object' && meta.cinematic3D !== null ? meta.cinematic3D : undefined;
  const sceneObj = typeof scene?.cinematic3D === 'object' && scene.cinematic3D !== null ? scene.cinematic3D : undefined;

  let enabled;
  if (scene?.cinematic3D === false || sceneObj?.enabled === false) {
    enabled = false;
  } else if (scene?.cinematic3D === true || sceneObj?.enabled === true) {
    enabled = true;
  } else if (meta?.cinematic3D === false || metaObj?.enabled === false) {
    enabled = false;
  } else if (meta?.cinematic3D === true || metaObj?.enabled === true) {
    enabled = true;
  } else {
    enabled = resolveMotionProfile(meta) === 'cinematic';
  }

  const rawMaxTilt = scene?.maxTiltAngle ?? sceneObj?.maxTiltAngle ?? metaObj?.maxTiltAngle ?? 4.5;
  const rawParallax = scene?.parallaxStrength ?? sceneObj?.parallaxStrength ?? metaObj?.parallaxStrength ?? 1.0;

  return {
    enabled,
    maxTiltAngle: Math.max(0, Math.min(6, Number.isFinite(Number(rawMaxTilt)) ? Number(rawMaxTilt) : 4.5)),
    parallaxStrength: Math.max(0, Math.min(1.5, Number.isFinite(Number(rawParallax)) ? Number(rawParallax) : 1.0)),
    enableDoF: (sceneObj?.enableDoF ?? metaObj?.enableDoF) !== false,
    enableSpecularSheen: (sceneObj?.enableSpecularSheen ?? metaObj?.enableSpecularSheen) !== false,
  };
}

export const BACKDROP_PRESETS = Object.freeze([
  'none',
  'obsidian',
  'frosted',
  'blueprint-dark',
  'light-studio',
]);

const VALID_BACKDROP_SET = new Set(BACKDROP_PRESETS);

/**
 * Resolve effective Studio Backdrop preset from DSL meta with legacy fallback.
 * - Explicit meta.backdrop wins when valid
 * - motionProfile 'smooth' or 'cinematic' defaults to 'obsidian'
 * - Legacy projects without motionProfile/backdrop stay 'none'
 *
 * @param {import('../types/dsl.js').FocusFlowDSL['meta'] | undefined} meta
 * @returns {'none' | 'obsidian' | 'frosted' | 'blueprint-dark' | 'light-studio'}
 */
export function resolveBackdropPreset(meta) {
  const explicit = meta?.backdrop;
  if (typeof explicit === 'string' && VALID_BACKDROP_SET.has(explicit)) {
    return /** @type {any} */ (explicit);
  }
  const profile = meta?.motionProfile;
  if (profile === 'smooth' || profile === 'cinematic') {
    return 'obsidian';
  }
  return 'none';
}

/**
 * Resolve primary ambient glow accent color from DSL theme or element strokes.
 *
 * @param {import('../types/dsl.js').FocusFlowDSL | undefined} dsl
 * @returns {string}
 */
export function resolveBackdropAccent(dsl) {
  const themeAccent = dsl?.meta?.theme?.accent;
  if (typeof themeAccent === 'string' && themeAccent.trim()) {
    return themeAccent.trim();
  }

  const freq = new Map();
  const bump = (raw) => {
    if (typeof raw !== 'string') return;
    const val = raw.trim();
    if (!val || val.startsWith('var(')) return;
    freq.set(val, (freq.get(val) || 0) + 1);
  };

  for (const box of dsl?.elements?.boxes || []) {
    bump(box?.style?.stroke);
  }
  for (const path of dsl?.elements?.paths || []) {
    bump(path?.style?.stroke);
  }

  let bestColor = '#38bdf8';
  let bestCount = 0;
  for (const [color, count] of freq.entries()) {
    if (count > bestCount) {
      bestColor = color;
      bestCount = count;
    }
  }
  return bestColor;
}

/**
 * Dual-State Simulation semantic tone palette (ISSUE-16 Pillar 5).
 */
export const SIMULATION_TONE_COLORS = Object.freeze({
  neutral: '#94a3b8',
  positive: '#34d399',
  warning: '#fbbf24',
  danger: '#f43f5e',
  accent: '#38bdf8',
  muted: '#64748b',
});

/**
 * Resolve active StateVariant from meta.variants + scene/runtime selection.
 * Returns null for baseline / legacy DSL projects without variants.
 *
 * @param {import('../types/dsl.js').FocusFlowDSL['meta'] | undefined} meta
 * @param {import('../types/dsl.js').SceneStep | undefined} scene
 * @param {string | null | undefined} runtimeOverrideId
 */
export function resolveActiveStateVariant(meta, scene, runtimeOverrideId) {
  if (runtimeOverrideId === 'baseline') {
    return null;
  }
  const candidateId = runtimeOverrideId ?? scene?.variantId ?? meta?.activeVariantId;
  if (!candidateId || candidateId === 'baseline') {
    return null;
  }
  const list = Array.isArray(meta?.variants) ? meta.variants : [];
  return list.find((variant) => variant && variant.id === candidateId) ?? null;
}

/**
 * Resolve Liquid MultiFocus dual-viewport config from a DSL scene (ISSUE-16 Pillar 7).
 * Default layout is 'pip-corner' with 'split-vertical' optional and 12px frosted blur.
 *
 * @param {import('../types/dsl.js').SceneStep | undefined} scene
 */
export function resolveMultiFocusConfig(scene) {
  const mf = scene?.multiFocus;
  const enabled = Boolean(mf?.enabled);
  const layout = mf?.layout === 'split-vertical' ? 'split-vertical' : 'pip-corner';
  const rawBlur = mf?.secondaryFocus?.glassBackdropBlurPx;
  const glassBackdropBlurPx =
    typeof rawBlur === 'number' && Number.isFinite(rawBlur)
      ? Math.max(0, Math.min(32, rawBlur))
      : 12;
  const bridgePathIds = Array.isArray(mf?.bridgePathIds)
    ? Array.from(
        new Set(
          mf.bridgePathIds.filter((id) => typeof id === 'string' && id.trim().length > 0),
        ),
      )
    : [];

  return {
    enabled,
    layout,
    primaryFocus: mf?.primaryFocus,
    secondaryFocus: mf?.secondaryFocus,
    glassBackdropBlurPx,
    bridgePathIds,
  };
}
