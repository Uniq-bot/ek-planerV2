import type { Point2D } from "@/types/objects";
import type { ToolId } from "@/types/tools";

export type PanTriggerResult =
  | { kind: "pan" }
  | { kind: "context-menu" }
  | { kind: "select-or-draw" };

/**
 * Classifies mouseDown pointer intent on the workspace stage.
 */
export function classifyMouseDownIntent(params: {
  button: number;
  activeTool: ToolId;
  isSpacePressed: boolean;
}): PanTriggerResult {
  const {
    button,
    activeTool,
    isSpacePressed,
  } = params;

  if (button === 2) {
    return { kind: "context-menu" };
  }

  // Middle mouse drag OR Space + left mouse drag OR Pan tool
  if (
    button === 1 ||
    (button === 0 && (isSpacePressed || activeTool === "pan"))
  ) {
    return { kind: "pan" };
  }

  return { kind: "select-or-draw" };
}

export function getCursorClassForState(params: {
  isPanning: boolean;
  isSpacePressed: boolean;
  activeTool: ToolId;
}): string {
  const { isPanning, isSpacePressed, activeTool } = params;
  if (isPanning) return "cursor-grabbing";
  if (isSpacePressed || activeTool === "pan") return "cursor-grab";
  if (activeTool === "select") return "cursor-default";
  if (activeTool === "text") return "cursor-text";
  return "cursor-crosshair";
}

export function getPointDelta(a: Point2D, b: Point2D): Point2D {
  return { x: b.x - a.x, y: b.y - a.y };
}
