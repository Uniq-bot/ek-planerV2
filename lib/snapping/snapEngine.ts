import { EDIT_INCREMENT_MM, mmRound } from "@/lib/geometry/precision";
import type { PlanObject, Point2D, WallObject } from "@/types/objects";
import { isWallObject } from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import { distanceBetween, getObjectBoundingBox, rotatePoint } from "@/lib/geometry/math";
import { findNearestHostWall, getWallEndpoints } from "@/lib/geometry/wall";
import { getWallArcPoints } from "@/lib/geometry/wallArc";

export type SnapKind = "endpoint" | "wall" | "alignment" | "grid";

/** Drawing and dragging precision is independent of the visible grid. */
export const DRAG_SNAP_GRID_MM = EDIT_INCREMENT_MM;

export interface SnapGuide {
  orientation: "vertical" | "horizontal";
  positionMm: number;
  startMm: number;
  endMm: number;
}

export interface SnapResult {
  point: Point2D;
  snapped: boolean;
  kinds: SnapKind[];
  guides: SnapGuide[];
  endpointHighlight?: Point2D;
  openingTooWide?: boolean;
  hostWall?: {
    wall: WallObject;
    offsetFromWallCenter: number;
    rotation: number;
    depth: number;
  };
}

export interface SnapOptions {
  rawPoint: Point2D;
  objects: PlanObject[];
  settings: ProjectSettings;
  effectiveScale: number;
  gridSizeMm?: number;
  excludeIds?: Set<string>;
  preferWallHosting?: boolean;
  openingWidthMm?: number;
  extraPoints?: Point2D[];
  /** Use screen-sized magnets at wall ends and curved joins during wall editing. */
  wallEndpointCapture?: boolean;
  /** Reject magnets that would collapse a wall being edited. */
  acceptsWallTarget?: (point: Point2D) => boolean;
}

