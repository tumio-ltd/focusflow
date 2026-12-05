import type { FocusFlowDSL } from '@focusflow/dsl';

/**
 * 拓扑级校验与自愈 FocusFlow DSL
 * 过滤孤儿路径、非法悬空引用，并保持项目与品牌全局元数据完好无损
 */
export function sanitizeDSL(dsl: FocusFlowDSL): FocusFlowDSL {
  if (!dsl || !dsl.elements) return dsl;
  const boxIds = new Set((dsl.elements.boxes || []).map((b) => b.id));
  const validPaths = (dsl.elements.paths || []).filter((p) => {
    const fromBox = p.from?.split('.')[0];
    const toBox = p.to?.split('.')[0];
    if (fromBox && !boxIds.has(fromBox)) return false;
    if (toBox && !boxIds.has(toBox)) return false;
    return true;
  });

  const validPathIds = new Set(validPaths.map((p) => p.id));
  const dotIds = new Set((dsl.elements.dots || []).map((d) => d.id));
  const imgIds = new Set((dsl.elements.images || []).map((i) => i.id));

  const scenes = (dsl.scenes || []).map((s) => {
    if (!s.activeElements) return s;
    return {
      ...s,
      activeElements: {
        ...s.activeElements,
        boxes: (s.activeElements.boxes || []).filter((id) => boxIds.has(id)),
        paths: (s.activeElements.paths || []).filter((id) => validPathIds.has(id)),
        dots: (s.activeElements.dots || []).filter((id) => dotIds.has(id)),
        images: (s.activeElements.images || []).filter((id) => imgIds.has(id)),
      },
    };
  });

  return {
    ...dsl,
    elements: {
      ...dsl.elements,
      paths: validPaths,
    },
    scenes,
  };
}
