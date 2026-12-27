// packages/dsl/src/test-validator.ts
import { validateDSL, FocusFlowDslSchema, resolveBackdropPreset, resolveMotionProfile, resolveCinematic3DConfig, resolveMultiFocusConfig, resolveActiveStateVariant, type FocusFlowDSL } from './index.js';

function assert(desc: string, condition: boolean) {
  if (!condition) {
    console.error(`❌ FAILED: ${desc}`);
    throw new Error(`Assertion failed: ${desc}`);
  }
  console.log(`✅ PASSED: ${desc}`);
}

export function runValidatorTests() {
  console.log("=== STARTING FOCUSFLOW DSL ZOD VALIDATOR TEST SUITE ===");

  // 1. Valid full DSL
  const validDsl: FocusFlowDSL = {
    $schema: "https://focusflow.io/schemas/dsl/v1.json",
    schemaVersion: "1.0.0",
    meta: {
      title: "FocusFlow Cloud Architecture",
      viewport: {
        width: 3840,
        height: 2160,
        aspectRatio: "16:9",
      },
      theme: {
        mode: "dark",
        bg: "#0B0F19",
        accent: "#3B82F6",
      },
      controls: {
        showControls: true,
        autoplay: false,
        interval: 3800,
        showPlayBtn: true,
        showCounter: true,
        showProgress: true,
        showHUDButton: true,
      },
    },
    asset: {
      url: "https://assets.focusflow.io/blueprints/k8s-cloud.png",
      name: "k8s-cloud.png",
      hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      urlI18n: {
        zh: "https://assets.focusflow.io/blueprints/k8s-cloud-zh.png",
        en: "https://assets.focusflow.io/blueprints/k8s-cloud.png",
      },
    },
    elements: {
      boxes: [
        {
          id: "box-gateway",
          type: "rect",
          x: 1200,
          y: 650,
          width: 480,
          height: 240,
          rx: 8,
          ry: 8,
          style: {
            stroke: "#38BDF8",
            strokeWidth: 3,
            glow: true,
            fill: "rgba(56, 189, 248, 0.15)",
          },
        },
      ],
      paths: [
        {
          id: "path-gw-to-api",
          from: "box-gateway.right",
          to: "box-api.left",
          style: {
            stroke: "#38BDF8",
            strokeWidth: 2,
            mode: "stream",
            flowSpeed: 1.5,
            glow: true,
          },
        },
      ],
      dots: [
        {
          id: "dot-pulse-1",
          cx: 1440,
          cy: 770,
          r: 6,
          style: {
            fill: "#38BDF8",
            glow: true,
            pulse: true,
          },
        },
      ],
      images: [
        {
          id: "img-badge-k8s",
          url: "https://assets.focusflow.io/icons/k8s.svg",
          x: 1220,
          y: 670,
          width: 64,
          height: 64,
        },
      ],
    },
    scenes: [
      {
        id: "scene-01-gateway",
        title: "API 网关分流层",
        titleI18n: {
          zh: "API 网关分流层",
          en: "API Gateway Layer",
        },
        duration: 4000,
        voiceoverScript: "客户端请求首先经过全局高可用 API 网关，进行 SSL 卸载与速率限制。",
        camera: {
          zoom: 1.8,
          x: 5,
          y: -10,
          duration: 1.2,
        },
        activeElements: {
          boxes: ["box-gateway"],
          paths: ["path-gw-to-api"],
          dots: ["dot-pulse-1"],
          callouts: [
            {
              id: "callout-gw",
              targetBoxId: "box-gateway",
              position: {
                left: "35%",
                top: "20%",
              },
              title: "Envoy / Traefik",
              desc: "具备 L7 路由、WAF 防护与分布式熔断能力。",
            },
          ],
        },
      },
    ],
    audio: {
      tracks: [
        {
          id: "track-bgm",
          url: "https://assets.focusflow.io/bgm/ambient-tech.mp3",
          durationMs: 120000,
          volume: 0.35,
          isBackgroundBGM: true,
        },
      ],
      mixer: {
        masterVolume: 1.0,
        enableDucking: true,
        duckingDb: -14,
      },
    },
  };

  const fullResult = validateDSL(validDsl);
  assert("Full valid DSL passes validation", fullResult.valid === true && fullResult.errors.length === 0);
  assert("Validated data is returned", fullResult.data?.meta.title === "FocusFlow Cloud Architecture");

  // 2. Reject empty scenes
  const emptyScenesDsl = {
    ...validDsl,
    scenes: [],
  };
  const emptyResult = validateDSL(emptyScenesDsl);
  assert("Empty scenes array rejected", emptyResult.valid === false);
  assert("Error contains scenes message", emptyResult.errors.some(e => e.includes("scenes 分幕列表不能为空")));

  // 3. Reject negative box dimensions
  const negativeBoxDsl = {
    ...validDsl,
    elements: {
      ...validDsl.elements,
      boxes: [
        {
          ...validDsl.elements.boxes[0],
          width: -100, // Negative!
        },
      ],
    },
  };
  const negativeBoxResult = validateDSL(negativeBoxDsl);
  assert("Negative box width rejected", negativeBoxResult.valid === false);
  assert("fieldErrors contains elements.boxes.0.width", !!negativeBoxResult.fieldErrors?.["elements.boxes.0.width"]);

  // 4. Reject camera.zoom out of range
  const invalidZoomDsl = {
    ...validDsl,
    scenes: [
      {
        ...validDsl.scenes[0],
        camera: {
          zoom: 4.5, // Exceeds 3.0!
          x: 0,
          y: 0,
        },
      },
    ],
  };
  const zoomResult = validateDSL(invalidZoomDsl);
  assert("Camera zoom > 3.0 rejected", zoomResult.valid === false);
  assert("fieldErrors contains camera.zoom message", zoomResult.errors.some(e => e.includes("zoom 缩放倍率不能大于 3.0")));

  // 5. Reject camera.x out of range
  const invalidCamXDsl = {
    ...validDsl,
    scenes: [
      {
        ...validDsl.scenes[0],
        camera: {
          zoom: 1.5,
          x: -65, // Less than -50!
          y: 0,
        },
      },
    ],
  };
  const camXResult = validateDSL(invalidCamXDsl);
  assert("Camera x < -50 rejected", camXResult.valid === false);
  assert("fieldErrors contains camera.x error", camXResult.errors.some(e => e.includes("x 水平平移百分比不能小于 -50")));

  // 6. Reject missing asset.url
  const missingAssetDsl = {
    ...validDsl,
    asset: {
      url: "",
    },
  };
  const missingAssetResult = validateDSL(missingAssetDsl);
  assert("Empty asset.url rejected", missingAssetResult.valid === false);

  // 7. Schema exported and works directly
  const schemaParsed = FocusFlowDslSchema.safeParse(validDsl);
  assert("FocusFlowDslSchema can parse directly", schemaParsed.success === true);

  // 8. Cross-Fade animation and style extension (DESIGN-76 / XFADE-01)
  const crossFadeDsl = {
    ...validDsl,
    elements: {
      ...validDsl.elements,
      images: [
        {
          id: "img-screenshot-1",
          url: "https://assets.focusflow.io/screenshots/app-main.png",
          x: 0,
          y: 0,
          width: 3840,
          height: 2160,
          style: {
            animation: "cross-fade" as const,
            zIndex: 20,
            delay: 0,
            duration: 0.32,
            opacity: 1.0,
          },
        },
      ],
    },
  };
  const crossFadeResult = validateDSL(crossFadeDsl);
  assert("Cross-fade image with zIndex/delay/duration passes validation", crossFadeResult.valid === true);
  assert("Validated cross-fade data has style extensions", crossFadeResult.data?.elements.images?.[0]?.style?.animation === "cross-fade" && crossFadeResult.data?.elements.images?.[0]?.style?.zIndex === 20);

  // 9. Backward compatibility: legacy images (fade, zoom-fade, slide-up without new fields) pass
  const legacyAnimDsl = {
    ...validDsl,
    elements: {
      ...validDsl.elements,
      images: [
        {
          id: "img-legacy-1",
          url: "https://assets.focusflow.io/screenshots/app-thumb.png",
          x: 100,
          y: 100,
          width: 800,
          height: 600,
          style: {
            animation: "slide-up" as const,
          },
        },
      ],
    },
  };
  const legacyResult = validateDSL(legacyAnimDsl);
  assert("Legacy image animation slide-up passes validation", legacyResult.valid === true);

  // 10. Reject negative delay and non-integer zIndex on image style
  const invalidImageStyleDsl = {
    ...validDsl,
    elements: {
      ...validDsl.elements,
      images: [
        {
          id: "img-invalid-style",
          url: "https://assets.focusflow.io/screenshots/app.png",
          x: 0,
          y: 0,
          width: 1920,
          height: 1080,
          style: {
            delay: -0.5, // Negative delay
            zIndex: 1.5, // Float zIndex
          },
        },
      ],
    },
  };
  const invalidImageStyleResult = validateDSL(invalidImageStyleDsl);
  assert("Negative delay and float zIndex on image are rejected", invalidImageStyleResult.valid === false);

  // 11. Studio Backdrop & motionProfile contract (ISS-16-A / ISS-PH4-DEC)
  for (const preset of ["none", "obsidian", "frosted", "blueprint-dark", "light-studio"] as const) {
    const backdropDsl: FocusFlowDSL = {
      ...validDsl,
      meta: {
        ...validDsl.meta,
        motionProfile: "smooth",
        backdrop: preset,
      },
    };
    const res = validateDSL(backdropDsl);
    assert(`Backdrop preset '${preset}' passes validation`, res.valid === true);
    assert(`Validated DSL preserves backdrop '${preset}'`, res.data?.meta.backdrop === preset);
  }

  const invalidBackdropResult = validateDSL({
    ...validDsl,
    meta: {
      ...validDsl.meta,
      backdrop: "neon-disco",
    },
  });
  assert("Unknown backdrop preset is rejected", invalidBackdropResult.valid === false);

  assert("Legacy meta without motionProfile/backdrop resolves to 'none'", resolveBackdropPreset(validDsl.meta) === "none");
  assert("Legacy meta without motionProfile resolves to 'classic'", resolveMotionProfile(validDsl.meta) === "classic");
  assert("smooth profile without explicit backdrop defaults to 'obsidian'", resolveBackdropPreset({ motionProfile: "smooth" }) === "obsidian");
  assert("cinematic profile without explicit backdrop defaults to 'obsidian'", resolveBackdropPreset({ motionProfile: "cinematic" }) === "obsidian");
  assert("explicit backdrop='none' overrides smooth default", resolveBackdropPreset({ motionProfile: "smooth", backdrop: "none" }) === "none");

  // 12. Camera transitionCurve override contract (ISS-15-B)
  const wCurveDsl: FocusFlowDSL = {
    ...validDsl,
    meta: { ...validDsl.meta, motionProfile: "smooth" },
    scenes: [
      {
        ...validDsl.scenes[0],
        camera: { ...validDsl.scenes[0].camera, transitionCurve: "parabolic" },
      },
      {
        ...validDsl.scenes[0],
        id: "scene-linear-override",
        camera: { zoom: 1.8, x: 20, y: -10, transitionCurve: "linear" },
      },
    ],
  };
  const wCurveResult = validateDSL(wCurveDsl);
  assert("Camera transitionCurve parabolic & linear pass validation", wCurveResult.valid === true);
  assert("Validated camera preserves transitionCurve override", wCurveResult.data?.scenes[1]?.camera.transitionCurve === "linear");

  const invalidCurveResult = validateDSL({
    ...validDsl,
    scenes: [
      {
        ...validDsl.scenes[0],
        camera: { ...validDsl.scenes[0].camera, transitionCurve: "spiral" },
      },
    ],
  });
  assert("Invalid camera transitionCurve is rejected", invalidCurveResult.valid === false);

  // 13. Cinematic 3D GPU compositor & parallax DSL schema contract (ISS-15-D)
  const cinematicDsl: FocusFlowDSL = {
    ...validDsl,
    meta: {
      ...validDsl.meta,
      motionProfile: "cinematic",
      cinematic3D: { enabled: true, maxTiltAngle: 4.0, parallaxStrength: 1.2, enableDoF: true },
    },
    scenes: [
      {
        ...validDsl.scenes[0],
        cinematic3D: false,
      },
      {
        ...validDsl.scenes[0],
        id: "scene-3d-override",
        maxTiltAngle: 3.5,
        parallaxStrength: 0.8,
      },
    ],
  };
  const cinematicRes = validateDSL(cinematicDsl);
  assert("Cinematic 3D meta and per-scene overrides pass validation", cinematicRes.valid === true);

  const cfgDefaultOff = resolveCinematic3DConfig({ motionProfile: "smooth" });
  assert("smooth profile keeps cinematic3D disabled by default", cfgDefaultOff.enabled === false);
  const cfgCinematic = resolveCinematic3DConfig(cinematicDsl.meta, cinematicDsl.scenes[1]);
  assert("cinematic profile resolves enabled=true and honors per-scene tilt/parallax", cfgCinematic.enabled === true && cfgCinematic.maxTiltAngle === 3.5 && cfgCinematic.parallaxStrength === 0.8);
  const cfgSceneDisabled = resolveCinematic3DConfig(cinematicDsl.meta, cinematicDsl.scenes[0]);
  assert("per-scene cinematic3D=false overrides global cinematic profile", cfgSceneDisabled.enabled === false);

  // 14. Liquid MultiFocus dual-viewport schema contract (ISS-16-G)
  const multiFocusDsl: FocusFlowDSL = {
    ...validDsl,
    scenes: [
      {
        ...validDsl.scenes[0],
        id: "scene-multifocus-pip",
        multiFocus: {
          enabled: true,
          primaryFocus: { boxId: "box-gateway" },
          secondaryFocus: {
            rect: { x: 2400, y: 1200, width: 640, height: 320 },
            glassBackdropBlurPx: 12,
          },
          bridgePathIds: ["path-gw-to-api"],
        },
      },
      {
        ...validDsl.scenes[0],
        id: "scene-multifocus-split",
        multiFocus: {
          enabled: true,
          layout: "split-vertical",
          primaryFocus: { boxId: "box-gateway" },
          secondaryFocus: { boxId: "box-db" },
          bridgePathIds: ["path-gw-to-api"],
        },
      },
    ],
  };
  const multiFocusRes = validateDSL(multiFocusDsl);
  assert("Liquid MultiFocus pip-corner and split-vertical scenes pass validation", multiFocusRes.valid === true);

  const mfDefaultResolved = resolveMultiFocusConfig(multiFocusDsl.scenes[0]);
  assert("Liquid MultiFocus defaults layout to 'pip-corner' and blur to 12px", mfDefaultResolved.enabled === true && mfDefaultResolved.layout === "pip-corner" && mfDefaultResolved.glassBackdropBlurPx === 12);

  const invalidMultiFocusRes = validateDSL({
    ...validDsl,
    scenes: [
      {
        ...validDsl.scenes[0],
        multiFocus: {
          enabled: true,
          layout: "quad-grid",
          secondaryFocus: {
            rect: { x: 0, y: 0, width: -100, height: 200 },
          },
        },
      },
    ],
  });
  assert("Invalid MultiFocus layout or negative rect width is rejected", invalidMultiFocusRes.valid === false);

  // 15. Dual-State Simulation variants schema & resolver contract (ISS-16-E)
  const simulationDsl: FocusFlowDSL = {
    ...validDsl,
    meta: {
      ...validDsl.meta,
      variants: [
        {
          id: "failover-drill",
          name: "AZ1 Failover Drill",
          preset: "failover-drill",
          elementOverrides: [
            { elementId: "box-gateway", tone: "danger", effect: "alert-flash", badge: "AZ1 DOWN" },
          ],
          pathOverrides: [
            { pathId: "path-gw-to-api", flowMode: "cut", tone: "danger" },
          ],
        },
        {
          id: "after-optimization",
          name: "Cache Enabled",
          preset: "before-after",
          elementOverrides: [
            { elementId: "box-gateway", tone: "positive", effect: "pulse", badge: "P99: 12ms" },
          ],
          pathOverrides: [
            { pathId: "path-gw-to-api", flowMode: "boost", tone: "positive" },
          ],
        },
      ],
    },
    scenes: [
      { ...validDsl.scenes[0], id: "scene-baseline" },
      { ...validDsl.scenes[0], id: "scene-drill", variantId: "failover-drill" },
    ],
  };
  const simulationRes = validateDSL(simulationDsl);
  assert("Dual-State Simulation variants and scene variantId pass validation", simulationRes.valid === true);

  assert("Legacy DSL without variants resolves active state variant to null", resolveActiveStateVariant(validDsl.meta, validDsl.scenes[0]) === null);
  assert("Scene variantId resolves matching StateVariant", resolveActiveStateVariant(simulationDsl.meta, simulationDsl.scenes[1])?.id === "failover-drill");
  assert("Runtime override takes precedence over scene variantId", resolveActiveStateVariant(simulationDsl.meta, simulationDsl.scenes[1], "after-optimization")?.id === "after-optimization");
  assert("Explicit 'baseline' runtime override falls back cleanly to null", resolveActiveStateVariant(simulationDsl.meta, simulationDsl.scenes[1], "baseline") === null);

  const invalidSimulationRes = validateDSL({
    ...validDsl,
    meta: {
      ...validDsl.meta,
      variants: [
        {
          id: "bad-variant",
          name: "Bad",
          elementOverrides: [{ elementId: "box-gateway", tone: "ultraviolet" }],
          pathOverrides: [{ pathId: "path-gw-to-api", flowMode: "teleport" }],
        },
      ],
    },
  });
  assert("Invalid simulation tone and flowMode are rejected", invalidSimulationRes.valid === false);

  console.log("=== ALL FOCUSFLOW DSL VALIDATOR TESTS PASSED PERFECTLY ===");
}

runValidatorTests();
