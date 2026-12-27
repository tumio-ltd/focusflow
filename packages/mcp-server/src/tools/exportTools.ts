import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { validateDSL } from '@focusflow/dsl';
import { z } from 'zod';
import { ExportHtmlSchema, ExportVideoSchema } from '../schemas/toolSchemas.js';
import { ProjectStore } from '../state/projectStore.js';
import { Logger } from '../logger.js';
import { runSubprocessSafe } from '../utils/childProcess.js';

const require = createRequire(import.meta.url);

const WATERMARK_SVG_LOGO = `<svg viewBox="0 0 128 128" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg" class="ff-watermark-icon">
  <defs>
    <linearGradient id="ffWatermarkGrad" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#0284c7" />
      <stop offset="50%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#818cf8" />
    </linearGradient>
    <filter id="ffWatermarkGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2.5" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>
  <g stroke="#38bdf8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.9">
    <path d="M 40 24 L 28 24 A 4 4 0 0 0 24 28 L 24 40" />
    <path d="M 88 24 L 100 24 A 4 4 0 0 1 104 28 L 104 40" />
    <path d="M 24 88 L 24 100 A 4 4 0 0 0 28 104 L 40 104" />
    <path d="M 104 88 L 104 100 A 4 4 0 0 1 100 104 L 88 104" />
  </g>
  <path d="M 28 96 C 52 96, 56 32, 100 32" stroke="url(#ffWatermarkGrad)" stroke-width="11" stroke-linecap="round" filter="url(#ffWatermarkGlow)" />
  <circle cx="100" cy="32" r="7" fill="#ffffff" filter="url(#ffWatermarkGlow)" />
</svg>`;

/**
 * Optionally locate a FocusFlow monorepo root if invoked from inside the repo or configured via FOCUSFLOW_REPO_ROOT.
 * Returns null in external CWD environments so callers never mistake cwd for a workspace root.
 */
function findOptionalRepoRoot(startDir = process.cwd()): string | null {
  const configured = process.env.FOCUSFLOW_REPO_ROOT?.trim();
  if (configured && fs.existsSync(path.join(configured, 'pnpm-workspace.yaml'))) {
    return path.resolve(configured);
  }
  let curr = path.resolve(startDir);
  while (curr !== path.dirname(curr)) {
    if (fs.existsSync(path.join(curr, 'pnpm-workspace.yaml'))) {
      return curr;
    }
    curr = path.dirname(curr);
  }
  return null;
}

function resolvePlayerAssets(): { bundlePath: string; cssPath: string } {
  const candidates: Array<() => { bundlePath: string; cssPath: string }> = [
    () => ({
      bundlePath: require.resolve('@focusflow/player/dist/focusflow.iife.js'),
      cssPath: require.resolve('@focusflow/player/styles.css')
    }),
    () => {
      const repoRoot = findOptionalRepoRoot();
      if (!repoRoot) {
        throw new Error('Not inside FocusFlow repository');
      }
      return {
        bundlePath: path.join(repoRoot, 'packages', 'player', 'dist', 'focusflow.iife.js'),
        cssPath: path.join(repoRoot, 'packages', 'player', 'src', 'styles', 'focusflow.css')
      };
    }
  ];

  for (const resolver of candidates) {
    try {
      const resolved = resolver();
      if (fs.existsSync(resolved.bundlePath) && fs.existsSync(resolved.cssPath)) {
        return resolved;
      }
    } catch {
      // Try next resolution strategy
    }
  }

  throw new Error(
    'Unable to locate @focusflow/player bundle assets (focusflow.iife.js & styles.css). Run "pnpm --filter @focusflow/player build" or reinstall @focusflow/player.'
  );
}

