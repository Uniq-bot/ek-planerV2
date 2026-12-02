import type { Point2D, StructureObject } from "@/types/objects";
import { offsetPolygon } from "@/lib/geometry/insetPolygon";

export type StairFootprintSource = Pick<
  StructureObject,
  "width" | "depth" | "stairShape" | "stepCount" | "stepDepthMm" | "landingCount" | "spiralOuterRadiusMm" | "centralPoleEnabled" | "centralPoleRadiusMm" | "stairOpeningShape"
>;

function circlePolygon(radiusMm: number, segments = 48): Point2D[] {
  return Array.from({ length: segments }, (_, index) => {
    const angle = index * Math.PI * 2 / segments;
    return { x: radiusMm * Math.cos(angle), y: radiusMm * Math.sin(angle) };
  });
}

/** Returns the local plan outline of the treads, flights, and landings. */
export function stairFootprintLocal(stair: StairFootprintSource): Point2D[] {
  const width = Math.max(1, stair.width);
  const depth = Math.max(1, stair.depth);
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const shape = stair.stairShape ?? "straight";

  if (shape === "spiral" || shape === "helical") {
    const radius = Math.max(350, stair.spiralOuterRadiusMm ?? Math.min(width, depth) / 2);
    return circlePolygon(radius);
  }

  if (shape === "l-shaped") {
    const turn = Math.min(width, depth) / 2;
    return [
      { x: -halfWidth, y: -halfDepth },
      { x: halfWidth, y: -halfDepth },
      { x: halfWidth, y: halfDepth },
      { x: halfWidth - turn, y: halfDepth },
      { x: halfWidth - turn, y: -halfDepth + turn },
      { x: -halfWidth, y: -halfDepth + turn },
    ];
  }

  if (shape === "u-shaped") {
    const turn = Math.min(width, depth) / 2;
    const centralGap = Math.min(200, depth * 0.2);
    return [
      { x: -halfWidth, y: -halfDepth },
      { x: halfWidth, y: -halfDepth },
      { x: halfWidth, y: halfDepth },
      { x: -halfWidth, y: halfDepth },
      { x: -halfWidth, y: centralGap / 2 },
      { x: halfWidth - turn, y: centralGap / 2 },
      { x: halfWidth - turn, y: -centralGap / 2 },
      { x: -halfWidth, y: -centralGap / 2 },
    ];
  }

  if (shape === "ladder") {
    const start = { x: -halfWidth * 0.72, y: halfDepth * 0.72 };
    const end = { x: halfWidth * 0.72, y: -halfDepth * 0.72 };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const halfRungWidth = Math.min(width, depth) * 0.12 + 35;
    const ox = -dy / length * halfRungWidth;
    const oy = dx / length * halfRungWidth;
    return [
      { x: start.x + ox, y: start.y + oy },
      { x: end.x + ox, y: end.y + oy },
      { x: end.x - ox, y: end.y - oy },
      { x: start.x - ox, y: start.y - oy },
    ];
  }

  if (shape === "straight" || shape === "open-riser" || shape === "floating") {
    const count = Math.max(1, stair.stepCount ?? 12);
    const stride = width / count;
    const treadRun = Math.min(stride, stair.stepDepthMm && stair.stepDepthMm > 0 ? stair.stepDepthMm : stride);
    const firstCenter = -halfWidth + stride / 2;
    const lastCenter = halfWidth - stride / 2;
    const halfRun = treadRun * 0.47;
    return [
      { x: firstCenter - halfRun, y: -halfDepth },
      { x: lastCenter + halfRun, y: -halfDepth },
      { x: lastCenter + halfRun, y: halfDepth },
      { x: firstCenter - halfRun, y: halfDepth },
    ];
  }

  // Straight flights with landings and elevator shafts occupy their declared
  // footprint; the landing planes fill the spaces between their flights.
  return [
    { x: -halfWidth, y: -halfDepth },
    { x: halfWidth, y: -halfDepth },
    { x: halfWidth, y: halfDepth },
    { x: -halfWidth, y: halfDepth },
  ];
}

export function stairOpeningFootprintLocal(stair: StairFootprintSource, clearanceMm: number): Point2D[] {
  const clearance = Math.max(0, Number.isFinite(clearanceMm) ? clearanceMm : 0);
  const shape = stair.stairShape ?? "straight";
  if (shape === "spiral" || shape === "helical") {
    const outerRadius = Math.max(350, stair.spiralOuterRadiusMm ?? Math.min(stair.width, stair.depth) / 2);
    const poleRadius = stair.centralPoleEnabled === false ? 0 : Math.max(0, stair.centralPoleRadiusMm ?? 80);
    const radius = Math.max(outerRadius, poleRadius) + clearance;
    if (stair.stairOpeningShape === "square") {
      return [
        { x: -radius, y: -radius },
        { x: radius, y: -radius },
        { x: radius, y: radius },
        { x: -radius, y: radius },
      ];
    }
    return circlePolygon(radius);
  }
  const footprint = stairFootprintLocal(stair);
  if (shape === "u-shaped") {
    const centralGap = Math.min(200, Math.max(1, stair.depth) * 0.2);
    if (centralGap <= clearance * 2) {
      const bounds = polygonBounds(footprint);
      return [
        { x: -bounds.width / 2 - clearance, y: -bounds.depth / 2 - clearance },
        { x: bounds.width / 2 + clearance, y: -bounds.depth / 2 - clearance },
        { x: bounds.width / 2 + clearance, y: bounds.depth / 2 + clearance },
        { x: -bounds.width / 2 - clearance, y: bounds.depth / 2 + clearance },
      ];
    }
  }
  return offsetPolygon(footprint, -clearance);
}

export function transformStairLocalPolygon(
  points: Point2D[],
  x: number,
  y: number,
  rotationDeg: number
): Point2D[] {
  const rotation = rotationDeg * Math.PI / 180;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return points.map((point) => ({
    x: x + point.x * cos - point.y * sin,
    y: y + point.x * sin + point.y * cos,
  }));
}

export function polygonBounds(points: Point2D[]): { width: number; depth: number } {
  if (!points.length) return { width: 0, depth: 0 };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    depth: Math.max(...ys) - Math.min(...ys),
  };
}
