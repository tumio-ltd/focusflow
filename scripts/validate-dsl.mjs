#!/usr/bin/env node

/**
 * FocusFlow DSL Static Linter & Validator
 * High-speed (< 50ms) offline static checker for FocusFlow DSL (config.json).
 * Validates JSON schema, referential integrity, camera safety bounds, and asset URLs.
 * Supports structured JSON diagnostics output via `--json` flag for AI Agent self-healing.
 *
 * Usage: node scripts/validate-dsl.mjs <path-to-config.json> [--json]
 * Example: node scripts/validate-dsl.mjs examples/overlay-demo/config.json --json
 */

import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const isJson = args.includes('--json');
const targetArg = args.find((a) => !a.startsWith('--'));

if (!targetArg) {
  if (isJson) {
    console.log(
      JSON.stringify(
        {
          valid: false,
          errorsCount: 1,
          warningsCount: 0,
          errors: [
            {
              code: 'ERR_USAGE',
              field: 'arguments',
              message: 'Missing path to config.json',
              suggestion: 'Usage: node scripts/validate-dsl.mjs <path-to-config.json> [--json]'
            }
          ],
          warnings: []
        },
        null,
        2
      )
    );
  } else {
    console.log('\x1b[33mUsage: node scripts/validate-dsl.mjs <path-to-config.json> [--json]\x1b[0m');
  }
  process.exit(1);
}

const configPath = path.resolve(process.cwd(), targetArg);

if (!fs.existsSync(configPath)) {
  if (isJson) {
    console.log(
      JSON.stringify(
        {
          valid: false,
          errorsCount: 1,
          warningsCount: 0,
          errors: [
            {
              code: 'ERR_FILE_NOT_FOUND',
              field: 'filePath',
              message: `File not found: ${configPath}`,
              suggestion: 'Ensure the file path is correct and accessible.'
            }
          ],
          warnings: []
        },
        null,
        2
      )
    );
  } else {
    console.error(`\x1b[31m✖ File not found: ${configPath}\x1b[0m`);
  }
  process.exit(1);
}

const startTime = performance.now();
const structuredErrors = [];
const structuredWarnings = [];

function addError(code, field, message, suggestion = '') {
  structuredErrors.push({ code, field, message, suggestion });
}

function addWarning(code, field, message, suggestion = '') {
  structuredWarnings.push({ code, field, message, suggestion });
}

// 1. JSON Syntax Check
let dsl;
try {
  const content = fs.readFileSync(configPath, 'utf-8');
  dsl = JSON.parse(content);
} catch (err) {
  if (isJson) {
    console.log(
      JSON.stringify(
        {
          valid: false,
          errorsCount: 1,
          warningsCount: 0,
          errors: [
            {
              code: 'ERR_JSON_PARSE',
              field: 'syntax',
              message: `JSON Parse Error: ${err.message}`,
              suggestion: 'Ensure the file content is valid RFC 8259 JSON format.'
            }
          ],
          warnings: []
        },
        null,
        2
      )
    );
  } else {
    console.error(`\x1b[31m✖ JSON Parse Error: ${err.message}\x1b[0m`);
  }
  process.exit(1);
}

if (!dsl || typeof dsl !== 'object' || Array.isArray(dsl)) {
  if (isJson) {
    console.log(
      JSON.stringify(
        {
          valid: false,
          errorsCount: 1,
          warningsCount: 0,
          errors: [
            {
              code: 'ERR_INVALID_ROOT',
              field: 'root',
              message: 'DSL must be a valid JSON object.',
              suggestion: 'Root must be a JSON object with meta, asset, elements, scenes.'
            }
          ],
          warnings: []
        },
        null,
        2
      )
    );
  } else {
    console.error('\x1b[31m✖ DSL must be a valid JSON object.\x1b[0m');
  }
  process.exit(1);
}

// 2. Meta Validation
if (!dsl.meta) {
  addError('ERR_MISSING_META', 'meta', 'Missing top-level "meta" object.', 'Add a "meta" object with title and viewport.');
} else {
  if (!dsl.meta.title) {
    addWarning('WARN_MISSING_TITLE', 'meta.title', 'meta.title is empty or missing.', 'Add a descriptive title to meta.');
  }
  if (!dsl.meta.viewport || typeof dsl.meta.viewport.width !== 'number' || typeof dsl.meta.viewport.height !== 'number') {
    addError(
      'ERR_INVALID_VIEWPORT',
      'meta.viewport',
      'meta.viewport must specify numeric "width" and "height" (e.g. 1920x1080).',
      'Set meta.viewport to { width: 1920, height: 1080 } matching native resolution.'
    );
  }
}

