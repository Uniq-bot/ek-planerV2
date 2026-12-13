import { nanoid } from "nanoid";
import { wallOverlapError } from "@/lib/geometry/wallOverlap";
import type { WallMergeResult } from "@/lib/geometry/precisionDrag";
import { useEditorStore } from "@/store/editorStore";
import type { HistoryCommand } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { PlanObject, WallObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";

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
