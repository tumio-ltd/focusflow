import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { validateDSL } from '@focusflow/dsl';
import { calculateCameraForBox } from '../utils/cameraMath.js';
import { ProjectStore } from '../state/projectStore.js';
import { dispatchToolCall, TOOLS_LIST } from '../tools/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MCP_BIN_PATH = path.resolve(__dirname, '../../bin/focusflow-mcp.js');

describe('FocusFlow MCP Server - Unit & Integration Tests', () => {
  it('TOOLS_LIST contains all 10 defined MCP tools', () => {
    assert.strictEqual(TOOLS_LIST.length, 10);
    const names = TOOLS_LIST.map((t) => t.name);
    assert.deepStrictEqual(names, [
      'focusflow_create_project',
      'focusflow_add_scene',
      'focusflow_inherit_scene',
      'focusflow_add_box',
      'focusflow_add_callout',
      'focusflow_add_route',
      'focusflow_export_html',
      'focusflow_export_video',
      'focusflow_set_variant',
      'focusflow_inspect_project'
    ]);
  });

  describe('Camera Math Heuristic', () => {
    it('calculates center camera offset correctly for centered box', () => {
      const box = { x: 860, y: 440, width: 200, height: 200 };
      const asset = { width: 1920, height: 1080 };
      const camera = calculateCameraForBox(box, asset);
      assert.strictEqual(camera.x, 0);
      assert.strictEqual(camera.y, 0);
    });

    it('calculates camera offset for top-left quadrant', () => {
      const box = { x: 100, y: 100, width: 200, height: 100 };
      const asset = { width: 1920, height: 1080 };
      const camera = calculateCameraForBox(box, asset);
      assert.ok(camera.x < 0, 'Camera X should be shifted left');
      assert.ok(camera.y < 0, 'Camera Y should be shifted up');
      assert.ok(camera.x >= -50 && camera.x <= 50);
      assert.ok(camera.y >= -50 && camera.y <= 50);
    });

    it('clamps coordinates to safe [-50, 50] boundary', () => {
      const box = { x: 5000, y: 5000, width: 100, height: 100 };
      const asset = { width: 1920, height: 1080 };
      const camera = calculateCameraForBox(box, asset);
      assert.strictEqual(camera.x, 50);
      assert.strictEqual(camera.y, 50);
    });
  });

  describe('End-to-End MCP Tools Workflow Flow', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-mcp-test-'));
    const store = new ProjectStore(tempDir);

    it('1. focusflow_create_project initializes project directory and default scene', async () => {
      const res = await dispatchToolCall(store, 'focusflow_create_project', {
        title: 'E2E Test Architecture',
        imageUrl: './assets/arch.png',
        viewportWidth: 1920,
        viewportHeight: 1080
      });

      assert.ok(res.projectId);
      assert.strictEqual(res.projectDir, res.projectPath, 'projectDir alias must match projectPath');
      assert.strictEqual(res.meta.title, 'E2E Test Architecture');
      assert.strictEqual(res.scenesCount, 1);
      assert.ok(store.projectExists(res.projectId));

      const dsl = store.loadDsl(res.projectId);
      assert.strictEqual(dsl.meta.viewport.width, 1920);
      assert.strictEqual(dsl.scenes.length, 1);
      assert.strictEqual(dsl.scenes[0].id, 'scene-0');
    });

    it('2. focusflow_add_box registers box and assigns to scene', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      const res = await dispatchToolCall(store, 'focusflow_add_box', {
        projectId,
        id: 'box-gateway',
        x: 150,
        y: 200,
        width: 300,
        height: 180,
        label: 'API Gateway',
        sceneIndices: [0],
        theme: 'accent'
      });

      assert.strictEqual(res.boxId, 'box-gateway');
      assert.deepStrictEqual(res.activatedScenes, [0]);

      const dsl = store.loadDsl(projectId);
      assert.strictEqual(dsl.elements.boxes.length, 1);
      assert.strictEqual(dsl.scenes[0].activeElements.boxes[0], 'box-gateway');
    });

    it('3. focusflow_add_callout fails on non-existent box (referential integrity)', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      await assert.rejects(
        async () => {
          await dispatchToolCall(store, 'focusflow_add_callout', {
            projectId,
            targetBoxId: 'non-existent-box',
            title: 'Ghost',
            description: 'This must fail',
            sceneIndex: 0
          });
        },
        /Referential Integrity Error/
      );
    });

    it('4. focusflow_add_callout succeeds when attaching to existing box with purple theme', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      const res = await dispatchToolCall(store, 'focusflow_add_callout', {
        projectId,
        targetBoxId: 'box-gateway',
        title: 'Ingress Controller',
        description: 'Rate limiting and JWT validation',
        direction: 'right',
        theme: 'purple',
        sceneIndex: 0
      });

      assert.ok(res.calloutId);
      assert.strictEqual(res.targetBoxId, 'box-gateway');

      const dsl = store.loadDsl(projectId);
      assert.strictEqual(dsl.scenes[0].activeElements.callouts.length, 1);
      assert.strictEqual(dsl.scenes[0].activeElements.callouts[0].targetBoxId, 'box-gateway');
      assert.strictEqual(dsl.scenes[0].activeElements.callouts[0].theme, 'purple');
    });

    it('5. focusflow_add_scene with focusBoxId automatically computes camera center', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      // Add a second box
      await dispatchToolCall(store, 'focusflow_add_box', {
        projectId,
        id: 'box-order',
        x: 800,
        y: 500,
        width: 250,
        height: 150,
        label: 'Order Service',
        sceneIndices: []
      });

      // Add scene focusing on box-order
      const res = await dispatchToolCall(store, 'focusflow_add_scene', {
        projectId,
        title: '02 Order Processing Close-up',
        focusBoxId: 'box-order',
        camera: { zoom: 1.6, duration: 1.2 }
      });

      assert.strictEqual(res.sceneIndex, 1);
      assert.strictEqual(res.autoFocusedBox?.id, 'box-order');
      assert.ok(res.camera.x !== undefined);
      assert.ok(res.camera.y !== undefined);

      const dsl = store.loadDsl(projectId);
      assert.strictEqual(dsl.scenes.length, 2);
      assert.deepStrictEqual(dsl.scenes[1].activeElements.boxes, ['box-order']);
    });

    it('5b. focusflow_add_scene automatically injects pre-registered boxes (Plan B Reactive)', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      // Pre-register box-payment declaring sceneIndices: [2] BEFORE Scene 2 is created
      await dispatchToolCall(store, 'focusflow_add_box', {
        projectId,
        id: 'box-payment',
        x: 1200,
        y: 500,
        width: 200,
        height: 120,
        label: 'Payment Gateway',
        sceneIndices: [2],
        theme: 'green'
      });

      // Now create Scene 2 without explicit focusBoxId
      const res = await dispatchToolCall(store, 'focusflow_add_scene', {
        projectId,
        title: '03 Payment Settlement Pipeline'
      });

      assert.strictEqual(res.sceneIndex, 2);
      assert.ok(res.activatedBoxes.includes('box-payment'), 'Pre-registered box-payment must be reactively activated in Scene 2');

      const dsl = store.loadDsl(projectId);
      assert.strictEqual(dsl.scenes.length, 3);
      assert.ok(dsl.scenes[2].activeElements.boxes.includes('box-payment'));
    });

    it('6. focusflow_inherit_scene inherits prior active elements', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      const res = await dispatchToolCall(store, 'focusflow_inherit_scene', {
        projectId,
        targetSceneIndex: 1,
        sourceSceneIndex: 0
      });

      assert.strictEqual(res.targetSceneIndex, 1);
      const dsl = store.loadDsl(projectId);
      // Now scene 1 contains both box-order and inherited box-gateway
      assert.ok(dsl.scenes[1].activeElements.boxes.includes('box-gateway'));
      assert.ok(dsl.scenes[1].activeElements.boxes.includes('box-order'));
      assert.strictEqual(dsl.scenes[1].activeElements.callouts.length, 1);
    });

    it('7. focusflow_add_route connects boxes with Bezier flow', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      const res = await dispatchToolCall(store, 'focusflow_add_route', {
        projectId,
        fromBoxId: 'box-gateway.right',
        toBoxId: 'box-order.left',
        label: 'gRPC 15k QPS',
        style: 'solid',
        animated: true,
        sceneIndex: 1
      });

      assert.ok(res.pathId);
      const dsl = store.loadDsl(projectId);
      assert.strictEqual(dsl.elements.paths.length, 1);
      assert.strictEqual(dsl.scenes[1].activeElements.paths[0], res.pathId);
    });

    it('8. focusflow_set_variant registers simulation overrides and binds scene', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];
      const before = store.loadDsl(projectId);
      const pathId = before.elements.paths[0].id;

      const res = await dispatchToolCall(store, 'focusflow_set_variant', {
        projectId,
        id: 'failover-drill',
        name: 'Primary Node Failover',
        preset: 'failover-drill',
        elementOverrides: [
          { elementId: 'box-order', tone: 'danger', effect: 'alert-flash', badge: 'DOWN' }
        ],
        pathOverrides: [{ pathId, flowMode: 'cut', tone: 'danger' }],
        sceneIndices: [1]
      });

      assert.strictEqual(res.variantId, 'failover-drill');
      assert.deepStrictEqual(res.boundScenes, [1]);
      const dsl = store.loadDsl(projectId);
      assert.strictEqual(dsl.meta.variants.length, 1);
      assert.strictEqual(dsl.scenes[1].variantId, 'failover-drill');
    });

    it('9. focusflow_inspect_project returns compact structural summary', async () => {
      const projects = fs.readdirSync(tempDir);
      const projectId = projects[0];

      const res = await dispatchToolCall(store, 'focusflow_inspect_project', {
        projectId
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.elements.boxes.length, 3);
      assert.strictEqual(res.elements.paths.length, 1);
      assert.strictEqual(res.scenes.length, 3);
      assert.strictEqual(res.variants.length, 1);
    });
  });

  describe('Phase 4 Authoring, Out-of-Repo HTML Export & Stdio JSON-RPC Purity', () => {
    it('authoring Phase 4 project with emerald/rose/pink, multiFocus, and variants passes validateDSL', async () => {
      const externalCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-mcp-ext-'));
      const store = new ProjectStore(path.join(externalCwd, '.focusflow', 'projects'));
      const originalCwd = process.cwd();

      try {
        process.chdir(externalCwd);
        const created = await dispatchToolCall(store, 'focusflow_create_project', {
          title: 'Phase 4 Cinematic Topology',
          imageUrl: './assets/arch.png',
          viewportWidth: 1920,
          viewportHeight: 1080,
          motionProfile: 'cinematic',
          backdrop: 'blueprint-dark',
          cinematic3D: { enabled: true, maxTiltAngle: 5, parallaxStrength: 1.2 }
        });

        // Write a tiny local image asset inside project dir
        const projAssetsDir = path.join(created.projectDir, 'assets');
        fs.mkdirSync(projAssetsDir, { recursive: true });
        fs.writeFileSync(path.join(projAssetsDir, 'arch.png'), Buffer.from('89504e470d0a1a0a', 'hex'));

        await dispatchToolCall(store, 'focusflow_add_box', {
          projectId: created.projectId,
          id: 'box-ingress',
          x: 160,
          y: 360,
          width: 240,
          height: 140,
          label: 'Ingress',
          sceneIndices: [0, 1],
          theme: 'emerald'
        });
        await dispatchToolCall(store, 'focusflow_add_box', {
          projectId: created.projectId,
          id: 'box-db',
          x: 1120,
          y: 380,
          width: 260,
          height: 160,
          label: 'Primary DB',
          sceneIndices: [1],
          theme: 'rose'
        });
        await dispatchToolCall(store, 'focusflow_add_box', {
          projectId: created.projectId,
          id: 'box-ai',
          x: 720,
          y: 180,
          width: 220,
          height: 120,
          label: 'AI Observer',
          sceneIndices: [1],
          theme: 'pink'
        });

        const sceneRes = await dispatchToolCall(store, 'focusflow_add_scene', {
          projectId: created.projectId,
          title: '02 Dual-Viewport Failover Drill',
          focusBoxId: 'box-db',
          camera: { zoom: 1.5, duration: 1.4, transitionCurve: 'parabolic' },
          multiFocus: {
            enabled: true,
            layout: 'split-vertical',
            primaryFocus: { boxId: 'box-db', label: 'Primary DB' },
            secondaryFocus: { boxId: 'box-ingress', label: 'Ingress', glassBackdropBlurPx: 14 }
          }
        });
        assert.strictEqual(sceneRes.sceneIndex, 1);

        await dispatchToolCall(store, 'focusflow_add_route', {
          projectId: created.projectId,
          fromBoxId: 'box-ingress.right',
          toBoxId: 'box-db.left',
          label: 'SQL Pool',
          style: 'pulse',
          animated: true,
          sceneIndex: 1
        });
        await dispatchToolCall(store, 'focusflow_add_callout', {
          projectId: created.projectId,
          targetBoxId: 'box-db',
          title: 'DB Quorum',
          description: 'Multi-AZ synchronous replication',
          direction: 'right',
          sceneIndex: 1,
          theme: 'pink'
        });
        await dispatchToolCall(store, 'focusflow_set_variant', {
          projectId: created.projectId,
          id: 'failover-drill',
          name: 'Failover Drill',
          preset: 'failover-drill',
          elementOverrides: [
            { elementId: 'box-db', tone: 'danger', effect: 'alert-flash', badge: 'DOWN' }
          ],
          pathOverrides: [{ pathId: 'path-box-ingress-box-db', flowMode: 'cut', tone: 'danger' }],
          sceneIndices: [1]
        });

        const dsl = store.loadDsl(created.projectId);
        assert.strictEqual(dsl.meta.motionProfile, 'cinematic');
        assert.strictEqual(dsl.meta.backdrop, 'blueprint-dark');
        assert.strictEqual(dsl.scenes[1].multiFocus.layout, 'split-vertical');
        assert.strictEqual(dsl.scenes[1].variantId, 'failover-drill');

        const validation = validateDSL(dsl);
        assert.strictEqual(
          validation.valid,
          true,
          `Expected valid DSL, got errors: ${validation.errors.join('; ')}`
        );

        const exportedHtml = await dispatchToolCall(store, 'focusflow_export_html', {
          projectId: created.projectId
        });
        assert.strictEqual(exportedHtml.success, true);
        assert.ok(fs.existsSync(exportedHtml.htmlPath), 'Standalone HTML must exist outside monorepo');
        const htmlContent = fs.readFileSync(exportedHtml.htmlPath, 'utf-8');
        assert.ok(htmlContent.includes('FocusFlowPlayer'), 'HTML must embed FocusFlowPlayer bundle');
        assert.ok(htmlContent.includes('data:image/png;base64,'), 'HTML must inline local asset');
        assert.ok(htmlContent.includes('"blueprint-dark"'), 'HTML must preserve Phase 4 backdrop');
        assert.ok(htmlContent.includes('"failover-drill"'), 'HTML must preserve simulation variants');

        const videoFallback = await dispatchToolCall(store, 'focusflow_export_video', {
          projectId: created.projectId
        });
        assert.strictEqual(videoFallback.success, false);
        assert.strictEqual(videoFallback.code, 'ERR_RENDER_SCRIPT_UNAVAILABLE');
      } finally {
        process.chdir(originalCwd);
        fs.rmSync(externalCwd, { recursive: true, force: true });
      }
    });

    it('real stdio JSON-RPC 2.0 transport runs cleanly outside repo with zero stdout pollution', async () => {
      const externalCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-mcp-stdio-'));
      try {
        const requests = [
          {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
              protocolVersion: '2024-11-05',
              capabilities: {},
              clientInfo: { name: 'mcp-test-client', version: '1.0.0' }
            }
          },
          { jsonrpc: '2.0', method: 'notifications/initialized' },
          { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
          {
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: {
              name: 'focusflow_create_project',
              arguments: {
                title: 'Stdio Purity Showcase',
                imageUrl: 'https://assets.tumio.site/focusflow/docs/focusflow_workflow_light_en.png',
                motionProfile: 'smooth'
              }
            }
          }
        ];

        const responses = await new Promise<Array<Record<string, any>>>((resolve, reject) => {
          const child = spawn(process.execPath, [MCP_BIN_PATH], {
            cwd: externalCwd,
            env: { ...process.env, FOCUSFLOW_LOG_LEVEL: 'info' },
            stdio: ['pipe', 'pipe', 'pipe']
          });

          const parsedMessages: Array<Record<string, any>> = [];
          let stdoutBuffer = '';

          const timer = setTimeout(() => {
            child.kill('SIGKILL');
            reject(new Error(`Stdio test timed out. Received ${parsedMessages.length} JSON-RPC responses.`));
          }, 10000);

          child.stdout.on('data', (chunk: Buffer) => {
            stdoutBuffer += chunk.toString('utf-8');
            const lines = stdoutBuffer.split('\n');
            stdoutBuffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const trimmed = rawLine.trim();
              if (!trimmed) continue;
              let msg: Record<string, any>;
              try {
                msg = JSON.parse(trimmed);
              } catch (err) {
                clearTimeout(timer);
                child.kill('SIGKILL');
                reject(new Error(`Non-JSON line leaked to stdout: "${trimmed}" (${err})`));
                return;
              }
              assert.strictEqual(msg.jsonrpc, '2.0', 'Every stdout line must be JSON-RPC 2.0');
              parsedMessages.push(msg);

              if (msg.id === 3) {
                clearTimeout(timer);
                child.stdin.end();
                child.kill('SIGTERM');
                resolve(parsedMessages);
              }
            }
          });

          child.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });

          for (const req of requests) {
            child.stdin.write(JSON.stringify(req) + '\n');
          }
        });

        const listToolsResp = responses.find((r) => r.id === 2);
        assert.ok(listToolsResp?.result?.tools, 'tools/list must return tools array');
        assert.strictEqual(listToolsResp.result.tools.length, 10, 'tools/list must expose 10 MCP tools');

        const createResp = responses.find((r) => r.id === 3);
        assert.strictEqual(createResp?.result?.isError, undefined);
        const createPayload = JSON.parse(createResp?.result?.content?.[0]?.text || '{}');
        assert.ok(createPayload.projectId);
        assert.strictEqual(createPayload.meta.motionProfile, 'smooth');
        assert.strictEqual(createPayload.meta.backdrop, 'obsidian');
      } finally {
        fs.rmSync(externalCwd, { recursive: true, force: true });
      }
    });
  });
});
