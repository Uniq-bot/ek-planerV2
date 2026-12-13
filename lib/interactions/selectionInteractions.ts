import { isDistributionBoard } from "@/lib/electrical/boardCircuits";
import { mmRound } from "@/lib/geometry/precision";
import { nanoid } from "nanoid";
import { isOpeningObject, type PlanObject } from "@/types/objects";
import type { Layer } from "@/types/project";
import { getObjectBoundingBox } from "@/lib/geometry/math";

export interface ClickSelectionParams {
  clickedObj: PlanObject;
  allObjects: PlanObject[];
  currentSelectedIds: string[];
  enteredGroupId: string | null;
  shiftKey: boolean;
  ctrlOrMetaKey: boolean;
}

export interface ClickSelectionResult {
  nextSelectedIds: string[];
  nextEnteredGroupId: string | null;
}

export function getGroupMemberIds(
  groupId: string,
  allObjects: PlanObject[]
): string[] {
  return allObjects
    .filter((o) => o.visible && o.groupId === groupId)
    .map((o) => o.id);
}

/**
 * Computes selection state for Left click, Shift+click, and Ctrl/Cmd+click inside groups.
 */
export function resolveClickSelection(
  params: ClickSelectionParams
): ClickSelectionResult {
  const {
    clickedObj,
    allObjects,
    currentSelectedIds,
    enteredGroupId,
    shiftKey,
    ctrlOrMetaKey,
  } = params;

  const isGrouped = Boolean(clickedObj.groupId);
  const insideThisGroup = isGrouped && enteredGroupId === clickedObj.groupId;

  // Ctrl/Cmd + click selects the individual object inside a group
  const targetIds =
    isGrouped && !ctrlOrMetaKey && !insideThisGroup
      ? getGroupMemberIds(clickedObj.groupId!, allObjects)
      : [clickedObj.id];

  const nextEnteredGroupId =
    ctrlOrMetaKey && isGrouped
      ? clickedObj.groupId!
      : insideThisGroup
      ? enteredGroupId
      : null;

  if (!shiftKey) {
    return {
      nextSelectedIds: targetIds,
      nextEnteredGroupId,
    };
  }

  const existingSet = new Set(currentSelectedIds);
  const allAlreadySelected = targetIds.every((id) => existingSet.has(id));
  if (allAlreadySelected) {
    return {
      nextSelectedIds: currentSelectedIds.filter((id) => !targetIds.includes(id)),
      nextEnteredGroupId,
    };
  }

  const merged = new Set([...currentSelectedIds, ...targetIds]);
  return {
    nextSelectedIds: Array.from(merged),
    nextEnteredGroupId,
  };
}

export interface MarqueeRectLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes selected object IDs for marquee drag (supports Shift+drag additive selection
 * and group expansion).
 */
export function resolveMarqueeSelection(params: {
  marquee: MarqueeRectLike;
  visibleObjects: PlanObject[];
  layers: Layer[];
  previousSelectedIds: string[];
  enteredGroupId: string | null;
  shiftKey: boolean;
}): string[] {
  const {
    marquee,
    visibleObjects,
    layers,
    previousSelectedIds,
    enteredGroupId,
    shiftKey,
  } = params;

  if (marquee.width <= 12 && marquee.height <= 12) {
    return shiftKey ? previousSelectedIds : [];
  }

  const layerMap = new Map(layers.map((l) => [l.id, l]));
  const mMinX = marquee.x;
  const mMaxX = marquee.x + marquee.width;
  const mMinY = marquee.y;
  const mMaxY = marquee.y + marquee.height;

  const hitSet = new Set<string>();
  for (const obj of visibleObjects) {
    if (obj.locked || layerMap.get(obj.layerId)?.locked) continue;
    const box = getObjectBoundingBox(obj);
    const intersects =
      box.maxX >= mMinX &&
      box.minX <= mMaxX &&
      box.maxY >= mMinY &&
      box.minY <= mMaxY;
    if (!intersects) continue;

    if (obj.groupId && obj.groupId !== enteredGroupId) {
      for (const memberId of getGroupMemberIds(obj.groupId, visibleObjects)) {
        hitSet.add(memberId);
      }
    } else {
      hitSet.add(obj.id);
    }
  }

  if (shiftKey) {
    return Array.from(new Set([...previousSelectedIds, ...hitSet]));
  }
  return Array.from(hitSet);
}

export function getSelectAllIds(objects: PlanObject[], layers: Layer[]): string[] {
  const layerMap = new Map(layers.map((l) => [l.id, l]));
  return objects
    .filter((o) => {
      if (!o.visible || o.locked) return false;
      const layer = layerMap.get(o.layerId);
      if (layer && (!layer.visible || layer.locked)) return false;
      return true;
    })
    .map((o) => o.id);
}

/**
 * Clones objects with fresh IDs and optional coordinate offset, preserving group relationships
 * under fresh group IDs.
 */
export function cloneObjectsWithOffset(
  sourceObjects: PlanObject[],
  offsetX = 250,
  offsetY = 250,
  suffix = " Copy"
): PlanObject[] {
  const groupMap = new Map<string, string>();
  const ids = new Map(sourceObjects.map(({ id }) => [id, nanoid(10)]));
  return sourceObjects.map((o) => {
    let nextGroupId = o.groupId;
    if (o.groupId) {
      if (!groupMap.has(o.groupId)) {
        groupMap.set(o.groupId, `grp-${nanoid(8)}`);
      }
      nextGroupId = groupMap.get(o.groupId);
    }
    return {
      ...o,
      id: ids.get(o.id)!,
      ...(o.type === "switch" ? { linkedLightIds: o.linkedLightIds?.flatMap((id) => ids.has(id) ? [ids.get(id)!] : []) } : {}),
      ...(isDistributionBoard(o) ? { boardCircuits: o.boardCircuits?.map((circuit) => ({
        ...circuit, pointIds: circuit.pointIds.flatMap((id) => ids.has(id) ? [ids.get(id)!] : []),
      })) } : {}),
      name: suffix ? `${o.name}${suffix}` : o.name,
      x: mmRound(o.x + offsetX),
      y: mmRound(o.y + offsetY),
      groupId: nextGroupId,
      ...(isOpeningObject(o) ? { hostWallId: null } : {}),
    } as PlanObject;
  });
}

export type ZOrderDirection = "forward" | "backward" | "front" | "back";

export function reorderObjectsByZ(
  objects: PlanObject[],
  selectedIds: string[],
  direction: ZOrderDirection
): PlanObject[] {
  if (selectedIds.length === 0) return objects;
  const selSet = new Set(selectedIds);
  const result = [...objects];

  if (direction === "front") {
    const rest = result.filter((o) => !selSet.has(o.id));
    const moved = result.filter((o) => selSet.has(o.id));
    return [...rest, ...moved];
  }

  if (direction === "back") {
    const moved = result.filter((o) => selSet.has(o.id));
    const rest = result.filter((o) => !selSet.has(o.id));
    return [...moved, ...rest];
  }

  if (direction === "forward") {
    for (let i = result.length - 2; i >= 0; i--) {
      if (selSet.has(result[i].id) && !selSet.has(result[i + 1].id)) {
        const tmp = result[i];
        result[i] = result[i + 1];
        result[i + 1] = tmp;
      }
    }
    return result;
  }

  // backward
  for (let i = 1; i < result.length; i++) {
    if (selSet.has(result[i].id) && !selSet.has(result[i - 1].id)) {
      const tmp = result[i];
      result[i] = result[i - 1];
      result[i - 1] = tmp;
    }
  }
  return result;
}
