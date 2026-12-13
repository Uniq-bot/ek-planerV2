import { mmRound } from "@/lib/geometry/precision";
import {
  isOpeningObject,
  isWallObject,
  type DoorSwingDirection,
  type PlanObject,
} from "@/types/objects";
import type { Layer, ProjectSettings } from "@/types/project";
import {
  getCombinedBoundingBox,
  normalizeAngleDeg,
  rotatePoint,
} from "@/lib/geometry/math";
import { applyNudgeDelta } from "@/lib/geometry/precision";
import { findNearestHostWall } from "@/lib/geometry/wall";
import type { ObjectUpdateEntry } from "@/lib/commands/historyCommands";

export function buildNudgeObjectUpdates(params: {
  selectedIds: string[];
  dxMm: number;
  dyMm: number;
  objects: PlanObject[];
  layers: Layer[];
  settings: ProjectSettings;
}): ObjectUpdateEntry[] {
  const { selectedIds, dxMm, dyMm, objects, layers, settings } = params;
  if (selectedIds.length === 0) return [];

  const layerMap = new Map(layers.map((l) => [l.id, l]));
  const selectedSet = new Set(selectedIds);

  const movable = objects.filter(
    (o) =>
      selectedSet.has(o.id) &&
      !o.locked &&
      !layerMap.get(o.layerId)?.locked
  );

  if (movable.length === 0) return [];

  return movable.map((obj) => {
    const nextPt = applyNudgeDelta({ x: obj.x, y: obj.y }, dxMm, dyMm, settings);

    if (
      isOpeningObject(obj) &&
      obj.hostWallId &&
      !selectedSet.has(obj.hostWallId)
    ) {
      const hostWall = objects.find((o) => o.id === obj.hostWallId);
      if (hostWall && isWallObject(hostWall)) {
        const match = findNearestHostWall(nextPt, [hostWall], 120, true, obj.width);
        if (match) {
          return {
            id: obj.id,
            before: {
              x: obj.x,
              y: obj.y,
              rotation: obj.rotation,
              depth: obj.depth,
              offsetFromWallCenter: obj.offsetFromWallCenter,
            },
            after: {
              x: match.projected.x,
              y: match.projected.y,
              rotation: match.rotation,
              depth: match.wall.depth,
              offsetFromWallCenter: match.offsetFromWallCenter,
            },
          };
        }
      }
      return {
        id: obj.id,
        before: { x: obj.x, y: obj.y, hostWallId: obj.hostWallId },
        after: { x: nextPt.x, y: nextPt.y, hostWallId: null },
      };
    }

    return {
      id: obj.id,
      before: { x: obj.x, y: obj.y },
      after: { x: nextPt.x, y: nextPt.y },
    };
  });
}

export function buildRotateSelectionUpdates(
  selectedObjects: PlanObject[],
  deltaDeg: number
): ObjectUpdateEntry[] {
  if (selectedObjects.length === 0) return [];

  if (selectedObjects.length === 1) {
    const obj = selectedObjects[0];
    const nextRot = Number(normalizeAngleDeg(obj.rotation + deltaDeg).toFixed(2));
    return [
      {
        id: obj.id,
        before: { rotation: obj.rotation },
        after: { rotation: nextRot },
      },
    ];
  }

  const bounds = getCombinedBoundingBox(selectedObjects);
  if (!bounds) return [];
  const center = { x: bounds.centerX, y: bounds.centerY };

  return selectedObjects.map((obj) => {
    const rotatedPos = rotatePoint({ x: obj.x, y: obj.y }, deltaDeg, center);
    const nextRot = Number(normalizeAngleDeg(obj.rotation + deltaDeg).toFixed(2));
    return {
      id: obj.id,
      before: { x: obj.x, y: obj.y, rotation: obj.rotation },
      after: {
        x: mmRound(rotatedPos.x),
        y: mmRound(rotatedPos.y),
        rotation: nextRot,
      },
    };
  });
}

function flipDoorSwing(
  swing: DoorSwingDirection,
  axis: "horizontal" | "vertical"
): DoorSwingDirection {
  if (axis === "horizontal") {
    const map: Record<DoorSwingDirection, DoorSwingDirection> = {
      "left-in": "right-in",
      "right-in": "left-in",
      "left-out": "right-out",
      "right-out": "left-out",
    };
    return map[swing];
  }
  const map: Record<DoorSwingDirection, DoorSwingDirection> = {
    "left-in": "left-out",
    "left-out": "left-in",
    "right-in": "right-out",
    "right-out": "right-in",
  };
  return map[swing];
}

export function buildFlipSelectionUpdates(
  selectedObjects: PlanObject[],
  axis: "horizontal" | "vertical"
): ObjectUpdateEntry[] {
  if (selectedObjects.length === 0) return [];
  const bounds = getCombinedBoundingBox(selectedObjects);
  const center = bounds
    ? { x: bounds.centerX, y: bounds.centerY }
    : { x: selectedObjects[0].x, y: selectedObjects[0].y };

  return selectedObjects.map((obj) => {
    const before: Partial<PlanObject> = {
      x: obj.x,
      y: obj.y,
      rotation: obj.rotation,
      flippedX: obj.flippedX,
      flippedY: obj.flippedY,
    };
    const after: Partial<PlanObject> = {};

    if (selectedObjects.length > 1) {
      if (axis === "horizontal") {
        after.x = mmRound(2 * center.x - obj.x);
      } else {
        after.y = mmRound(2 * center.y - obj.y);
      }
    }

    if (isOpeningObject(obj) && obj.type === "door") {
      (before as Record<string, unknown>).doorSwing = obj.doorSwing;
      (after as Record<string, unknown>).doorSwing = flipDoorSwing(
        obj.doorSwing,
        axis
      );
    } else if ("points" in obj && Array.isArray(obj.points)) {
      (before as Record<string, unknown>).points = obj.points;
      (after as Record<string, unknown>).points = obj.points.map((pt) =>
        axis === "horizontal"
          ? { x: -pt.x, y: pt.y }
          : { x: pt.x, y: -pt.y }
      );
    } else {
      if (axis === "horizontal") {
        after.flippedX = !obj.flippedX;
        after.rotation = Number(normalizeAngleDeg(-obj.rotation).toFixed(2));
      } else {
        after.flippedY = !obj.flippedY;
        after.rotation = Number(normalizeAngleDeg(180 - obj.rotation).toFixed(2));
      }
    }

    return { id: obj.id, before, after };
  });
}
