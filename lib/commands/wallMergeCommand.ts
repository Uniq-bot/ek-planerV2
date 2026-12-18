import { nanoid } from "nanoid";
import { wallOverlapError } from "@/lib/geometry/wallOverlap";
import { planWallMerge, type WallMergeResult } from "@/lib/geometry/precisionDrag";
import { createCompositeCommand } from "@/lib/history/historyManager";
import { createAddObjectsCommand, createUpdateObjectsCommand } from "./historyCommands";
import { useEditorStore } from "@/store/editorStore";
import type { HistoryCommand } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { PlanObject, WallObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";

/** Draw complete walls. Reuse a shared run or extend its host without cutting it into pieces. */
export function createDrawWallsCommand(objects: PlanObject[], label: string): HistoryCommand | null {
  const { project } = useProjectStore.getState();
  let existing = project.objects;
  const additions: PlanObject[] = [];
  for (const object of objects) {
    if (object.type === "wall") {
      const merge = planWallMerge(object, object, existing, project.activeFloorId, project.layers, null, "draw");
      if (merge.kind === "merge") {
        const host = existing.find(({ id }) => id === merge.wallId)!;
        const extended = merge.objects.find(({ id }) => id === merge.wallId)!;
        if (extended.width > host.width) existing = merge.objects;
        continue;
      }
    }
    additions.push(object);
  }

  const add = additions.length ? createAddObjectsCommand(additions, label) : null;
  if (existing === project.objects) return add;

  // A draft has no stored source to remove. Only the host and its attachments change.
  const updates = existing.flatMap((after, index) => {
    const before = project.objects[index];
    return before === after ? [] : [{ id: before.id, before, after }];
  });
  const extend = createUpdateObjectsCommand(updates, "Extend wall");
  return createCompositeCommand(label, add ? [extend, add] : [extend], "create");
}

export function createWallMergeCommand(
  before: ProjectData,
  source: WallObject,
  merge: Extract<WallMergeResult, { kind: "merge" }>,
): HistoryCommand {
  const beforeById = new Map(before.objects.map((object) => [object.id, object]));
  const replacements = new Map(merge.objects
    .filter((object) => beforeById.get(object.id) !== object)
    .map((object) => [object.id, object]));
  const sourceIndex = before.objects.findIndex((object) => object.id === source.id);
  const floorId = source.floorId ?? before.activeFloorId;
  const applyMerge = (objects: PlanObject[]) => objects.flatMap((object) =>
    object.id === source.id ? [] : [replacements.get(object.id) ?? object],
  );

  const applyObjects = (objects: PlanObject[], selectedId: string) => {
    const store = useProjectStore.getState();
    if (store.project.id !== before.id) return;
    store.setObjects(objects);
    if (store.project.activeFloorId === floorId) {
      useEditorStore.getState().setSelectedIds([selectedId]);
    }
  };

  return {
    id: nanoid(8),
    label: "Merge walls",
    validate: () => {
      const { project } = useProjectStore.getState();
      if (project.id !== before.id ||
          !project.objects.some((object) => object.id === source.id) ||
          !project.objects.some((object) => object.id === merge.wallId)) {
        return "Both walls must still exist to merge.";
      }
      return wallOverlapError(applyMerge(project.objects), new Set([merge.wallId]), project.activeFloorId);
    },
    execute: () => applyObjects(applyMerge(useProjectStore.getState().project.objects), merge.wallId),
    undo: () => {
      const objects = useProjectStore.getState().project.objects.map((object) =>
        replacements.has(object.id) ? beforeById.get(object.id) ?? object : object);
      objects.splice(sourceIndex, 0, source);
      applyObjects(objects, source.id);
    },
  };
}
