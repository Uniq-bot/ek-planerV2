import { nanoid } from "nanoid";
import type { OpeningObject, PlanObject, Point2D } from "@/types/objects";
import { isOpeningObject, isWallObject } from "@/types/objects";
import type { Layer, MeasurementUnit, PlanReferenceImage, ProjectFloor, RulerGuide } from "@/types/project";
import type { HistoryCommand } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { buildHostedOpeningUpdates, syncWallGeometryFields } from "@/lib/geometry/wall";
import { getWallArcLength, wallArcLengthFromOffset } from "@/lib/geometry/wallArc";
import { wallOverlapError } from "@/lib/geometry/wallOverlap";
import { isDistributionBoard, pruneBoardCircuits } from "@/lib/electrical/boardCircuits";
import { planFloorDeletion } from "@/lib/floors/floorDeletion";
import { findReferencedMeasurementUpdates } from "@/lib/history/historyManager";

// Temporarily allow overlapping wall translations while testing drag behavior.
const ENFORCE_WALL_OVERLAP_ON_TRANSLATE = false;

export interface ObjectUpdateEntry {
  id: string;
  before: Partial<PlanObject>;
  after: Partial<PlanObject>;
}

export function createReferenceImageCommand(
  after: PlanReferenceImage | undefined,
  label: string,
  unit?: MeasurementUnit,
  gridSizeMm?: number
): HistoryCommand {
  const { id, referenceImage: before, settings } = useProjectStore.getState().project;
  const refit = after && (before?.widthMm !== after.widthMm || before.aspectRatio !== after.aspectRatio ||
    before.x !== after.x || before.y !== after.y || before.dataUrl !== after.dataUrl);
  const apply = (image: PlanReferenceImage | undefined, undo: boolean) => {
    const store = useProjectStore.getState();
    if (store.project.id !== id) return;
    const editor = useEditorStore.getState();
    if (editor.selectedRegion?.kind === "reference") editor.clearSelection();
    store.setReferenceImage(image);
    // Preserve a different display unit or grid chosen after the import.
    const current = store.project.settings;
    const changeUnit = unit && unit !== settings.unit && current.unit === (undo ? unit : settings.unit);
    const changeGrid = gridSizeMm && gridSizeMm !== settings.gridSizeMm &&
      current.gridSizeMm === (undo ? gridSizeMm : settings.gridSizeMm);
    if (changeUnit || changeGrid) store.updateSettings({
      ...(changeUnit && { unit: undo ? settings.unit : unit }),
      ...(changeGrid && { gridSizeMm: undo ? settings.gridSizeMm : gridSizeMm }),
    });
    if (refit && (image?.visible || !image)) editor.fitToScreen();
  };
  return { id: nanoid(8), label, execute: () => apply(after, false), undo: () => apply(before, true) };
}

export function createMoveReferenceImageCommand(position: Point2D): HistoryCommand | null {
  const { id, referenceImage } = useProjectStore.getState().project;
  if (!referenceImage || (position.x === referenceImage.x && position.y === referenceImage.y)) return null;
  const { x, y, dataUrl } = referenceImage;
  const move = (point: Point2D) => {
    const { project, setReferenceImage } = useProjectStore.getState();
    if (project.id !== id || project.referenceImage?.dataUrl !== dataUrl) return;
    setReferenceImage({ ...project.referenceImage, x: point.x, y: point.y });
  };
  return {
    id: nanoid(8),
    label: "Move reference image",
    execute: () => move(position),
    undo: () => move({ x, y }),
  };
}

export function createAddObjectsCommand(
  objects: PlanObject[],
  label = "Create object"
): HistoryCommand {
  const ids = objects.map((o) => o.id);
  return {
    id: nanoid(8),
    label,
    validate: () => {
      const { project } = useProjectStore.getState();
      return wallOverlapError([...project.objects, ...objects], new Set(ids), project.activeFloorId);
    },
    execute: () => {
      useProjectStore.getState().insertObjects(objects);
    },
    undo: () => {
      useProjectStore.getState().removeObjectsById(ids);
      const selected = useEditorStore.getState().selectedIds;
      const filtered = selected.filter((id) => !ids.includes(id));
      if (filtered.length !== selected.length) {
        useEditorStore.getState().setSelectedIds(filtered);
      }
    },
  };
}

