import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const playerPkgDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(playerPkgDir, '..', '..');
const auditScript = path.join(repoRoot, 'scripts', 'audit-callouts.mjs');

function runAudit(args) {
  try {
    const stdout = execFileSync(process.execPath, [auditScript, ...args], {
      cwd: repoRoot,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { exitCode: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      exitCode: typeof err.status === 'number' ? err.status : 1,
      stdout: err.stdout ? String(err.stdout) : '',
      stderr: err.stderr ? String(err.stderr) : '',
    };
  }
}

function makeFixtureDsl(calloutPos) {
  return {
    meta: {
      title: 'Audit Fixture',
      viewport: { width: 1920, height: 1080, aspectRatio: '16:9' },
      controls: { showControls: true },
      branding: { mode: 'NONE' },
    },
    asset: { url: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"/>' },
    elements: {
      boxes: [
        { id: 'box-region', x: 32, y: 100, width: 920, height: 440 },
        { id: 'box-card', x: 140, y: 200, width: 420, height: 220 },
      ],
      images: [],
    },
    scenes: [
      {
        id: 'scene-0',
        title: 'Zoomed Q1',
        duration: 3000,
        camera: { zoom: 2.0, x: -24.5, y: -20.1 },
        activeElements: {
          boxes: ['box-region', 'box-card'],
          callouts: [
            {
              id: 'callout-test',
              targetBoxId: 'box-card',
              position: calloutPos,
              theme: 'accent',
              title: 'Collision Probe',
              desc: 'Short callout description to test safe placement.',
              style: { fontSize: 16, titleFontSize: 14, maxWidth: 360 },
            },
          ],
        },
      },
    ],
  };
}

describe('scripts/audit-callouts.mjs CLI auditor', () => {
  it('passes with exit code 0 and compact output on zero-collision DSL (math & headless DOM)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-audit-clean-'));
    try {
      const configPath = path.join(tmpDir, 'config.json');
      // Below box-card (bottom at y=420 -> vp ~734px), top=44.5% -> vp ~788px, zero collision
      fs.writeFileSync(configPath, JSON.stringify(makeFixtureDsl({ left: '7.5%', top: '44.5%' })), 'utf-8');

      const fastRes = runAudit([tmpDir, '--fast', '--no-ui']);
      assert.equal(fastRes.exitCode, 0, fastRes.stdout + fastRes.stderr);
      assert.match(fastRes.stdout, /✅ \[FocusFlow Audit\].*0 collisions\./);
      assert.ok(fastRes.stdout.length < 250);

      const domRes = runAudit([tmpDir, '--no-ui']);
      assert.equal(domRes.exitCode, 0, domRes.stdout + domRes.stderr);
      assert.match(domRes.stdout, /✅ \[FocusFlow Audit\].*0 collisions\./);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('detects collisions, stays under token budget, and recommends a self-healing coordinate that passes re-audit', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-audit-hit-'));
    try {
      const configPath = path.join(tmpDir, 'config.json');
      // Overlapping right inside box-card (x=140..560, y=200..420)
      fs.writeFileSync(configPath, JSON.stringify(makeFixtureDsl({ left: '10.0%', top: '24.0%' })), 'utf-8');

      const hitText = runAudit([tmpDir, '--fast', '--no-ui']);
      assert.equal(hitText.exitCode, 1);
      assert.match(hitText.stdout, /OVERLAP_BOX \[box-card\]/);
      assert.match(hitText.stdout, /SUGGEST: left=".*" top=".*"/);
      assert.ok(hitText.stdout.length < 400);

      const hitJsonRes = runAudit([tmpDir, '--fast', '--no-ui', '--json']);
      assert.equal(hitJsonRes.exitCode, 1);
      const report = JSON.parse(hitJsonRes.stdout);
      assert.equal(report.ok, false);
      assert.equal(report.errorsCount, 1);
      const sug = report.issues[0]?.suggestion;
      assert.ok(sug && sug.left && sug.top);

      // Apply recommended coordinate and verify both math and headless DOM pass cleanly
      fs.writeFileSync(configPath, JSON.stringify(makeFixtureDsl({ left: sug.left, top: sug.top })), 'utf-8');
      const healedFast = runAudit([tmpDir, '--fast', '--no-ui']);
      assert.equal(healedFast.exitCode, 0, healedFast.stdout + healedFast.stderr);
      const healedDom = runAudit([tmpDir, '--no-ui']);
      assert.equal(healedDom.exitCode, 0, healedDom.stdout + healedDom.stderr);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('audits multi-resolution real project bundles (.focusflow/projects) deterministically', () => {
    const ep02 = path.join(repoRoot, '.focusflow/projects/sobel-promo-ep02');
    if (fs.existsSync(ep02)) {
      const res = runAudit([ep02, '--fast', '--json']);
      const report = JSON.parse(res.stdout);
      assert.deepEqual(report.viewport, { width: 1920, height: 1080 });
      assert.deepEqual(report.languages, ['zh', 'en']);
      assert.equal(report.scenesChecked, 6);
      assert.ok(Array.isArray(report.issues));
    }

    const archZh = path.join(repoRoot, '.focusflow/projects/sobel-architecture-zh');
    if (fs.existsSync(archZh)) {
      const res = runAudit([archZh, '--fast', '--json']);
      const report = JSON.parse(res.stdout);
      assert.deepEqual(report.viewport, { width: 2560, height: 1560 });
      assert.equal(report.scenesChecked, 9);
    }
  });
});
