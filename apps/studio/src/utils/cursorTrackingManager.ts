import { CameraKinematics } from '@focusflow/player';
import type { DslScene } from '@focusflow/dsl';
import {
  condenseCursorTrajectoryToScenes,
  resolveCursorLookAtCamera,
  type CursorBoxBounds,
  type CursorSample,
  type CursorTrajectoryCondenseOptions,
} from './cameraMath';

export interface SpringCameraState {
  zoom: number;
  x: number;
  y: number;
  vZoom: number;
  vx: number;
  vy: number;
}

/**
 * Lightweight Cursor-Driven Auto-Zoom & LookAt Tracking Manager (ISSUE-16 Pillar 6).
 * Samples pointer coordinates, velocity, dwell time (>400ms), and Box hotspots,
 * integrating smooth spring-damped LookAt camera motion via CameraKinematics.
 */
export class CursorTrackingManager {
  private baseWidth = 1920;
  private baseHeight = 1080;
  private boxes: CursorBoxBounds[] = [];
  private active = false;
  private samples: CursorSample[] = [];
  private lastSampleTimeMs = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dwellStartTimeMs = 0;
  private dwellAnchorX = 0;
  private dwellAnchorY = 0;
  private dwellBoxId: string | undefined = undefined;
  private targetCamera: { zoom: number; x: number; y: number; targetBoxId?: string } = {
    zoom: 1.0,
    x: 0,
    y: 0,
  };
  private springState: SpringCameraState = {
    zoom: 1.0,
    x: 0,
    y: 0,
    vZoom: 0,
    vx: 0,
    vy: 0,
  };

  start(baseWidth = 1920, baseHeight = 1080, boxes: CursorBoxBounds[] = []): void {
    this.baseWidth = baseWidth > 0 ? baseWidth : 1920;
    this.baseHeight = baseHeight > 0 ? baseHeight : 1080;
    this.boxes = Array.isArray(boxes) ? boxes : [];
    this.active = true;
    this.reset();
  }

  updateContext(baseWidth: number, baseHeight: number, boxes: CursorBoxBounds[] = []): void {
    this.baseWidth = baseWidth > 0 ? baseWidth : 1920;
    this.baseHeight = baseHeight > 0 ? baseHeight : 1080;
    this.boxes = Array.isArray(boxes) ? boxes : [];
  }

  stop(): void {
    this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }

  reset(): void {
    this.samples = [];
    this.lastSampleTimeMs = 0;
    this.lastPointerX = this.baseWidth / 2;
    this.lastPointerY = this.baseHeight / 2;
    this.dwellStartTimeMs = 0;
    this.dwellAnchorX = this.lastPointerX;
    this.dwellAnchorY = this.lastPointerY;
    this.dwellBoxId = undefined;
    this.targetCamera = { zoom: 1.0, x: 0, y: 0 };
    this.springState = { zoom: 1.0, x: 0, y: 0, vZoom: 0, vx: 0, vy: 0 };
  }

  private findHitBoxId(canvasX: number, canvasY: number): string | undefined {
    for (const b of this.boxes) {
      if (!b) continue;
      if (canvasX >= b.x && canvasX <= b.x + b.width && canvasY >= b.y && canvasY <= b.y + b.height) {
        return b.id;
      }
    }
    return undefined;
  }

  recordPointerMove(
    canvasX: number,
    canvasY: number,
    nowMs: number = Date.now(),
    isOutside = false,
  ): CursorSample | null {
    if (!this.active) return null;

    const dtMs = this.lastSampleTimeMs > 0 ? Math.max(1, nowMs - this.lastSampleTimeMs) : 16;
    const dist = Math.hypot(canvasX - this.lastPointerX, canvasY - this.lastPointerY);
    const velocityPxPerSec = (dist / dtMs) * 1000;
    const hitBoxId = isOutside ? undefined : this.findHitBoxId(canvasX, canvasY);

    if (isOutside || this.dwellStartTimeMs <= 0) {
      this.dwellStartTimeMs = nowMs;
      this.dwellAnchorX = canvasX;
      this.dwellAnchorY = canvasY;
      this.dwellBoxId = hitBoxId;
    } else if (hitBoxId && hitBoxId === this.dwellBoxId) {
      // Box-level hysteresis: pointing around inside the same card keeps live zoom stable
      this.dwellAnchorX = canvasX;
      this.dwellAnchorY = canvasY;
    } else if (hitBoxId !== this.dwellBoxId) {
      this.dwellStartTimeMs = nowMs;
      this.dwellAnchorX = canvasX;
      this.dwellAnchorY = canvasY;
      this.dwellBoxId = hitBoxId;
    } else if (Math.hypot(canvasX - this.dwellAnchorX, canvasY - this.dwellAnchorY) > 24) {
      this.dwellStartTimeMs = nowMs;
      this.dwellAnchorX = canvasX;
      this.dwellAnchorY = canvasY;
    }

    const dwellMs = isOutside ? 0 : Math.max(0, nowMs - this.dwellStartTimeMs);
    this.lastPointerX = canvasX;
    this.lastPointerY = canvasY;
    this.lastSampleTimeMs = nowMs;

    const resolved = resolveCursorLookAtCamera(
      { canvasX, canvasY, velocityPxPerSec, dwellMs, isPointerDown: false, isOutside },
      this.boxes,
      this.baseWidth,
      this.baseHeight,
    );
    this.targetCamera = resolved;

    const sample: CursorSample = {
      timeMs: nowMs,
      canvasX,
      canvasY,
      velocityPxPerSec: Math.round(velocityPxPerSec),
      dwellMs: Math.round(dwellMs),
      isPointerDown: false,
      targetBoxId: resolved.targetBoxId,
      isOutside,
    };

    // Throttle stored history (~33ms) while keeping live spring target immediate
    const prev = this.samples[this.samples.length - 1];
    if (!prev || nowMs - prev.timeMs >= 32 || prev.isOutside !== isOutside) {
      this.samples.push(sample);
      if (this.samples.length > 3600) {
        this.samples.shift();
      }
    }
    return sample;
  }

