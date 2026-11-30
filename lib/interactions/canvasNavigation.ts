import type { Point2D } from "@/types/objects";
import { zoomAroundScreenPoint } from "@/lib/geometry/viewport";
import type { WheelBehavior } from "@/store/preferencesStore";

export interface WheelNavigationInput {
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  pointerScreen: Point2D;
  currentPan: Point2D;
  currentZoom: number;
  wheelBehavior: WheelBehavior;
  zoomSensitivity: number;
}

export interface WheelNavigationOutput {
  zoom: number;
  pan: Point2D;
  mode: "zoom" | "fine-zoom" | "pan-horizontal" | "pan-vertical";
}

/**
 * Computes next zoom & pan state for wheel interactions:
 * - Mouse wheel: Zoom in/out (or vertical pan if wheelBehavior === 'pan')
 * - Ctrl/Cmd + mouse wheel: Fine zoom (precision zoom step)
 * - Shift + mouse wheel: Horizontal pan
 */
export function computeWheelNavigation(
  input: WheelNavigationInput
): WheelNavigationOutput {
  const {
    deltaX,
    deltaY,
    ctrlKey,
    metaKey,
    shiftKey,
    pointerScreen,
    currentPan,
    currentZoom,
    wheelBehavior,
    zoomSensitivity,
  } = input;

  const isMod = ctrlKey || metaKey;

  // Shift + mouse wheel -> horizontal pan (always)
  if (shiftKey && !isMod) {
    const primaryDelta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    return {
      zoom: currentZoom,
      pan: {
        x: currentPan.x - primaryDelta,
        y: currentPan.y,
      },
      mode: "pan-horizontal",
    };
  }

  // Pan mode when user prefers scroll-to-pan and isn't holding Ctrl/Cmd
  if (wheelBehavior === "pan" && !isMod) {
    return {
      zoom: currentZoom,
      pan: {
        x: currentPan.x - deltaX,
        y: currentPan.y - deltaY,
      },
      mode: "pan-vertical",
    };
  }

  // Ctrl/Cmd + mouse wheel -> fine zoom; plain wheel -> normal zoom
  const sens = Math.max(0.3, Math.min(2.5, zoomSensitivity));
  const baseStep = isMod ? 1 + 0.035 * sens : 1 + 0.12 * sens;
  const factor = deltaY < 0 ? baseStep : 1 / baseStep;

  const next = zoomAroundScreenPoint(
    currentPan,
    currentZoom,
    currentZoom * factor,
    pointerScreen
  );

  return {
    zoom: next.zoom,
    pan: next.pan,
    mode: isMod ? "fine-zoom" : "zoom",
  };
}

/**
 * Computes zoom-in-at-location result when user double-clicks on empty canvas.
 */
export function computeDoubleClickZoom(
  currentPan: Point2D,
  currentZoom: number,
  pointerScreen: Point2D,
  factor = 1.6
): { zoom: number; pan: Point2D } {
  return zoomAroundScreenPoint(
    currentPan,
    currentZoom,
    currentZoom * factor,
    pointerScreen
  );
}