export function createDeleteObjectsCommand(
  objects: PlanObject[],
  label = "Delete object"
): HistoryCommand {
  const ids = objects.map((o) => o.id);
  const deletedSet = new Set(ids);

  // Detach openings whose host wall is being deleted (but opening itself is kept)
  const allObjects = useProjectStore.getState().project.objects;
  const detachedOpenings: Array<{
    id: string;
    before: Partial<OpeningObject>;
    after: Partial<OpeningObject>;
  }> = [];

  for (const obj of allObjects) {
    if (
      isOpeningObject(obj) &&
      obj.hostWallId &&
      deletedSet.has(obj.hostWallId) &&
      !deletedSet.has(obj.id)
    ) {
      detachedOpenings.push({
        id: obj.id,
        before: { hostWallId: obj.hostWallId },
        after: { hostWallId: null },
      });
    }
  }

  const electricalPatches = allObjects.flatMap<ObjectUpdateEntry>((object) => {
    if (deletedSet.has(object.id)) return [];
    if (object.type === "switch" && object.linkedLightIds?.some((id) => deletedSet.has(id))) {
      return [{ id: object.id, before: { linkedLightIds: object.linkedLightIds },
        after: { linkedLightIds: object.linkedLightIds.filter((id) => !deletedSet.has(id)) } }];
    }
    if (isDistributionBoard(object)) {
      const boardCircuits = pruneBoardCircuits(object, deletedSet);
      if (boardCircuits !== object.boardCircuits) {
        return [{ id: object.id, before: { boardCircuits: object.boardCircuits }, after: { boardCircuits } }];
      }
    }
    return [];
  });
  return {
    id: nanoid(8),
    label,
    execute: () => {
      const store = useProjectStore.getState();
      store.patchObjects(electricalPatches.map(({ id, after: patch }) => ({ id, patch })));
      if (detachedOpenings.length > 0) {
        store.patchObjects(
          detachedOpenings.map((d) => ({ id: d.id, patch: d.after }))
        );
      }
      store.removeObjectsById(ids);
      const selected = useEditorStore.getState().selectedIds;
      useEditorStore
        .getState()
        .setSelectedIds(selected.filter((id) => !deletedSet.has(id)));
    },
    undo: () => {
      const store = useProjectStore.getState();
      store.insertObjects(objects);
      store.patchObjects(electricalPatches.map(({ id, before: patch }) => ({ id, patch })));
      if (detachedOpenings.length > 0) {
        store.patchObjects(
          detachedOpenings.map((d) => ({ id: d.id, patch: d.before }))
        );
      }
      useEditorStore.getState().setSelectedIds(ids);
    },
  };
}