const viewportW = dsl.meta?.viewport?.width || 1920;
const viewportH = dsl.meta?.viewport?.height || 1080;

// 3. Asset Validation
if (!dsl.asset) {
  addError('ERR_MISSING_ASSET', 'asset', 'Missing top-level "asset" object.', 'Add an "asset" object specifying url, width, and height.');
} else {
  if (!dsl.asset.url) {
    addError('ERR_MISSING_ASSET_URL', 'asset.url', 'asset.url is required.', 'Specify asset.url (relative path "./assets/..." or https:// URL).');
  } else if (dsl.asset.url.startsWith('data:')) {
    if (dsl.asset.url.length > 400000) {
      addWarning(
        'WARN_MASSIVE_BASE64',
        'asset.url',
        `asset.url contains a massive Base64 Data URI (${(dsl.asset.url.length / 1024).toFixed(1)} KB).`,
        'Use local relative file paths (e.g. "./assets/arch.png") or HTTP URLs to avoid token exhaustion and bloated files.'
      );
    }
  } else if (!dsl.asset.url.startsWith('http://') && !dsl.asset.url.startsWith('https://')) {
    const baseDir = path.dirname(configPath);
    const resolvedPath = path.resolve(baseDir, dsl.asset.url);
    if (!fs.existsSync(resolvedPath)) {
      addWarning(
        'WARN_ASSET_NOT_FOUND',
        'asset.url',
        `Local asset file not found on disk at: ${resolvedPath}`,
        'Verify relative asset file exists or check path capitalization.'
      );
    }
  }

  if (typeof dsl.asset.width !== 'number' || typeof dsl.asset.height !== 'number') {
    addWarning('WARN_ASSET_DIMENSIONS', 'asset.width/height', 'asset.width or asset.height is missing or non-numeric.', 'Provide numeric pixel dimensions.');
  }
}

// 4. Elements & Referential Integrity
const elements = dsl.elements || {};
const boxIds = new Set();
const pathIds = new Set();
const dotIds = new Set();
const imageIds = new Set();

// 4.1 Boxes
if (Array.isArray(elements.boxes)) {
  elements.boxes.forEach((box, idx) => {
    const fieldPath = `elements.boxes[${idx}]`;
    if (!box.id) {
      addError('ERR_BOX_MISSING_ID', fieldPath, `elements.boxes[${idx}] is missing an "id".`, 'Provide a unique string id.');
      return;
    }
    if (boxIds.has(box.id)) {
      addError('ERR_DUPLICATE_BOX_ID', `${fieldPath}.id`, `Duplicate box id "${box.id}".`, 'Ensure all box IDs are unique.');
    }
    boxIds.add(box.id);

    if (typeof box.x !== 'number' || typeof box.y !== 'number' || typeof box.width !== 'number' || typeof box.height !== 'number') {
      addError('ERR_BOX_INVALID_BOUNDS', `${fieldPath}.bounds`, `Box "${box.id}" has invalid bounds (x, y, width, height must all be numbers).`);
    } else {
      if (box.width <= 0 || box.height <= 0) {
        addError('ERR_BOX_NON_POSITIVE_SIZE', `${fieldPath}.size`, `Box "${box.id}" width and height must be positive numbers.`);
      }
      if (box.x + box.width > viewportW * 1.5 || box.y + box.height > viewportH * 1.5) {
        addWarning('WARN_BOX_OUT_OF_BOUNDS', `${fieldPath}.coordinates`, `Box "${box.id}" extends far beyond the canvas viewport.`);
      }
    }
  });
}

