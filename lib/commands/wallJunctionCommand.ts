import { nanoid } from "nanoid";
import { splitWallJunctions } from "@/lib/geometry/wallJunctionSplits";
import type { HistoryCommand } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import type { PlanObject } from "@/types/objects";

/** Only the explicit Split at intersections action creates separate wall objects. */
export function splitExistingWallAtJunctions(wallId: string): HistoryCommand | null {
  const { project } = useProjectStore.getState();
  const objectIds = new Set([wallId]);
  const projectId = project.id;
  if (!splitWallJunctions(project.objects, objectIds, project.activeFloorId, project.layers).piecesAdded) return null;
  let restore: { originals: Map<string, PlanObject>; newIds: Set<string> } | null = null;
  return {
    id: nanoid(8), label: "Split walls at intersections",
    execute: () => {
      const { project } = useProjectStore.getState();
      if (project.id !== projectId) return;
      const split = splitWallJunctions(project.objects, objectIds, project.activeFloorId, project.layers);
      restore = null;
      if (!split.piecesAdded) return;
      const originalById = new Map(project.objects.map((obj) => [obj.id, obj]));
      const originals = new Map<string, PlanObject>();
      const newIds = new Set<string>();
      for (const item of split.objects) {
        const original = originalById.get(item.id);
        if (!original) newIds.add(item.id);
        else if (original !== item) originals.set(item.id, original);
      }
      restore = { originals, newIds };
      useProjectStore.getState().setObjects(split.objects);
    },
    undo: () => {
      const store = useProjectStore.getState();
      if (store.project.id !== projectId) return;
      if (restore) {
        const { originals, newIds } = restore;
        store.setObjects(store.project.objects.flatMap((obj) => newIds.has(obj.id) ? [] : [originals.get(obj.id) ?? obj]));
        const editor = useEditorStore.getState();
        editor.setSelectedIds(editor.selectedIds.filter((id) => !newIds.has(id)));
      }
    },
  };
}
