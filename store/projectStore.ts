import { create } from "zustand";
import { nanoid } from "nanoid";
import { isOpeningObject, isWallObject, type PlanObject } from "@/types/objects";
import { createCircuitCourtyardHouse } from "@/lib/storage/circuitCourtyardHouse";
import type {
  Layer,
  ProjectData,
  ProjectFloor,
  ProjectSettings,
  RulerGuide,
  SaveStatus,
} from "@/types/project";
import { syncWallGeometryFields } from "@/lib/geometry/wall";
import {
  cloneFloorObjects,
  getFloorElevationFromWallTop,
  insertFloorAbove,
  normalizeFloorStack,
  syncFloorElevationsToWalls,
  type FloorCreationMode,
} from "@/lib/floors/floorStacking";
import { syncStaircaseOpenings } from "@/lib/floors/stairOpenings";
import { createInitialPlannerProject } from "@/lib/storage/initialProject";
import {
  isCircuitDemoWorkspace,
  loadProjectFromLocalStorage,
  saveProjectToLocalStorage,
} from "@/lib/storage/localProjectStorage";
import { createBlankProject } from "@/lib/storage/sampleProject";

interface ProjectState {
  project: ProjectData;
  hydrated: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;

  initializeFromStorage: () => void;
  setProject: (project: ProjectData, markUnsaved?: boolean) => void;
  setReferenceImage: (image: ProjectData["referenceImage"]) => void;
  newBlankProject: (name?: string) => void;
  renameProject: (name: string) => void;
  setActiveFloor: (floorId: string) => void;
  addFloor: (sourceFloorId: string, mode: FloorCreationMode, name?: string) => string;
  updateSettings: (patch: Partial<ProjectSettings>) => void;
  saveNow: () => boolean;
  markUnsaved: () => void;

  // Low-level mutations invoked by command handlers & live interactive drag previews
  insertObjects: (objects: PlanObject[]) => void;
  removeObjectsById: (ids: string[]) => void;
  patchObjects: (
    patches: Array<{ id: string; patch: Partial<PlanObject> }>,
    markUnsaved?: boolean
  ) => void;
  setObjects: (objects: PlanObject[]) => void;
  setLayers: (layers: Layer[]) => void;
  patchLayer: (layerId: string, patch: Partial<Layer>) => void;
  patchFloor: (floorId: string, patch: Partial<ProjectFloor>) => void;
  setGuides: (guides: RulerGuide[]) => void;
  addGuide: (guide: RulerGuide) => void;
  updateGuide: (id: string, patch: Partial<RulerGuide>) => void;
  removeGuide: (id: string) => void;
}

function normalizePlanObject(obj: PlanObject): PlanObject {
  return isWallObject(obj) ? syncWallGeometryFields(obj) : obj;
}

function syncFloorGeometry(objects: PlanObject[], floors: ProjectFloor[], activeFloorId: string) {
  const stackedFloors = syncFloorElevationsToWalls(floors, objects, activeFloorId);
  return {
    floors: stackedFloors,
    objects: syncStaircaseOpenings(objects, stackedFloors, activeFloorId),
  };
}

function normalizeProjectData(project: ProjectData): ProjectData {
  const floors = normalizeFloorStack(project.floors, project.settings.defaultWallHeightMm);
  const floorIds = new Set(floors.map((floor) => floor.id));
  const activeFloorId = floorIds.has(project.activeFloorId)
    ? project.activeFloorId
    : floors[0]?.id ?? project.activeFloorId;
  const wallFloorById = new Map(
    project.objects.filter(isWallObject).map((wall) => [
      wall.id,
      wall.floorId && floorIds.has(wall.floorId) ? wall.floorId : activeFloorId,
    ])
  );

  return {
    ...project,
    activeFloorId,
    ...syncFloorGeometry(project.objects.map((obj) => {
      const hostedFloorId = isOpeningObject(obj) && obj.hostWallId
        ? wallFloorById.get(obj.hostWallId)
        : undefined;
      const floorId = obj.floorId && floorIds.has(obj.floorId)
        ? obj.floorId
        : hostedFloorId ?? activeFloorId;
      return normalizePlanObject({ ...obj, floorId } as PlanObject);
    }), floors, activeFloorId),
  };
}