// 4.2 Paths
if (Array.isArray(elements.paths)) {
  elements.paths.forEach((p, idx) => {
    const fieldPath = `elements.paths[${idx}]`;
    if (!p.id) {
      addError('ERR_PATH_MISSING_ID', fieldPath, `elements.paths[${idx}] is missing an "id".`, 'Provide a unique string id for path.');
      return;
    }
    if (pathIds.has(p.id)) {
      addError('ERR_DUPLICATE_PATH_ID', `${fieldPath}.id`, `Duplicate path id "${p.id}".`, 'Ensure all path IDs are unique.');
    }
    pathIds.add(p.id);

    if (!p.from || !p.to) {
      addError('ERR_PATH_MISSING_ENDPOINTS', `${fieldPath}`, `Path "${p.id}" must have both "from" and "to" fields.`);
      return;
    }

    const fromBoxId = p.from.split('.')[0];
    const toBoxId = p.to.split('.')[0];

    if (!boxIds.has(fromBoxId)) {
      addError('ERR_BROKEN_REFERENCE', `${fieldPath}.from`, `Path "${p.id}" refers to non-existent from-box "${fromBoxId}".`, 'Ensure from-box ID exists in elements.boxes.');
    }
    if (!boxIds.has(toBoxId)) {
      addError('ERR_BROKEN_REFERENCE', `${fieldPath}.to`, `Path "${p.id}" refers to non-existent to-box "${toBoxId}".`, 'Ensure to-box ID exists in elements.boxes.');
    }

    if (!p.from.includes('.') || !p.to.includes('.')) {
      addWarning(
        'WARN_IMPLICIT_ANCHORS',
        `${fieldPath}`,
        `Path "${p.id}" does not specify explicit 8-way anchors (e.g. "${fromBoxId}.right" -> "${toBoxId}.left").`,
        'Explicit 8-way anchors provide optimal Bezier curves.'
      );
    }
  });
}

// 4.3 Dots & Images
if (Array.isArray(elements.dots)) {
  elements.dots.forEach((d) => {
    if (d.id) dotIds.add(d.id);
  });
}
if (Array.isArray(elements.images)) {
  elements.images.forEach((img) => {
    if (img.id) imageIds.add(img.id);
  });
}

// 5. Scenes & Camera Validation
if (!Array.isArray(dsl.scenes) || dsl.scenes.length === 0) {
  addError('ERR_MISSING_SCENES', 'scenes', 'DSL must contain a non-empty "scenes" array.', 'Add at least one scene object to scenes.');
} else {
  dsl.scenes.forEach((scene, sIdx) => {
    const sName = scene.title || scene.id || `Scene ${sIdx + 1}`;
    const scenePrefix = `scenes[${sIdx}]`;

    // Camera validation
    if (!scene.camera) {
      addError('ERR_MISSING_CAMERA', `${scenePrefix}.camera`, `[${sName}] Missing "camera" object.`, 'Provide camera { x, y, zoom, duration }.');
    } else {
      const { zoom = 1, x = 0, y = 0, duration = 1.2 } = scene.camera;

      if (typeof zoom !== 'number' || zoom < 0.1 || zoom > 10) {
        addError('ERR_INVALID_ZOOM', `${scenePrefix}.camera.zoom`, `[${sName}] Invalid camera.zoom (${zoom}). Recommended: 1.0 ~ 3.0.`);
      }

      if (Math.abs(x) > 60 || Math.abs(y) > 60) {
        addWarning(
          'WARN_CAMERA_OUT_OF_BOUNDS',
          `${scenePrefix}.camera`,
          `[${sName}] camera.x (${x}) or camera.y (${y}) is unusually large (> 60).`,
          'FocusFlow camera.x and camera.y are percentage offsets (-50 to +50) relative to image center (0,0 is center), NOT absolute pixels!'
        );
      }

      if (typeof duration !== 'number' || duration < 0) {
        addWarning('WARN_INVALID_DURATION', `${scenePrefix}.camera.duration`, `[${sName}] camera.duration should be a non-negative number of seconds.`);
      }
    }

    // Active Elements
    const active = scene.activeElements || {};
    if (Array.isArray(active.boxes)) {
      active.boxes.forEach((bId, bIdx) => {
        if (!boxIds.has(bId)) {
          addError(
            'ERR_BROKEN_REFERENCE',
            `${scenePrefix}.activeElements.boxes[${bIdx}]`,
            `[${sName}] activeElements.boxes references unknown box "${bId}".`,
            `Declare "${bId}" in elements.boxes or remove it from activeElements.`
          );
        }
      });
    }

    if (Array.isArray(active.paths)) {
      active.paths.forEach((pId, pIdx) => {
        if (!pathIds.has(pId)) {
          addError(
            'ERR_BROKEN_REFERENCE',
            `${scenePrefix}.activeElements.paths[${pIdx}]`,
            `[${sName}] activeElements.paths references unknown path "${pId}".`,
            `Declare "${pId}" in elements.paths or remove it from activeElements.`
          );
        }
      });
    }

    if (Array.isArray(active.callouts)) {
      active.callouts.forEach((callout, cIdx) => {
        const cId = callout.id || `callout-${cIdx}`;
        const targetId = callout.targetBoxId || callout.boxId;
        const calloutPrefix = `${scenePrefix}.activeElements.callouts[${cIdx}]`;

        if (!targetId) {
          addWarning('WARN_CALLOUT_NO_TARGET', calloutPrefix, `[${sName}] Callout "${cId}" has neither "targetBoxId" nor "boxId".`);
        } else if (!boxIds.has(targetId)) {
          addError(
            'ERR_BROKEN_REFERENCE',
            `${calloutPrefix}.targetBoxId`,
            `[${sName}] Callout "${cId}" targets non-existent box "${targetId}".`,
            `Target box "${targetId}" must exist in elements.boxes.`
          );
        }

        if (callout.boxId && !callout.targetBoxId) {
          addWarning(
            'WARN_CALLOUT_LEGACY_KEY',
            `${calloutPrefix}.boxId`,
            `[${sName}] Callout "${cId}" uses legacy "boxId".`,
            'Use "targetBoxId" to ensure leader-line rendering.'
          );
        }

        if (!callout.title) {
          addWarning('WARN_CALLOUT_MISSING_TITLE', `${calloutPrefix}.title`, `[${sName}] Callout "${cId}" is missing a "title".`);
        }
        if (!callout.desc && !callout.description) {
          addWarning('WARN_CALLOUT_MISSING_BODY', `${calloutPrefix}.desc`, `[${sName}] Callout "${cId}" is missing body text ("desc" / "description").`);
        }
      });
    }
  });
}