export function createUpdateObjectsCommand(
  updates: ObjectUpdateEntry[],
  label = "Update object"
): HistoryCommand {
  // Automatically synchronize any openings hosted on updated walls
  const allObjects = useProjectStore.getState().project.objects;
  const updatedIds = new Set(updates.map((u) => u.id));
  const combinedUpdates: ObjectUpdateEntry[] = [...updates];
  const mergedObjectsMap = new Map<string, PlanObject>();

  for (const u of updates) {
    const existing = allObjects.find((o) => o.id === u.id);
    if (existing) {
      const merged = isWallObject(existing)
        ? syncWallGeometryFields(existing, u.after as Partial<typeof existing>)
        : { ...existing, ...u.after } as PlanObject;
      mergedObjectsMap.set(u.id, merged);
      if (isWallObject(existing)) {
        const hostedPatches = buildHostedOpeningUpdates(
          merged as typeof existing,
          allObjects
        );
        for (const hp of hostedPatches) {
          if (!updatedIds.has(hp.id)) {
            combinedUpdates.push(hp);
            updatedIds.add(hp.id);
          }
        }
      }
    }
  }

  // Automatically synchronize any measurements attached to modified geometry
  const measurementPatches = findReferencedMeasurementUpdates(
    mergedObjectsMap,
    allObjects
  );
  for (const mp of measurementPatches) {
    if (!updatedIds.has(mp.id)) {
      combinedUpdates.push(mp);
      updatedIds.add(mp.id);
    }
  }

  return {
    id: nanoid(8),
    label,
    coalesceKey: updates.length === 1
      ? `object:${updates[0].id}:${Object.keys(updates[0].after).sort().join(",")}`
      : undefined,
    validate: () => {
      const { project } = useProjectStore.getState();
      const changedIds = new Set<string>();
      const patches = new Map(updates.map((update) => [update.id, update.after]));
      const geometryKeys = ["x", "y", "width", "depth", "height", "rotation", "elevationMm", "floorId", "startPoint", "endPoint", "arcSagittaMm"];
      const nextObjects = project.objects.map((object) => {
        const patch = patches.get(object.id);
        if (!patch || !isWallObject(object)) return object;
        const patchKeys = Object.keys(patch);
        const translationOnly = patchKeys.length > 0 && patchKeys.every((key) => key === "x" || key === "y");
        if ((ENFORCE_WALL_OVERLAP_ON_TRANSLATE || !translationOnly) &&
            geometryKeys.some((key) => key in patch)) {
          changedIds.add(object.id);
        }
        return syncWallGeometryFields(object, patch as Partial<typeof object>);
      });
      // Check the final clamped positions, including automatic host updates.
      const affectedHosts = new Set<string>();
      const finalPatches = new Map(combinedUpdates.map(update => [update.id, update.after]));
      for (const object of nextObjects) {
        const patch = patches.get(object.id);
        if (!patch) continue;
        if (isWallObject(object) && ("width" in patch || "arcSagittaMm" in patch || "depth" in patch || "startPoint" in patch || "endPoint" in patch)) {
          affectedHosts.add(object.id);
        }
        if (isOpeningObject(object) && object.hostWallId && ("width" in patch || "offsetFromWallCenter" in patch)) {
          affectedHosts.add(object.hostWallId);
        }
      }
      const byHost = new Map<string, OpeningObject[]>();
      for (const object of nextObjects) {
        if (!isOpeningObject(object)) continue;
        const opening = { ...object, ...finalPatches.get(object.id) } as OpeningObject;
        if (!opening.hostWallId || !affectedHosts.has(opening.hostWallId)) continue;
        const list = byHost.get(opening.hostWallId) ?? [];
        list.push(opening);
        byHost.set(opening.hostWallId, list);
      }
      for (const host of nextObjects) {
        if (!isWallObject(host)) continue;
        const openings = byHost.get(host.id);
        if (!openings) continue;
        for (const [i, opening] of openings.entries()) {
          const center = wallArcLengthFromOffset(host, opening.offsetFromWallCenter);
          if (Math.abs(center) + opening.width / 2 > getWallArcLength(host) / 2 + 0.001) {
            return "The door or window would extend beyond its wall.";
          }
          if (openings.slice(0, i).some(other =>
            Math.abs(center - wallArcLengthFromOffset(host, other.offsetFromWallCenter)) < (opening.width + other.width) / 2 - 1 &&
            Math.min(opening.sillHeight + opening.height, other.sillHeight + other.height) > Math.max(opening.sillHeight, other.sillHeight) + 1
          )) return "This edit would overlap doors or windows on the same wall.";
        }
      }
      return changedIds.size > 0 ? wallOverlapError(nextObjects, changedIds, project.activeFloorId) : null;
    },
    execute: () => {
      useProjectStore
        .getState()
        .patchObjects(combinedUpdates.map((u) => ({ id: u.id, patch: u.after })));
    },
    undo: () => {
      useProjectStore
        .getState()
        .patchObjects(combinedUpdates.map((u) => ({ id: u.id, patch: u.before })));
    },
  };
}

export function createReorderObjectsCommand(
  beforeObjects: PlanObject[],
  afterObjects: PlanObject[],
  label = "Reorder objects"
): HistoryCommand {
  return {
    id: nanoid(8),
    label,
    category: "order",
    execute: () => {
      useProjectStore.getState().setObjects(afterObjects);
    },
    undo: () => {
      useProjectStore.getState().setObjects(beforeObjects);
    },
  };
}

export function createAddGuideCommand(guide: RulerGuide): HistoryCommand {
  return {
    id: nanoid(8),
    label: `Add ${guide.orientation} guide`,
    category: "guide",
    execute: () => {
      useProjectStore.getState().addGuide(guide);
    },
    undo: () => {
      useProjectStore.getState().removeGuide(guide.id);
      if (useEditorStore.getState().selectedGuideId === guide.id) {
        useEditorStore.getState().setSelectedGuideId(null);
      }
    },
  };
}

