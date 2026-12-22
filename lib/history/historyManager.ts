import { nanoid } from "nanoid";
import {
  isMeasurementObject,
  isWallObject,
  type MeasurementObject,
  type PlanObject,
  type Point2D,
} from "@/types/objects";
import { distanceBetween, midpoint } from "@/lib/geometry/math";
import { mmRound } from "@/lib/geometry/precision";
import { getWallEndpoints } from "@/lib/geometry/wall";
import type { HistoryCategory, HistoryCommand } from "@/store/historyStore";
import { useHistoryStore } from "@/store/historyStore";

export interface HistoryEntryView {
  id: string;
  label: string;
  timestamp: number;
  category: HistoryCategory;
  status: "applied" | "undone";
  index: number;
}

export function getHistoryTimeline(): {
  past: HistoryEntryView[];
  future: HistoryEntryView[];
} {
  const { past, future } = useHistoryStore.getState();
  return {
    past: past.map((cmd, index) => ({
      id: cmd.id,
      label: cmd.label,
      timestamp: cmd.timestamp ?? Date.now(),
      category: cmd.category ?? "edit",
      status: "applied",
      index,
    })),
    future: future.map((cmd, index) => ({
      id: cmd.id,
      label: cmd.label,
      timestamp: cmd.timestamp ?? Date.now(),
      category: cmd.category ?? "edit",
      status: "undone",
      index,
    })),
  };
}

export function formatHistoryTime(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function createCompositeCommand(
  label: string,
  commands: HistoryCommand[],
  category: HistoryCategory = "edit"
): HistoryCommand {
  return {
    id: nanoid(8),
    label,
    category,
    timestamp: Date.now(),
    validate: () => {
      for (const command of commands) {
        const error = command.validate?.();
        if (error) return error;
      }
      return null;
    },
    execute: () => {
      for (const c of commands) c.execute();
    },
    undo: () => {
      for (let i = commands.length - 1; i >= 0; i--) {
        commands[i].undo();
      }
    },
  };
}

export function resolveReferencedAnchorPoint(
  obj: PlanObject,
  anchor: "start" | "end" | "center"
): Point2D {
  if (anchor === "center") {
    return { x: obj.x, y: obj.y };
  }
  if (isWallObject(obj) || obj.type === "line" || obj.type === "beam") {
    const ep = getWallEndpoints({
      x: obj.x,
      y: obj.y,
      width: obj.width,
      rotation: obj.rotation,
    });
    return anchor === "start" ? ep.start : ep.end;
  }
  return { x: obj.x, y: obj.y };
}

/**
 * Recomputes a MeasurementObject's endpoints and width when any referenced geometry changes.
 */
export function buildSyncedMeasurementPatch(
  dim: MeasurementObject,
  updatedObjectsById: Map<string, PlanObject>
): Partial<MeasurementObject> | null {
  if (!dim.attachedRefs || dim.attachedRefs.length === 0 || dim.points.length < 2) {
    return null;
  }

  let changed = false;
  const worldPoints: Point2D[] = dim.points.map((p) => ({
    x: dim.x + p.x,
    y: dim.y + p.y,
  }));

  for (const ref of dim.attachedRefs) {
    const target = updatedObjectsById.get(ref.objectId);
    if (!target || ref.pointIndex < 0 || ref.pointIndex >= worldPoints.length) {
      continue;
    }
    const nextAnchor = resolveReferencedAnchorPoint(target, ref.anchor);
    if (
      Math.abs(worldPoints[ref.pointIndex].x - nextAnchor.x) > 0.1 ||
      Math.abs(worldPoints[ref.pointIndex].y - nextAnchor.y) > 0.1
    ) {
      worldPoints[ref.pointIndex] = nextAnchor;
      changed = true;
    }
  }

  if (!changed) return null;

  if (dim.type === "linear-dimension" && worldPoints.length >= 2) {
    const p0 = worldPoints[0];
    const p1 = worldPoints[1];
    const dx = Math.abs(p1.x - p0.x);
    const dy = Math.abs(p1.y - p0.y);
    worldPoints[1] = dx >= dy ? { x: p1.x, y: p0.y } : { x: p0.x, y: p1.y };
  }

  const center = midpoint(worldPoints[0], worldPoints[1]);
  const width = Math.max(10, mmRound(distanceBetween(worldPoints[0], worldPoints[1])));
  return {
    x: center.x,
    y: center.y,
    width,
    points: worldPoints.map((pt) => ({ x: pt.x - center.x, y: pt.y - center.y })),
  };
}

export function findReferencedMeasurementUpdates(
  updatedObjectsMap: Map<string, PlanObject>,
  allObjects: PlanObject[]
): Array<{
  id: string;
  before: Partial<MeasurementObject>;
  after: Partial<MeasurementObject>;
}> {
  const results: Array<{
    id: string;
    before: Partial<MeasurementObject>;
    after: Partial<MeasurementObject>;
  }> = [];

  for (const obj of allObjects) {
    if (!isMeasurementObject(obj) || !obj.attachedRefs?.length) continue;
    if (updatedObjectsMap.has(obj.id)) continue;
    const after = buildSyncedMeasurementPatch(obj, updatedObjectsMap);
    if (after) {
      results.push({
        id: obj.id,
        before: { x: obj.x, y: obj.y, width: obj.width, points: obj.points },
        after,
      });
    }
  }

  return results;
}
