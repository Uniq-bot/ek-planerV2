import type { Point2D } from "@/types/objects";
import type { PlanReferenceImage } from "@/types/project";
import type { ToolId } from "@/types/tools";
import { getToolDefinition } from "@/types/tools";
import { distanceBetween, getObjectCorners } from "@/lib/geometry/math";
import { EXACT_WALL_ENDPOINT_TOLERANCE_MM } from "@/lib/geometry/wallJoins";
import { computeSnap, type SnapOptions, type SnapResult } from "./snapEngine";

export function closesLoop(points: Point2D[], end: Point2D) {
  return points.length >= 3 && distanceBetween(points[0], end) <= EXACT_WALL_ENDPOINT_TOLERANCE_MM;
}

function usesPlotCorners(tool: ToolId) {
  return tool === "plot" || tool === "aligned-dimension" || tool === "linear-dimension" ||
    tool === "area-measurement" || tool === "perimeter-measurement";
}

/** Map saved image fractions to the current position, including after a reference has moved. */
export function plotMeasurementCorners(tool: ToolId, image?: PlanReferenceImage): Point2D[] {
  if (!image?.visible || !image.plot || !usesPlotCorners(tool)) return [];
  return image.plot.boundary.map(({ x, y }) => ({
    x: image.x + x * image.widthMm,
    y: image.y + y * image.widthMm / image.aspectRatio,
  }));
}

/** Hover and click must pick the same node, even when a wall endpoint is closer. */
export function snapDrawingPoint(tool: ToolId, options: SnapOptions & { plotCorners?: Point2D[] }): SnapResult {
  const { rawPoint, extraPoints = [], effectiveScale, settings } = options;
  const outline = getToolDefinition(tool).interaction === "polyline";
  if ((outline || tool === "wall") && extraPoints.length >= 3) {
    const origin = extraPoints[0];
    // The visible start handle remains clickable for outlines with magnets off.
    const radius = settings.snapEnabled && settings.snapEndpoint ? 10 : outline ? 6 : 0;
    if (distanceBetween(rawPoint, origin) * effectiveScale <= radius) {
      return { point: origin, snapped: true, endpointHighlight: origin, guides: [], kinds: ["endpoint"] };
    }
  }
  if (settings.snapEnabled && settings.snapEndpoint && usesPlotCorners(tool)) {
    const corners = [...(options.plotCorners ?? [])];
    for (const obj of options.objects) {
      if (obj.type === "plot" && obj.visible && !options.excludeIds?.has(obj.id)) corners.push(...getObjectCorners(obj));
    }
    let closest: Point2D | undefined;
    let radius = 8;
    for (const corner of corners) {
      const distance = distanceBetween(rawPoint, corner) * effectiveScale;
      if (distance < radius) {
        radius = distance;
        closest = corner;
      }
    }
    if (closest) return { point: closest, snapped: true, endpointHighlight: closest, guides: [], kinds: ["endpoint"] };
  }
  return computeSnap({
    ...options,
    wallEndpointCapture: tool === "wall" || tool === "room" ? true
      : outline || tool === "floor-box" ? "outline" : false,
  });
}

/** Area tools close implicitly. Paths and linear measurements need a final segment. */
export function closedOutlinePoints(tool: ToolId, points: Point2D[]) {
  return tool === "path" || tool === "perimeter-measurement" ? [...points, points[0]] : points;
}