export function createUpdateGuideCommand(
  guideId: string,
  before: Partial<RulerGuide>,
  after: Partial<RulerGuide>,
  label = "Move guide"
): HistoryCommand {
  return {
    id: nanoid(8),
    label,
    category: "guide",
    execute: () => {
      useProjectStore.getState().updateGuide(guideId, after);
    },
    undo: () => {
      useProjectStore.getState().updateGuide(guideId, before);
    },
  };
}

export function createRemoveGuideCommand(guide: RulerGuide): HistoryCommand {
  return {
    id: nanoid(8),
    label: `Remove ${guide.orientation} guide`,
    category: "guide",
    execute: () => {
      useProjectStore.getState().removeGuide(guide.id);
      if (useEditorStore.getState().selectedGuideId === guide.id) {
        useEditorStore.getState().setSelectedGuideId(null);
      }
    },
    undo: () => {
      useProjectStore.getState().addGuide(guide);
    },
  };
}

function pruneLayerSelection(projectId: string, ids: ReadonlySet<string>) {
  const prefix = `${projectId}:`;
  useEditorStore.setState((editor) => ({
    selectedIds: editor.selectedIds.filter((id) => !ids.has(id)),
    selectedIdsByFloor: Object.fromEntries(Object.entries(editor.selectedIdsByFloor).map(([key, floorIds]) =>
      [key, key.startsWith(prefix) ? floorIds.filter((id) => !ids.has(id)) : floorIds]
    )),
  }));
}

export function createUpdateLayerCommand(
  layerId: string,
  before: Partial<Layer>,
  after: Partial<Layer>,
  label = "Update layer"
): HistoryCommand {
  const apply = (patch: Partial<Layer>) => {
    const store = useProjectStore.getState();
    store.patchLayer(layerId, patch);
    if (patch.visible === false) {
      const members = store.project.objects.filter((object) => object.layerId === layerId);
      pruneLayerSelection(store.project.id, new Set(members.map((object) => object.id)));
    }
  };
  return {
    id: nanoid(8),
    label,
    execute: () => apply(after),
    undo: () => apply(before),
  };
}

export function createClearLayerContentsCommand(layerId: string): HistoryCommand | null {
  const { project } = useProjectStore.getState();
  const layer = project.layers.find((entry) => entry.id === layerId);
  if (!layer || layer.locked) return null;

  const before = project.objects;
  const removed = new Set(before.filter((object) => object.layerId === layerId && !object.locked)
    .map((object) => object.id));
  if (removed.size === 0) return null;
  const after = before.filter((object) => !removed.has(object.id)).map((object) =>
    isOpeningObject(object) && object.hostWallId && removed.has(object.hostWallId)
      ? { ...object, hostWallId: null }
      : object.type === "switch" && object.linkedLightIds?.some((id) => removed.has(id))
        ? { ...object, linkedLightIds: object.linkedLightIds.filter((id) => !removed.has(id)) }
        : isDistributionBoard(object)
          ? { ...object, boardCircuits: pruneBoardCircuits(object, removed) }
          : object
  );

  return {
    id: nanoid(8),
    label: `Clear "${layer.name}" layer`,
    category: "delete",
    execute: () => {
      useProjectStore.getState().setObjects(after);
      pruneLayerSelection(project.id, removed);
    },
    // Restore the original array order and wall attachments, not just the IDs.
    undo: () => useProjectStore.getState().setObjects(before),
  };
}

/** Restore only the entries changed by deletion, keeping unrelated additions made since. */
function restoreDeletedLayout<T extends { id: string }>(before: T[], after: T[], current: T[]): T[] {
  const afterById = new Map(after.map((entry) => [entry.id, entry]));
  const currentById = new Map(current.map((entry) => [entry.id, entry]));
  const restored = before.flatMap((entry) => {
    if (afterById.get(entry.id) !== entry) return [entry];
    const live = currentById.get(entry.id);
    return live ? [live] : [];
  });
  const beforeIds = new Set(before.map((entry) => entry.id));
  return [...restored, ...current.filter((entry) => !beforeIds.has(entry.id))];
}