export function computeSnap(options: SnapOptions): SnapResult {
  const {
    rawPoint,
    objects,
    settings,
    effectiveScale,
    gridSizeMm = settings.gridSizeMm,
    excludeIds,
    preferWallHosting = false,
    openingWidthMm,
    extraPoints = [],
    wallEndpointCapture = false,
    acceptsWallTarget,
  } = options;

  if (!settings.snapEnabled) {
    return { point: rawPoint, snapped: false, kinds: [], guides: [] };
  }

  // Geometry magnets must not pull a precision drawing point by centimetres.
  // Door/window hosting below remains an explicit attachment operation.
  const toleranceMm = Math.min(EDIT_INCREMENT_MM, 4 / Math.max(effectiveScale, 1e-4));
  const activeObjects = objects.filter(
    (o) => o.visible && !(excludeIds && excludeIds.has(o.id))
  );

  // 1. Wall hosting snap (for doors, windows, openings)
  if (preferWallHosting && settings.snapWall) {
    const captureMm = Math.max(toleranceMm * 2.2, 260);
    const hostMatch = findNearestHostWall(rawPoint, activeObjects, captureMm, true, openingWidthMm);
    if (hostMatch) {
      return {
        point: hostMatch.projected,
        snapped: true,
        kinds: ["wall"],
        guides: [],
        hostWall: {
          wall: hostMatch.wall,
          offsetFromWallCenter: hostMatch.offsetFromWallCenter,
          rotation: hostMatch.rotation,
          depth: hostMatch.wall.depth,
        },
      };
    }
    if (openingWidthMm !== undefined && findNearestHostWall(rawPoint, activeObjects, captureMm)) {
      return { point: rawPoint, snapped: false, kinds: [], guides: [], openingTooWide: true };
    }
  }

  // 2. Endpoint snapping (wall endpoints, object corners, active polyline points)
  if (settings.snapEndpoint) {
    const candidates: Point2D[] = [...extraPoints];
    for (const obj of activeObjects) {
      if (wallEndpointCapture && !isWallObject(obj)) continue;
      if (isWallObject(obj) || obj.type === "line" || obj.type === "beam") {
        const { start, end } = getWallEndpoints(obj as WallObject);
        candidates.push(start, end);
      } else if (obj.type === "fence") {
        for (const point of obj.path) candidates.push(rotatePoint({ x: obj.x + point.x * obj.width * (obj.flippedX ? -1 : 1), y: obj.y + point.y * obj.depth * (obj.flippedY ? -1 : 1) }, obj.rotation, obj));
      } else if (obj.type === "room" || obj.type === "rectangle") {
        const box = getObjectBoundingBox(obj);
        candidates.push(
          { x: box.minX, y: box.minY },
          { x: box.maxX, y: box.minY },
          { x: box.maxX, y: box.maxY },
          { x: box.minX, y: box.maxY }
        );
      }
    }

    let closestEndpoint: Point2D | null = null;
    let closestDist = wallEndpointCapture
      ? Math.min(300, 10 / Math.max(effectiveScale, 1e-4))
      : toleranceMm;
    for (const pt of candidates) {
      if (acceptsWallTarget && !acceptsWallTarget(pt)) continue;
      const d = distanceBetween(rawPoint, pt);
      if (d < closestDist) {
        closestDist = d;
        closestEndpoint = pt;
      }
    }

    if (closestEndpoint) {
      return {
        point: closestEndpoint,
        snapped: true,
        kinds: ["endpoint"],
        guides: [],
        endpointHighlight: closestEndpoint,
      };
    }
  }

  // 3. In a wall gesture, pull a nearby visible curved edge to the same
  // sampled centerline used by the junction builder. A true circular projection
  // can miss those segments by a few millimetres and leave an open joint.
  if (wallEndpointCapture && settings.snapWall && !preferWallHosting) {
    const extraReachMm = Math.min(200, 8 / Math.max(effectiveScale, 1e-4));
    let closest: Point2D | undefined;
    let closestDistance = Infinity;
    for (const wall of activeObjects) {
      if (!isWallObject(wall) || !wall.arcSagittaMm) continue;
      const reach = wall.depth / 2 + extraReachMm;
      if (distanceBetween(rawPoint, wall) > wall.width / 2 + Math.abs(wall.arcSagittaMm) + reach) continue;
      const points = getWallArcPoints(wall);
      if (points.length < 3) continue;
      const first = points[0], last = points[points.length - 1];
      const capRadius = Math.min(Math.max(wall.depth / 2, extraReachMm), wall.width / 4);
      if (Math.min(distanceBetween(rawPoint, first), distanceBetween(rawPoint, last)) <= capRadius) continue;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const lengthSquared = dx * dx + dy * dy;
        if (!lengthSquared) continue;
        const t = Math.max(0, Math.min(1, ((rawPoint.x - a.x) * dx + (rawPoint.y - a.y) * dy) / lengthSquared));
        const target = { x: a.x + t * dx, y: a.y + t * dy };
        // Only the endpoint toggle controls magnets around the curved wall caps.
        if (Math.min(distanceBetween(target, first), distanceBetween(target, last)) <= Math.min(wall.depth / 2, wall.width / 4)) continue;
        const distance = distanceBetween(rawPoint, target);
        if (distance <= reach && distance < closestDistance && (!acceptsWallTarget || acceptsWallTarget(target))) {
          closest = target;
          closestDistance = distance;
        }
      }
    }
    if (closest) {
      return { point: closest, snapped: true, kinds: ["wall"], guides: [], endpointHighlight: closest };
    }
  }

  // Keep the existing precision behavior for all other tools and targets.
  if (settings.snapWall && !preferWallHosting) {
    const wallMatch = findNearestHostWall(rawPoint, activeObjects, toleranceMm * 0.75, true);
    if (wallMatch && wallMatch.distance <= toleranceMm && (!acceptsWallTarget || acceptsWallTarget(wallMatch.projected))) {
      return {
        point: wallMatch.projected,
        snapped: true,
        kinds: ["wall"],
        guides: [],
      };
    }
  }

  // 4. Alignment snapping (X and Y guides from existing endpoints & centers)
  let x = rawPoint.x;
  let y = rawPoint.y;
  let snappedX = false;
  let snappedY = false;
  const guides: SnapGuide[] = [];
  const kinds: SnapKind[] = [];

  if (settings.snapAlignment) {
    const alignAnchors: Point2D[] = [...extraPoints];
    for (const obj of activeObjects) {
      if (isWallObject(obj) || obj.type === "line" || obj.type === "beam") {
        const { start, end } = getWallEndpoints(obj as WallObject);
        alignAnchors.push(start, end, { x: obj.x, y: obj.y });
      } else {
        alignAnchors.push({ x: obj.x, y: obj.y });
      }
    }

    let bestDx = toleranceMm;
    let bestAnchorX: Point2D | null = null;
    let bestDy = toleranceMm;
    let bestAnchorY: Point2D | null = null;

    for (const anchor of alignAnchors) {
      const dx = Math.abs(rawPoint.x - anchor.x);
      if (dx < bestDx) {
        bestDx = dx;
        bestAnchorX = anchor;
      }
      const dy = Math.abs(rawPoint.y - anchor.y);
      if (dy < bestDy) {
        bestDy = dy;
        bestAnchorY = anchor;
      }
    }

    if (bestAnchorX) {
      x = bestAnchorX.x;
      snappedX = true;
      guides.push({
        orientation: "vertical",
        positionMm: x,
        startMm: Math.min(rawPoint.y, bestAnchorX.y) - 400,
        endMm: Math.max(rawPoint.y, bestAnchorX.y) + 400,
      });
    }

    if (bestAnchorY) {
      y = bestAnchorY.y;
      snappedY = true;
      guides.push({
        orientation: "horizontal",
        positionMm: y,
        startMm: Math.min(rawPoint.x, bestAnchorY.x) - 400,
        endMm: Math.max(rawPoint.x, bestAnchorY.x) + 400,
      });
    }

    if (snappedX || snappedY) {
      kinds.push("alignment");
    }
  }

  // 5. Grid snapping on any remaining unsnapped axis
  if (settings.snapGrid && gridSizeMm > 0) {
    const step = Math.min(gridSizeMm, EDIT_INCREMENT_MM);
    if (!snappedX) {
      x = Math.round(rawPoint.x / step) * step;
      snappedX = true;
    }
    if (!snappedY) {
      y = Math.round(rawPoint.y / step) * step;
      snappedY = true;
    }
    if (!kinds.includes("grid")) {
      kinds.push("grid");
    }
  }

  return {
    point: { x: mmRound(x), y: mmRound(y) },
    snapped: kinds.length > 0,
    kinds,
    guides,
  };
}
