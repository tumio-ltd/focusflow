/**
 * Camera Coordinate Math & Heuristics
 * FocusFlow camera.x and camera.y are percentage offsets (-50 to +50) relative to asset center.
 */

export interface BoxBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AssetDimensions {
  width: number;
  height: number;
}

export interface CalculatedCameraOffset {
  x: number;
  y: number;
}

/**
 * Calculates the percentage camera coordinates required to center a target bounding box.
 */
export function calculateCameraForBox(
  box: BoxBounds,
  asset: AssetDimensions
): CalculatedCameraOffset {
  const assetW = asset.width || 1920;
  const assetH = asset.height || 1080;

  const boxMidX = box.x + box.width / 2;
  const boxMidY = box.y + box.height / 2;

  const rawPercentX = ((boxMidX - assetW / 2) / assetW) * 100;
  const rawPercentY = ((boxMidY - assetH / 2) / assetH) * 100;

  // Clamp within safe camera bounds [-50, 50]
  const clampedX = Math.max(-50, Math.min(50, rawPercentX));
  const clampedY = Math.max(-50, Math.min(50, rawPercentY));

  return {
    x: Math.round(clampedX * 10) / 10,
    y: Math.round(clampedY * 10) / 10
  };
}