export function createDeleteFloorCommand(floorId: string): HistoryCommand | null {
  const project = useProjectStore.getState().project;
  const floor = project.floors.find((candidate) => candidate.id === floorId);
  if (!floor || project.floors.length <= 1) return null;

  let before = project;
  let after: ReturnType<typeof planFloorDeletion> = null;
  let floorSelection: string[] = [];
  const selectionKey = `${project.id}:${floorId}`;

  return {
    id: nanoid(8),
    label: `Delete floor “${floor.name}”`,
    validate: () => {
      const current = useProjectStore.getState().project;
      return current.id === project.id && current.floors.length > 1 && current.floors.some((item) => item.id === floorId)
        ? null : "This floor cannot be deleted.";
    },
    execute: () => {
      const store = useProjectStore.getState();
      before = store.project;
      after = planFloorDeletion(before, floorId);
      if (!after) return;
      floorSelection = useEditorStore.getState().selectedIdsByFloor[selectionKey] ?? [];
      store.setProject({
        ...before,
        floors: after.floors,
        objects: after.objects,
        activeFloorId: after.activeFloorId,
        updatedAt: new Date().toISOString(),
      });
      pruneLayerSelection(before.id, after.removedIds);
      useEditorStore.setState((state) => ({
        selectedIdsByFloor: Object.fromEntries(
          Object.entries(state.selectedIdsByFloor).filter(([key]) => key !== selectionKey)
        ),
      }));
      useEditorStore.getState().activateFloorSelection(after.activeFloorId);
    },
    undo: () => {
      if (!after) return;
      const store = useProjectStore.getState();
      const current = store.project;
      if (current.id !== before.id) return;
      store.setProject({
        ...current,
        floors: restoreDeletedLayout(before.floors, after.floors, current.floors),
        objects: restoreDeletedLayout(before.objects, after.objects, current.objects),
        activeFloorId: before.activeFloorId,
        updatedAt: new Date().toISOString(),
      });
      useEditorStore.setState((state) => ({
        selectedIdsByFloor: { ...state.selectedIdsByFloor, [selectionKey]: floorSelection },
      }));
      useEditorStore.getState().activateFloorSelection(before.activeFloorId);
    },
  };
}

export function createUpdateFloorCommand(
  floorId: string,
  before: Partial<ProjectFloor>,
  after: Partial<ProjectFloor>,
  label = "Update floor"
): HistoryCommand {
  return {
    id: nanoid(8),
    label,
    execute: () => {
      useProjectStore.getState().patchFloor(floorId, after);
    },
    undo: () => {
      useProjectStore.getState().patchFloor(floorId, before);
    },
  };
}

export function createAddLayerCommand(layer: Layer): HistoryCommand {
  return {
    id: nanoid(8),
    label: `Add layer "${layer.name}"`,
    execute: () => {
      const layers = useProjectStore.getState().project.layers;
      if (!layers.some((l) => l.id === layer.id)) {
        useProjectStore.getState().setLayers([...layers, layer]);
      }
    },
    undo: () => {
      const layers = useProjectStore.getState().project.layers;
      useProjectStore
        .getState()
        .setLayers(layers.filter((l) => l.id !== layer.id));
    },
  };
}

export function createDeleteLayerCommand(
  layer: Layer,
  fallbackLayerId: string,
  reassignedObjectIds: string[]
): HistoryCommand {
  const prevLayers = [...useProjectStore.getState().project.layers];
  return {
    id: nanoid(8),
    label: `Delete layer "${layer.name}"`,
    execute: () => {
      const store = useProjectStore.getState();
      if (reassignedObjectIds.length > 0) {
        store.patchObjects(
          reassignedObjectIds.map((id) => ({
            id,
            patch: { layerId: fallbackLayerId },
          }))
        );
      }
      store.setLayers(
        store.project.layers
          .filter((l) => l.id !== layer.id)
          .map((l, idx) => ({ ...l, order: idx }))
      );
    },
    undo: () => {
      const store = useProjectStore.getState();
      store.setLayers(prevLayers);
      if (reassignedObjectIds.length > 0) {
        store.patchObjects(
          reassignedObjectIds.map((id) => ({
            id,
            patch: { layerId: layer.id },
          }))
        );
      }
    },
  };
}

export function createReorderLayersCommand(
  beforeLayers: Layer[],
  afterLayers: Layer[]
): HistoryCommand {
  return {
    id: nanoid(8),
    label: "Reorder layers",
    execute: () => {
      useProjectStore.getState().setLayers(afterLayers);
    },
    undo: () => {
      useProjectStore.getState().setLayers(beforeLayers);
    },
  };
}