function inlineLocalAssetUri(url: unknown, projectDir: string, kind: 'image' | 'audio'): unknown {
  if (typeof url !== 'string' || !url || url.startsWith('data:') || /^https?:\/\//i.test(url)) {
    return url;
  }
  const cleanRel = url.startsWith('./') ? url.slice(2) : url;
  const absPath = path.resolve(projectDir, cleanRel);
  if (!fs.existsSync(absPath)) {
    Logger.warn(`Local ${kind} asset not found for inlining: ${absPath}`);
    return url;
  }

  const ext = path.extname(absPath).slice(1).toLowerCase();
  const mime =
    kind === 'audio'
      ? ext === 'wav'
        ? 'audio/wav'
        : ext === 'ogg'
          ? 'audio/ogg'
          : 'audio/mp3'
      : ext === 'svg'
        ? 'image/svg+xml'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : `image/${ext || 'png'}`;

  const b64 = fs.readFileSync(absPath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function validateDslInProcess(dsl: Record<string, any>) {
  const schemaResult = validateDSL(dsl);
  const errors = [...schemaResult.errors];

  const boxIds = new Set<string>((dsl.elements?.boxes || []).map((b: any) => b.id));
  const pathIds = new Set<string>((dsl.elements?.paths || []).map((p: any) => p.id));
  const dotIds = new Set<string>((dsl.elements?.dots || []).map((d: any) => d.id));
  const imageIds = new Set<string>((dsl.elements?.images || []).map((i: any) => i.id));

  for (const p of dsl.elements?.paths || []) {
    if (p.from && !boxIds.has(String(p.from).split('.')[0])) {
      errors.push(`[elements.paths.${p.id}.from]: Referenced box "${p.from}" does not exist.`);
    }
    if (p.to && !boxIds.has(String(p.to).split('.')[0])) {
      errors.push(`[elements.paths.${p.id}.to]: Referenced box "${p.to}" does not exist.`);
    }
  }

  for (const [idx, scene] of (dsl.scenes || []).entries()) {
    for (const id of scene.activeElements?.boxes || []) {
      if (!boxIds.has(id)) errors.push(`[scenes[${idx}].activeElements.boxes]: Unknown box "${id}".`);
    }
    for (const id of scene.activeElements?.paths || []) {
      if (!pathIds.has(id)) errors.push(`[scenes[${idx}].activeElements.paths]: Unknown path "${id}".`);
    }
    for (const id of scene.activeElements?.dots || []) {
      if (!dotIds.has(id)) errors.push(`[scenes[${idx}].activeElements.dots]: Unknown dot "${id}".`);
    }
    for (const id of scene.activeElements?.images || []) {
      if (!imageIds.has(id)) errors.push(`[scenes[${idx}].activeElements.images]: Unknown image "${id}".`);
    }
    for (const callout of scene.activeElements?.callouts || []) {
      if (callout.targetBoxId && !boxIds.has(callout.targetBoxId)) {
        errors.push(`[scenes[${idx}].activeElements.callouts.${callout.id}]: Unknown targetBoxId "${callout.targetBoxId}".`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    fieldErrors: schemaResult.fieldErrors || {}
  };
}

function escapeHtmlText(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function assembleStandaloneHtml(
  rawDsl: Record<string, any>,
  projectDir: string,
  bundledJs: string,
  cssContent: string
): string {
  const dsl = JSON.parse(JSON.stringify(rawDsl)) as Record<string, any>;

  if (dsl.asset?.url) {
    dsl.asset.url = inlineLocalAssetUri(dsl.asset.url, projectDir, 'image');
  }
  if (Array.isArray(dsl.elements?.images)) {
    for (const img of dsl.elements.images) {
      img.url = inlineLocalAssetUri(img.url, projectDir, 'image');
    }
  }
  if (Array.isArray(dsl.audio?.tracks)) {
    for (const track of dsl.audio.tracks) {
      track.url = inlineLocalAssetUri(track.url, projectDir, 'audio');
    }
  }

  const title = String(dsl.meta?.title || 'FocusFlow Standalone Showcase');
  const bgColor = String(dsl.meta?.theme?.bg || '#0a0e17');
  const lang = String(dsl.meta?.lang || (/[\u4e00-\u9fa5]/.test(title) ? 'zh-CN' : 'en'));
  const showWatermark = dsl.meta?.branding?.mode !== 'NONE';
  const serializedDsl = JSON.stringify(dsl, null, 2).replaceAll('</script>', '<\\/script>');
  const safeBundledJs = bundledJs.replaceAll('</script>', '<\\/script>');

  return `<!DOCTYPE html>
<html lang="${escapeHtmlText(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtmlText(title)}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      width: 100vw;
      height: 100vh;
      background: ${escapeHtmlText(bgColor)};
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    #app {
      width: 100%;
      height: 100%;
    }
    ${cssContent}

    .ff-watermark-badge {
      --ff-watermark-y: 0px;
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 40;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 4px 10px 4px 5px;
      border-radius: 9999px;
      background: rgba(10, 14, 23, 0.78);
      border: 1px solid rgba(56, 189, 248, 0.22);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.04);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      text-decoration: none;
      user-select: none;
      cursor: pointer;
      opacity: 0.82;
      transform: translateY(var(--ff-watermark-y));
      transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .ff-watermark-badge:hover {
      opacity: 1;
      background: rgba(13, 20, 36, 0.92);
      border-color: rgba(56, 189, 248, 0.55);
      transform: translateY(calc(var(--ff-watermark-y) - 1.5px));
    }
    .ff-watermark-logo-box {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: rgba(56, 189, 248, 0.12);
      border: 1px solid rgba(56, 189, 248, 0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ff-watermark-label { display: flex; align-items: baseline; gap: 4px; line-height: 1; white-space: nowrap; }
    .ff-watermark-prefix { font-size: 10.5px; font-weight: 400; color: rgba(148, 163, 184, 0.85); }
    .ff-watermark-brand {
      font-size: 11px;
      font-weight: 700;
      background: linear-gradient(135deg, #38bdf8 0%, #818cf8 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
  </style>
</head>
<body>
  <div id="app"></div>
  ${
    showWatermark
      ? `<a href="https://tumio-ltd.github.io/focusflow/" target="_blank" rel="noopener noreferrer" class="ff-watermark-badge" data-testid="focusflow-watermark-badge" title="FocusFlow">
    <div class="ff-watermark-logo-box">${WATERMARK_SVG_LOGO}</div>
    <span class="ff-watermark-label">
      <span class="ff-watermark-prefix">Powered by</span>
      <span class="ff-watermark-brand">FocusFlow</span>
    </span>
  </a>`
      : ''
  }
  <script>
${safeBundledJs}
  </script>
  <script>
    (function() {
      const dsl = ${serializedDsl};
      const PlayerClass = window.FocusFlow?.FocusFlowPlayer || window.FocusFlowPlayer;
      if (PlayerClass) {
        window.player = new PlayerClass({
          container: '#app',
          dsl: dsl,
          basePath: './',
          debug: false,
          showHUDButton: false
        });
      } else {
        console.error('[FocusFlow] FocusFlowPlayer class not found in window.');
      }
    })();
  </script>
</body>
</html>`;
}

export async function handleExportHtml(
  store: ProjectStore,
  params: z.infer<typeof ExportHtmlSchema>
) {
  const projectDir = store.resolveProjectDir(params.projectId);
  const configPath = path.join(projectDir, 'config.json');

  if (!fs.existsSync(configPath)) {
    throw new Error(`Project configuration not found at: ${configPath}`);
  }

  const dsl = store.loadDsl(params.projectId);

  // Step 1: In-process DSL & referential integrity validation (zero repo-root dependency)
  Logger.info(`Running in-process DSL validation for: ${params.projectId}`);
  const report = validateDslInProcess(dsl);
  if (!report.valid) {
    return {
      success: false,
      error: 'Pre-export validation failed. Please correct DSL errors first.',
      validationReport: report
    };
  }

  // Step 2: Assemble standalone HTML from packaged @focusflow/player assets
  const { bundlePath, cssPath } = resolvePlayerAssets();
  const bundledJs = fs.readFileSync(bundlePath, 'utf-8');
  const cssContent = fs.readFileSync(cssPath, 'utf-8');

  const outPath = params.outputPath
    ? path.resolve(process.cwd(), params.outputPath)
    : path.join(projectDir, 'dist', 'standalone.html');

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  Logger.info(`Building standalone HTML in-process to: ${outPath}`);
  const standaloneHtml = assembleStandaloneHtml(dsl, projectDir, bundledJs, cssContent);
  fs.writeFileSync(outPath, standaloneHtml, 'utf-8');

  const stat = fs.statSync(outPath);

  return {
    success: true,
    projectId: params.projectId,
    htmlPath: outPath,
    fileSize: stat.size,
    fileSizeFormatted: `${(stat.size / 1024 / 1024).toFixed(2)} MB`,
    scenesCount: dsl.scenes?.length || 0,
    title: dsl.meta?.title || 'FocusFlow Presentation'
  };
}

function resolveRenderScriptPath(): { scriptPath: string; cwd: string } | null {
  const envScript = process.env.FOCUSFLOW_RENDER_SCRIPT?.trim();
  if (envScript && fs.existsSync(envScript)) {
    return { scriptPath: path.resolve(envScript), cwd: path.dirname(path.resolve(envScript)) };
  }
  const repoRoot = findOptionalRepoRoot();
  if (repoRoot) {
    const candidate = path.join(repoRoot, 'scripts', 'render-video.mjs');
    if (fs.existsSync(candidate)) {
      return { scriptPath: candidate, cwd: repoRoot };
    }
  }
  return null;
}

export async function handleExportVideo(
  store: ProjectStore,
  params: z.infer<typeof ExportVideoSchema>
) {
  const projectDir = store.resolveProjectDir(params.projectId);
  const configPath = path.join(projectDir, 'config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error(`Project configuration not found at: ${configPath}`);
  }

  const resolvedRunner = resolveRenderScriptPath();
  if (!resolvedRunner) {
    return {
      success: false,
      code: 'ERR_RENDER_SCRIPT_UNAVAILABLE',
      error:
        'Headless video rendering script (scripts/render-video.mjs) is not available in this external working directory.',
      suggestion:
        'Use focusflow_export_html to build a standalone HTML bundle directly, or set FOCUSFLOW_REPO_ROOT / FOCUSFLOW_RENDER_SCRIPT to a FocusFlow workspace with Playwright and FFmpeg installed.'
    };
  }

  const outPath = params.outputPath
    ? path.resolve(process.cwd(), params.outputPath)
    : path.join(projectDir, 'dist', 'showcase.mp4');

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const fps = params.fps || 60;
  const resolution = params.resolution || '1080p';
  const timeoutMs = (params.timeoutSeconds || 180) * 1000;

  Logger.info(`Starting headless video rendering: ${outPath} (${resolution} @ ${fps}fps)`);
  const startTime = Date.now();

  const renderResult = await runSubprocessSafe(
    process.execPath,
    [resolvedRunner.scriptPath, projectDir, '-o', outPath, '--fps', String(fps), '--resolution', resolution],
    { cwd: resolvedRunner.cwd },
    timeoutMs
  );

  const renderTimeMs = Date.now() - startTime;

  if (renderResult.timedOut) {
    return {
      success: false,
      error: `Video rendering timed out after ${params.timeoutSeconds} seconds.`,
      renderTimeMs
    };
  }

  if (renderResult.code !== 0 || !fs.existsSync(outPath)) {
    return {
      success: false,
      error: `Video rendering failed with exit code ${renderResult.code}`,
      stderr: renderResult.stderr,
      renderTimeMs
    };
  }

  const stat = fs.statSync(outPath);

  return {
    success: true,
    projectId: params.projectId,
    videoPath: outPath,
    fileSize: stat.size,
    fileSizeFormatted: `${(stat.size / 1024 / 1024).toFixed(2)} MB`,
    fps,
    resolution,
    renderTimeMs
  };
}
