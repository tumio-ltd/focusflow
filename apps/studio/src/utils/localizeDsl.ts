import type { CalloutItem, FocusFlowDSL } from '@focusflow/dsl';

export function resolveCalloutTitleByLang(callout: CalloutItem, lang: string = 'en'): string {
  const normLang = lang.startsWith('zh') ? 'zh' : lang.startsWith('en') ? 'en' : lang.toLowerCase();
  return callout.titleI18n?.[normLang] || callout.titleI18n?.en || callout.title;
}

export function resolveCalloutDescByLang(callout: CalloutItem, lang: string = 'en'): string {
  const normLang = lang.startsWith('zh') ? 'zh' : lang.startsWith('en') ? 'en' : lang.toLowerCase();
  return callout.descI18n?.[normLang] || callout.descI18n?.en || callout.desc;
}

/**
 * Clone and localize built-in template DSL scenes, callouts, asset URL, and project title
 * into the target UI language ('zh' | 'en') while preserving all *I18n dictionaries.
 */
export function localizeTemplateDsl(
  baseDsl: FocusFlowDSL,
  lang: string = 'zh',
  overrideTitle?: string,
  titleI18nFallback?: { zh: string; en: string },
): FocusFlowDSL {
  const currentLang: 'zh' | 'en' = lang.startsWith('en') ? 'en' : 'zh';
  const cloned: FocusFlowDSL = JSON.parse(JSON.stringify(baseDsl));

  const clonedScenes = (cloned.scenes || []).map((scene) => {
    const clonedCallouts = scene.activeElements?.callouts?.map((co) => ({
      ...co,
      title: resolveCalloutTitleByLang(co, currentLang),
      desc: resolveCalloutDescByLang(co, currentLang),
    }));

    const activeElements = {
      ...scene.activeElements,
      ...(clonedCallouts ? { callouts: clonedCallouts } : {}),
    };

    return {
      ...scene,
      title: scene.titleI18n?.[currentLang] || scene.title,
      voiceoverScript: scene.voiceoverScriptI18n?.[currentLang] || scene.voiceoverScript,
      activeElements,
    };
  });

  const targetAssetUrl =
    currentLang === 'en' && cloned.asset?.urlI18n?.en
      ? cloned.asset.urlI18n.en
      : cloned.asset?.urlI18n?.[currentLang] || cloned.asset?.url;

  const resolvedTitle =
    overrideTitle ||
    (titleI18nFallback ? titleI18nFallback[currentLang] : undefined) ||
    cloned.meta.title;

  return {
    ...cloned,
    meta: {
      ...cloned.meta,
      title: resolvedTitle,
    },
    asset: {
      ...cloned.asset,
      url: targetAssetUrl,
    },
    scenes: clonedScenes,
  };
}
