import type { Point2D } from "@/types/objects";
import type { BoundingBox } from "./math";

/** At zoom = 1 (100%), 1 meter (1000mm) = 100 CSS pixels */
export const BASE_PX_PER_MM = 0.1;
export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 10;

export function clampZoom(zoom: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

export function getEffectiveScale(zoom: number): number {
  return BASE_PX_PER_MM * zoom;
}

import { mmRound } from "./precision";

export function worldToScreen(
  worldPt: Point2D,
  pan: Point2D,
  zoom: number
): Point2D {
  const scale = getEffectiveScale(zoom);
  return {
    x: mmRound(worldPt.x * scale + pan.x),
    y: mmRound(worldPt.y * scale + pan.y),
  };
}

export function screenToWorld(
  screenPt: Point2D,
  pan: Point2D,
  zoom: number
): Point2D {
  const scale = getEffectiveScale(zoom);
  return {
    x: mmRound((screenPt.x - pan.x) / scale),
    y: mmRound((screenPt.y - pan.y) / scale),
  };
}

export function zoomAroundScreenPoint(
  currentPan: Point2D,
  currentZoom: number,
  nextZoomRaw: number,
  anchorScreenPt: Point2D
): { zoom: number; pan: Point2D } {
  const nextZoom = clampZoom(nextZoomRaw);
  const worldAnchor = screenToWorld(anchorScreenPt, currentPan, currentZoom);
  const nextScale = getEffectiveScale(nextZoom);
  return {
    zoom: nextZoom,
    pan: {
      x: anchorScreenPt.x - worldAnchor.x * nextScale,
      y: anchorScreenPt.y - worldAnchor.y * nextScale,
    },
  };
}

export function fitBoundsToViewport(
  bounds: BoundingBox | null,
  viewportWidth: number,
  viewportHeight: number,
  paddingPx = 72
): { zoom: number; pan: Point2D } {
  if (!bounds || viewportWidth <= 0 || viewportHeight <= 0) {
    return {
      zoom: 1,
      pan: { x: viewportWidth / 2, y: viewportHeight / 2 },
    };
  }

  const contentWidthMm = Math.max(bounds.width, 500);
  const contentHeightMm = Math.max(bounds.height, 500);

  const availW = Math.max(viewportWidth - paddingPx * 2, 100);
  const availH = Math.max(viewportHeight - paddingPx * 2, 100);

  const scaleX = availW / contentWidthMm;
  const scaleY = availH / contentHeightMm;
  const targetScale = Math.min(scaleX, scaleY);
  const zoom = clampZoom(Math.min(targetScale / BASE_PX_PER_MM, 2.5));
  const finalScale = getEffectiveScale(zoom);

  return {
    zoom,
    pan: {
      x: viewportWidth / 2 - bounds.centerX * finalScale,
      y: viewportHeight / 2 - bounds.centerY * finalScale,
    },
  };
}
