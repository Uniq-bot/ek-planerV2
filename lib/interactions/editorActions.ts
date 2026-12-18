import { nanoid } from "nanoid";
import { toast } from "sonner";
import { type PlanObject } from "@/types/objects";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import {
  createAddObjectsCommand,
  createDeleteObjectsCommand,
  createReferenceImageCommand,
  createRemoveGuideCommand,
  createReorderObjectsCommand,
  createUpdateObjectsCommand,
  type ObjectUpdateEntry,
} from "@/lib/commands/historyCommands";
import {
  cloneObjectsWithOffset,
  getSelectAllIds,
  reorderObjectsByZ,
  type ZOrderDirection,
} from "@/lib/interactions/selectionInteractions";
import {
  buildFlipSelectionUpdates,
  buildNudgeObjectUpdates,
  buildRotateSelectionUpdates,
} from "@/lib/interactions/transformInteractions";

function getSelectedUnlockedObjects(selectedIds = useEditorStore.getState().selectedIds): PlanObject[] {
  if (selectedIds.length === 0) return [];
  const { objects, layers } = useProjectStore.getState().project;
  const layerMap = new Map(layers.map((l) => [l.id, l]));
  const selSet = new Set(selectedIds);
  return objects.filter(
    (o) => selSet.has(o.id) && !o.locked && !layerMap.get(o.layerId)?.locked
  );
}

export function getSelectedObjects(): PlanObject[] {
  const { selectedIds } = useEditorStore.getState();
  if (selectedIds.length === 0) return [];
  const selSet = new Set(selectedIds);
  return useProjectStore
    .getState()
    .project.objects.filter((o) => selSet.has(o.id));
}

export function actionSaveProject(): boolean {
  const ok = useProjectStore.getState().saveNow();
  if (ok) toast.success("Project saved locally");
  else toast.error("Failed to save project locally");
  return ok;
}

export function actionUndo(): void {
  const label = useHistoryStore.getState().undo();
  if (label) toast.message(`Undo: ${label}`);
}

export function actionRedo(): void {
  const label = useHistoryStore.getState().redo();
  if (label) toast.message(`Redo: ${label}`);
}

export function actionSelectAll(): void {
  const { objects, layers, activeFloorId } = useProjectStore.getState().project;
  const floorObjects = objects.filter((object) => (object.floorId ?? activeFloorId) === activeFloorId);
  const ids = getSelectAllIds(floorObjects, layers);
  useEditorStore.getState().setSelectedIds(ids);
  if (ids.length > 0) {
    toast.message(`Selected ${ids.length} object(s)`);
  }
}

export function actionCopySelection(): void {
  const selected = getSelectedObjects();
  if (selected.length === 0) return;
  useEditorStore.getState().setClipboardObjects(selected.map((o) => ({ ...o })));
  toast.message(`Copied ${selected.length} object(s)`);
}

export function actionCutSelection(): void {
  const unlocked = getSelectedUnlockedObjects();
  if (unlocked.length === 0) {
    if (getSelectedObjects().length > 0) {
      toast.error("Selected object is locked");
    }
    return;
  }
  useEditorStore.getState().setClipboardObjects(unlocked.map((o) => ({ ...o })));
  useHistoryStore
    .getState()
    .executeCommand(
      createDeleteObjectsCommand(unlocked, `Cut ${unlocked.length} item(s)`)
    );
  toast.message(`Cut ${unlocked.length} object(s)`);
}

export function actionPasteClipboard(offsetMm = 300): void {
  const clipboard = useEditorStore.getState().clipboardObjects;
  if (clipboard.length === 0) {
    toast.message("Clipboard is empty");
    return;
  }
  const clones = cloneObjectsWithOffset(clipboard, offsetMm, offsetMm, "");
  useHistoryStore
    .getState()
    .executeCommand(createAddObjectsCommand(clones, `Paste ${clones.length} item(s)`));
  useEditorStore.getState().setSelectedIds(clones.map((c) => c.id));
  toast.success(`Pasted ${clones.length} object(s)`);
}

export function actionDuplicateSelection(): void {
  const selected = getSelectedObjects();
  if (selected.length === 0) return;
  const clones = cloneObjectsWithOffset(selected, 250, 250, " Copy");
  useHistoryStore
    .getState()
    .executeCommand(
      createAddObjectsCommand(
        clones,
        clones.length === 1 ? `Duplicate ${selected[0].name}` : `Duplicate ${clones.length} objects`
      )
    );
  useEditorStore.getState().setSelectedIds(clones.map((c) => c.id));
  toast.success(`Duplicated ${clones.length} object(s)`);
}

export function actionDeleteReferenceImage(): void {
  if (!useProjectStore.getState().project.referenceImage) return;
  useHistoryStore.getState().executeCommand(createReferenceImageCommand(undefined, "Delete reference image"));
}

export function actionDeleteSelection(): void {
  const editor = useEditorStore.getState();
  if (editor.selectedRegion?.kind === "reference") {
    if (useProjectStore.getState().project.referenceImage?.visible) actionDeleteReferenceImage();
    return;
  }
  if (editor.selectedGuideId) {
    const guide = (useProjectStore.getState().project.guides ?? []).find(
      (g) => g.id === editor.selectedGuideId
    );
    if (guide) {
      if (guide.locked) {
        toast.error("Guide is locked");
        return;
      }
      useHistoryStore.getState().executeCommand(createRemoveGuideCommand(guide));
      toast.message("Removed guide");
      return;
    }
  }

  actionDeleteObjects(editor.selectedIds);
}