const elapsedMs = parseFloat((performance.now() - startTime).toFixed(1));

// Output logic
if (isJson) {
  const result = {
    valid: structuredErrors.length === 0,
    errorsCount: structuredErrors.length,
    warningsCount: structuredWarnings.length,
    errors: structuredErrors,
    warnings: structuredWarnings,
    meta: {
      title: dsl.meta?.title || 'Untitled',
      viewport: { width: viewportW, height: viewportH },
      scenesCount: dsl.scenes?.length || 0,
      boxesCount: boxIds.size,
      pathsCount: pathIds.size
    },
    elapsedMs
  };
  console.log(JSON.stringify(result, null, 2));
  process.exit(structuredErrors.length === 0 ? 0 : 1);
}

// Human-friendly terminal output
console.log('\n============================================================');
console.log(`🔍 FocusFlow DSL Validation Report (${elapsedMs} ms)`);
console.log(`📁 File: ${path.basename(configPath)}`);
console.log('============================================================\n');

if (structuredErrors.length > 0) {
  console.log(`\x1b[31m✖ Found ${structuredErrors.length} Critical Error(s):\x1b[0m`);
  structuredErrors.forEach((err, i) => {
    console.log(`  ${i + 1}. \x1b[31m[${err.code}] ${err.message}\x1b[0m`);
    if (err.field) console.log(`     Field: ${err.field}`);
    if (err.suggestion) console.log(`     Tip:   ${err.suggestion}`);
  });
  console.log('');
}

if (structuredWarnings.length > 0) {
  console.log(`\x1b[33m⚠ Found ${structuredWarnings.length} Warning(s) & Optimization Tip(s):\x1b[0m`);
  structuredWarnings.forEach((warn, i) => {
    console.log(`  ${i + 1}. \x1b[33m[${warn.code}] ${warn.message}\x1b[0m`);
    if (warn.field) console.log(`     Field: ${warn.field}`);
    if (warn.suggestion) console.log(`     Tip:   ${warn.suggestion}`);
  });
  console.log('');
}

if (structuredErrors.length === 0) {
  console.log(`\x1b[32m✔ DSL Syntax & Structure Valid!\x1b[0m`);
  console.log(`  • Title: "${dsl.meta?.title || 'Untitled'}"`);
  console.log(`  • Scenes: ${dsl.scenes?.length || 0} step(s)`);
  console.log(`  • Boxes: ${boxIds.size} defined`);
  console.log(`  • Paths: ${pathIds.size} defined`);
  console.log(`\n\x1b[32m🎉 Ready for Standalone Packaging & Video Rendering.\x1b[0m\n`);
  process.exit(0);
} else {
  console.log(`\x1b[31m❌ Validation Failed with ${structuredErrors.length} error(s). Please fix before packaging.\x1b[0m\n`);
  process.exit(1);
}