let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleAutoSave(saveFn: () => boolean) {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
  }
  autoSaveTimer = setTimeout(() => {
    saveFn();
  }, 450);
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: createBlankProject("EK Planner Project"),
  hydrated: false,
  saveStatus: "saved",
  lastSavedAt: null,

  initializeFromStorage: () => {
    if (get().hydrated) return;
    const saved = loadProjectFromLocalStorage();
    const initial = normalizeProjectData(saved ??
      (isCircuitDemoWorkspace() ? createCircuitCourtyardHouse() : createInitialPlannerProject()));
    if (!saved) {
      try {
        saveProjectToLocalStorage(initial);
      } catch {
        // Ignore initial storage failure if quota disabled
      }
    }
    set({
      project: initial,
      hydrated: true,
      saveStatus: "saved",
      lastSavedAt: initial.updatedAt,
    });
  },

  setProject: (project, markUnsaved = true) => {
    set({
      project: normalizeProjectData(project),
      saveStatus: markUnsaved ? "unsaved" : "saved",
    });
    if (markUnsaved) {
      scheduleAutoSave(() => get().saveNow());
    }
  },

  setReferenceImage: (referenceImage) => {
    set((state) => ({
      project: { ...state.project, referenceImage, updatedAt: new Date().toISOString() },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  newBlankProject: (name = "Untitled Floor Plan") => {
    const fresh = createBlankProject(name);
    set({ project: fresh, saveStatus: "unsaved" });
    get().saveNow();
  },

  renameProject: (name) => {
    const trimmed = name.trim() || "Untitled Floor Plan";
    set((state) => ({
      project: {
        ...state.project,
        name: trimmed,
        updatedAt: new Date().toISOString(),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  setActiveFloor: (floorId) => {
    const currentProject = get().project;
    if (
      currentProject.activeFloorId === floorId ||
      !currentProject.floors.some((floor) => floor.id === floorId)
    ) return;
    set((state) => ({
      project: {
        ...state.project,
        activeFloorId: floorId,
        updatedAt: new Date().toISOString(),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  addFloor: (sourceFloorId, mode, name) => {
    const current = get().project;
    const sourceFloor = current.floors.find((floor) => floor.id === sourceFloorId);
    if (!sourceFloor) return "";
    const floorNumber = current.floors.length + 1;
    const nextFloorId = `floor-${nanoid(10)}`;
    const nextFloorElevationMm = getFloorElevationFromWallTop(
      sourceFloor,
      current.objects,
      current.activeFloorId,
      current.settings.defaultWallHeightMm
    );
    const floorToFloorHeightMm = nextFloorElevationMm - sourceFloor.elevationMm;
    const nextFloor: ProjectFloor = {
      id: nextFloorId,
      name: name?.trim() || `Floor ${floorNumber}`,
      elevationMm: nextFloorElevationMm,
      floorToFloorHeightMm,
      defaultCeilingHeightMm: sourceFloor.defaultCeilingHeightMm || current.settings.defaultWallHeightMm,
      slabThicknessMm: sourceFloor.slabThicknessMm,
      ceilingThicknessMm: sourceFloor.ceilingThicknessMm,
      ceilingTextureId: sourceFloor.ceilingTextureId,
      slabInsetMm: sourceFloor.slabInsetMm,
      parentFloorId: sourceFloor.id,
      slabSourceFloorId: mode === "slab-only"
        ? sourceFloor.slabSourceFloorId ?? sourceFloor.id
        : undefined,
    };
    const copiedObjects = cloneFloorObjects(
      current.objects,
      sourceFloor.id,
      nextFloorId,
      mode,
      () => `obj-${nanoid(12)}`
    );
    const floors = insertFloorAbove(
      current.floors.map((floor) => floor.id === sourceFloor.id
        ? { ...floor, floorToFloorHeightMm }
        : floor
      ),
      sourceFloor.id,
      nextFloor
    );

    set((state) => ({
      project: {
        ...state.project,
        ...syncFloorGeometry(
          [...state.project.objects, ...copiedObjects],
          floors,
          nextFloorId
        ),
        activeFloorId: nextFloorId,
        updatedAt: new Date().toISOString(),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
    return nextFloorId;
  },

  updateSettings: (patch) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        settings: {
          ...state.project.settings,
          ...patch,
        },
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  markUnsaved: () => {
    set({ saveStatus: "unsaved" });
    scheduleAutoSave(() => get().saveNow());
  },

  saveNow: () => {
    const current = get().project;
    set({ saveStatus: "saving" });
    try {
      const updated: ProjectData = {
        ...current,
        updatedAt: new Date().toISOString(),
      };
      saveProjectToLocalStorage(updated);
      set({
        project: updated,
        saveStatus: "saved",
        lastSavedAt: updated.updatedAt,
      });
      return true;
    } catch (err) {
      console.error("Error saving project:", err);
      set({ saveStatus: "error" });
      return false;
    }
  },

  insertObjects: (objects) => {
    if (objects.length === 0) return;
    // Assign default names to objects lacking a name
    const withNames = objects.map((obj) => {
      if (!obj.name || obj.name.trim() === "") {
        const existing = get().project.objects.filter((o) => o.type === obj.type);
        const count = existing.length + 1;
        const base = {
          wall: "Wall",
          room: "Room",
          plot: "Plot",
          terrace: "Terrace",
          roof: "Roof",
          fence: "Fence",
          rectangle: "Rectangle",
          line: "Line",
          column: "Column",
          beam: "Beam",
          stairs: "Stairs",
          door: "Door",
          window: "Window",
          "sliding-door": "Sliding Door",
          opening: "Opening",
          "floor-opening": "Floor Opening",
          sofa: "Sofa",
          bed: "Bed",
          chair: "Chair",
          table: "Table",
          wardrobe: "Wardrobe",
          kitchen: "Kitchen",
          lamp: "Lamp",
          decor: "Decor",
          "linear-dimension": "Dimension",
          "aligned-dimension": "Dimension",
          "area-measurement": "Measurement",
          "perimeter-measurement": "Measurement",
          tree: "Tree",
          plant: "Plant",
          "outdoor-furniture": "Outdoor Furniture",
          path: "Path",
          light: "Light",
          switch: "Switch",
          outlet: "Outlet",
          "electrical-symbol": "Electrical Symbol",
          text: "Text",
        }[obj.type] || "Object";
        return { ...obj, name: `${base} ${count}` } as typeof obj;
      }
      return obj;
    });
    set((state) => {
      const existingIds = new Set(state.project.objects.map((o) => o.id));
      const toAdd = withNames
        .filter((o) => !existingIds.has(o.id))
        .map((obj) => {
          const hostFloorId = isOpeningObject(obj) && obj.hostWallId
            ? state.project.objects.find((candidate) => candidate.id === obj.hostWallId)?.floorId
            : undefined;
          const floorId = obj.floorId && state.project.floors.some((floor) => floor.id === obj.floorId)
            ? obj.floorId
            : hostFloorId ?? state.project.activeFloorId;
          return normalizePlanObject({ ...obj, floorId } as PlanObject);
        });
      return {
        project: {
          ...state.project,
          updatedAt: new Date().toISOString(),
          ...syncFloorGeometry(
            [...state.project.objects, ...toAdd],
            state.project.floors,
            state.project.activeFloorId
          ),
        },
        saveStatus: "unsaved",
      };
    });
    scheduleAutoSave(() => get().saveNow());
  },

  removeObjectsById: (ids) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        ...syncFloorGeometry(
          state.project.objects.filter((o) => !idSet.has(o.id)),
          state.project.floors,
          state.project.activeFloorId
        ),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  patchObjects: (patches, markUnsaved = true) => {
    if (patches.length === 0) return;
    const patchMap = new Map(patches.map((p) => [p.id, p.patch]));
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        ...syncFloorGeometry(state.project.objects.map((obj) => {
          const patch = patchMap.get(obj.id);
          if (!patch) return obj;
          if (isWallObject(obj)) {
            return syncWallGeometryFields(obj, patch as Partial<typeof obj>);
          }
          return { ...obj, ...patch } as PlanObject;
        }), state.project.floors, state.project.activeFloorId),
      },
      saveStatus: markUnsaved ? "unsaved" : state.saveStatus,
    }));
    if (markUnsaved) {
      scheduleAutoSave(() => get().saveNow());
    }
  },

  setObjects: (objects) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        ...syncFloorGeometry(objects.map((obj) => normalizePlanObject({
          ...obj,
          floorId: obj.floorId ?? state.project.activeFloorId,
        } as PlanObject)), state.project.floors, state.project.activeFloorId),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  setLayers: (layers) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        layers,
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  patchLayer: (layerId, patch) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        layers: state.project.layers.map((l) =>
          l.id === layerId ? { ...l, ...patch } : l
        ),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  patchFloor: (floorId, patch) => {
    set((state) => {
      const floors = state.project.floors.map((floor) =>
        floor.id === floorId ? { ...floor, ...patch } : floor
      );
      return {
        project: {
          ...state.project,
          updatedAt: new Date().toISOString(),
          ...syncFloorGeometry(
            state.project.objects,
            floors,
            state.project.activeFloorId
          ),
        },
        saveStatus: "unsaved",
      };
    });
    scheduleAutoSave(() => get().saveNow());
  },

  setGuides: (guides) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        guides,
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  addGuide: (guide) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        guides: [...(state.project.guides ?? []), guide],
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  updateGuide: (id, patch) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        guides: (state.project.guides ?? []).map((g) =>
          g.id === id ? { ...g, ...patch } : g
        ),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },

  removeGuide: (id) => {
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        guides: (state.project.guides ?? []).filter((g) => g.id !== id),
      },
      saveStatus: "unsaved",
    }));
    scheduleAutoSave(() => get().saveNow());
  },
}));
