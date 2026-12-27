import type {
  FocusFlowDSL,
  SimulationElementOverride,
  SimulationPathOverride,
  SimulationPreset,
  StateVariant,
} from '@focusflow/dsl';

const PRESET_NAMES: Record<Exclude<SimulationPreset, 'custom'>, { name: string; badges: [string, string] }> = {
  'failover-drill': { name: 'Failover Drill', badges: ['DOWN', 'FAILOVER'] },
  'before-after': { name: 'Before vs After', badges: ['BOTTLENECK', 'OPTIMIZED'] },
  'peak-load': { name: 'Peak Load 10x', badges: ['PEAK 10x', 'THROTTLED'] },
};

/**
 * Build a ready-to-preview StateVariant preset from the current DSL's boxes and paths.
 */
export function buildSimulationPresetVariant(
  preset: Exclude<SimulationPreset, 'custom'>,
  dsl: FocusFlowDSL,
  sceneIndex = 0,
): StateVariant {
  const scene = dsl.scenes?.[sceneIndex];
  const allBoxes = dsl.elements?.boxes || [];
  const allPaths = dsl.elements?.paths || [];

  const activeBoxIds = scene?.activeElements?.boxes || [];
  const activePathIds = scene?.activeElements?.paths || [];

  const primaryBoxId = activeBoxIds[0] || allBoxes[0]?.id;
  const secondaryBoxId = activeBoxIds[1] || allBoxes.find((b) => b.id !== primaryBoxId)?.id;
  const primaryPathId = activePathIds[0] || allPaths[0]?.id;
  const secondaryPathId = activePathIds[1] || allPaths.find((p) => p.id !== primaryPathId)?.id;

  const elementOverrides: SimulationElementOverride[] = [];
  const pathOverrides: SimulationPathOverride[] = [];
  const meta = PRESET_NAMES[preset];

  if (preset === 'failover-drill') {
    if (primaryBoxId) {
      elementOverrides.push({
        elementId: primaryBoxId,
        tone: 'danger',
        effect: 'alert-flash',
        badge: meta.badges[0],
      });
    }
    if (secondaryBoxId) {
      elementOverrides.push({
        elementId: secondaryBoxId,
        tone: 'positive',
        effect: 'pulse',
        badge: meta.badges[1],
      });
    }
    if (primaryPathId) {
      pathOverrides.push({ pathId: primaryPathId, flowMode: 'cut', tone: 'danger' });
    }
    if (secondaryPathId) {
      pathOverrides.push({ pathId: secondaryPathId, flowMode: 'boost', tone: 'positive' });
    }
  } else if (preset === 'before-after') {
    if (primaryBoxId) {
      elementOverrides.push({
        elementId: primaryBoxId,
        tone: 'warning',
        effect: 'pulse',
        badge: meta.badges[0],
      });
    }
    if (secondaryBoxId) {
      elementOverrides.push({
        elementId: secondaryBoxId,
        tone: 'positive',
        effect: 'pulse',
        badge: meta.badges[1],
      });
    }
    if (primaryPathId) {
      pathOverrides.push({ pathId: primaryPathId, flowMode: 'stalled', tone: 'warning' });
    }
    if (secondaryPathId) {
      pathOverrides.push({ pathId: secondaryPathId, flowMode: 'boost', tone: 'positive' });
    }
  } else {
    if (primaryBoxId) {
      elementOverrides.push({
        elementId: primaryBoxId,
        tone: 'accent',
        effect: 'pulse',
        badge: meta.badges[0],
      });
    }
    if (secondaryBoxId) {
      elementOverrides.push({
        elementId: secondaryBoxId,
        tone: 'warning',
        effect: 'none',
        badge: meta.badges[1],
      });
    }
    if (primaryPathId) {
      pathOverrides.push({ pathId: primaryPathId, flowMode: 'boost', tone: 'accent' });
    }
    if (secondaryPathId) {
      pathOverrides.push({ pathId: secondaryPathId, flowMode: 'stalled', tone: 'warning' });
    }
  }

  return {
    id: preset,
    name: meta.name,
    preset,
    elementOverrides,
    pathOverrides,
  };
}