// 3D passes explicit IDs so it cannot accidentally delete a selected 2D guide.
export function actionDeleteObjects(ids: string[]): boolean {
  if (ids.length === 0) return false;
  const toDelete = getSelectedUnlockedObjects(ids);
  if (toDelete.length === 0) {
    if (useProjectStore.getState().project.objects.some((object) => ids.includes(object.id))) {
      toast.error("Selected object is locked");
    }
    return false;
  }
  useHistoryStore
    .getState()
    .executeCommand(
      createDeleteObjectsCommand(
        toDelete,
        toDelete.length === 1
          ? `Delete ${toDelete[0].name}`
          : `Delete ${toDelete.length} item(s)`
      )
    );
  return true;
}

export function actionGroupSelection(): void {
  const unlocked = getSelectedUnlockedObjects();
  if (unlocked.length < 2) {
    toast.message("Select at least 2 unlocked objects to group");
    return;
  }
  const groupId = `grp-${nanoid(8)}`;
  const updates: ObjectUpdateEntry[] = unlocked.map((obj) => ({
    id: obj.id,
    before: { groupId: obj.groupId },
    after: { groupId },
  }));
  useHistoryStore
    .getState()
    .executeCommand(
      createUpdateObjectsCommand(updates, `Group ${unlocked.length} objects`)
    );
  useEditorStore.getState().setEnteredGroupId(null);
  toast.success(`Grouped ${unlocked.length} objects`);
}

export function actionUngroupSelection(): void {
  const unlocked = getSelectedUnlockedObjects().filter((o) => Boolean(o.groupId));
  if (unlocked.length === 0) {
    toast.message("No grouped objects selected");
    return;
  }
  const updates: ObjectUpdateEntry[] = unlocked.map((obj) => ({
    id: obj.id,
    before: { groupId: obj.groupId },
    after: { groupId: undefined },
  }));
  useHistoryStore
    .getState()
    .executeCommand(
      createUpdateObjectsCommand(updates, `Ungroup ${unlocked.length} objects`)
    );
  useEditorStore.getState().setEnteredGroupId(null);
  toast.success(`Ungrouped ${unlocked.length} objects`);
}

export function actionToggleLockSelection(): void {
  const selected = getSelectedObjects();
  if (selected.length === 0) return;
  const anyUnlocked = selected.some((o) => !o.locked);
  const nextLocked = anyUnlocked;
  const updates: ObjectUpdateEntry[] = selected.map((obj) => ({
    id: obj.id,
    before: { locked: obj.locked },
    after: { locked: nextLocked },
  }));
  useHistoryStore
    .getState()
    .executeCommand(
      createUpdateObjectsCommand(
        updates,
        nextLocked ? "Lock selection" : "Unlock selection"
      )
    );
  toast.message(nextLocked ? "Selection locked" : "Selection unlocked");
}

export function actionHideSelection(): void {
  const selected = getSelectedObjects();
  if (selected.length === 0) return;
  const updates: ObjectUpdateEntry[] = selected.map((obj) => ({
    id: obj.id,
    before: { visible: obj.visible },
    after: { visible: false },
  }));
  useHistoryStore
    .getState()
    .executeCommand(createUpdateObjectsCommand(updates, "Hide selection"));
  useEditorStore.getState().clearSelection();
  toast.message(`Hid ${selected.length} object(s)`);
}

export function actionReorderSelection(direction: ZOrderDirection): void {
  const { selectedIds } = useEditorStore.getState();
  if (selectedIds.length === 0) return;
  const before = useProjectStore.getState().project.objects;
  const after = reorderObjectsByZ(before, selectedIds, direction);
  const labels: Record<ZOrderDirection, string> = {
    forward: "Bring forward",
    backward: "Send backward",
    front: "Bring to front",
    back: "Send to back",
  };
  useHistoryStore
    .getState()
    .executeCommand(createReorderObjectsCommand(before, after, labels[direction]));
}

export function actionRotateSelection(deltaDeg = 90): void {
  const unlocked = getSelectedUnlockedObjects();
  if (unlocked.length === 0) return;
  const updates = buildRotateSelectionUpdates(unlocked, deltaDeg);
  if (updates.length === 0) return;
  useHistoryStore
    .getState()
    .executeCommand(
      createUpdateObjectsCommand(
        updates,
        unlocked.length === 1 ? `Rotate ${unlocked[0].name}` : "Rotate selection"
      )
    );
}

export function actionFlipSelection(axis: "horizontal" | "vertical"): void {
  const unlocked = getSelectedUnlockedObjects();
  if (unlocked.length === 0) return;
  const updates = buildFlipSelectionUpdates(unlocked, axis);
  if (updates.length === 0) return;
  useHistoryStore
    .getState()
    .executeCommand(
      createUpdateObjectsCommand(
        updates,
        axis === "horizontal" ? "Flip horizontally" : "Flip vertically"
      )
    );
}

export function actionNudgeSelection(dxMm: number, dyMm: number): void {
  const selectedIds = useEditorStore.getState().selectedIds;
  if (selectedIds.length === 0) return;
  const { objects, layers, settings } = useProjectStore.getState().project;
  const updates = buildNudgeObjectUpdates({
    selectedIds,
    dxMm,
    dyMm,
    objects,
    layers,
    settings,
  });
  if (updates.length === 0) return;
  useHistoryStore
    .getState()
    .executeCommand(createUpdateObjectsCommand(updates, "Nudge selected"));
}