  recordPointerDown(canvasX: number, canvasY: number, nowMs: number = Date.now()): CursorSample | null {
    if (!this.active) return null;

    this.dwellStartTimeMs = Math.min(this.dwellStartTimeMs || nowMs, nowMs - 450);
    this.dwellAnchorX = canvasX;
    this.dwellAnchorY = canvasY;
    this.dwellBoxId = this.findHitBoxId(canvasX, canvasY);
    this.lastPointerX = canvasX;
    this.lastPointerY = canvasY;
    this.lastSampleTimeMs = nowMs;

    const resolved = resolveCursorLookAtCamera(
      { canvasX, canvasY, velocityPxPerSec: 0, dwellMs: 500, isPointerDown: true, isOutside: false },
      this.boxes,
      this.baseWidth,
      this.baseHeight,
    );
    this.targetCamera = resolved;

    const sample: CursorSample = {
      timeMs: nowMs,
      canvasX,
      canvasY,
      velocityPxPerSec: 0,
      dwellMs: 500,
      isPointerDown: true,
      targetBoxId: resolved.targetBoxId,
      isOutside: false,
    };
    this.samples.push(sample);
    if (this.samples.length > 3600) {
      this.samples.shift();
    }
    return sample;
  }

  /**
   * Re-evaluate dwell progression while cursor stays stationary and advance spring physics.
   */
  stepSpring(dtSec = 1 / 60, nowMs?: number): SpringCameraState {
    if (this.active && typeof nowMs === 'number' && this.lastSampleTimeMs > 0) {
      const idleMs = Math.max(0, nowMs - this.lastSampleTimeMs);
      if (idleMs > 120) {
        const dwellMs = Math.max(0, nowMs - this.dwellStartTimeMs);
        const lastSample = this.samples[this.samples.length - 1];
        if (!lastSample?.isOutside) {
          this.targetCamera = resolveCursorLookAtCamera(
            {
              canvasX: this.lastPointerX,
              canvasY: this.lastPointerY,
              velocityPxPerSec: 0,
              dwellMs,
              isPointerDown: false,
              isOutside: false,
            },
            this.boxes,
            this.baseWidth,
            this.baseHeight,
          );
          if (dwellMs > 400 && lastSample && nowMs - lastSample.timeMs >= 160) {
            this.samples.push({
              timeMs: nowMs,
              canvasX: this.lastPointerX,
              canvasY: this.lastPointerY,
              velocityPxPerSec: 0,
              dwellMs: Math.round(dwellMs),
              isPointerDown: false,
              targetBoxId: this.targetCamera.targetBoxId,
              isOutside: false,
            });
          }
        }
      }
    }

    this.springState = CameraKinematics.stepSpringCamera(this.springState, this.targetCamera, dtSec, {
      omega: 10.5,
      maxZoom: 1.5,
    });
    return { ...this.springState };
  }

  getTargetCamera(): { zoom: number; x: number; y: number; targetBoxId?: string } {
    return { ...this.targetCamera };
  }

  getSamples(): CursorSample[] {
    return [...this.samples];
  }

  getCapturedSceneCount(options: Partial<CursorTrajectoryCondenseOptions> = {}): number {
    const clicks = this.samples.filter((s) => !!s.isPointerDown && !s.isOutside);
    if (clicks.length === 0) return 0;
    return this.condenseToScenes({ ...options, mode: 'clicks-only' }).length;
  }

  condenseToScenes(options: Partial<CursorTrajectoryCondenseOptions> = {}): DslScene[] {
    return condenseCursorTrajectoryToScenes(this.samples, {
      baseWidth: this.baseWidth,
      baseHeight: this.baseHeight,
      boxes: this.boxes,
      ...options,
    });
  }
}
