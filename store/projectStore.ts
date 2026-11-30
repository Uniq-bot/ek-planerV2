import { create } from "zustand";
import { isWallObject, type PlanObject } from "@/types/objects";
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
  loadProjectFromLocalStorage,
  saveProjectToLocalStorage,
} from "@/lib/storage/localProjectStorage";
import {
  createBlankProject,
  createStarterProject,
} from "@/lib/storage/sampleProject";

interface ProjectState {
  project: ProjectData;
  hydrated: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;

  initializeFromStorage: () => void;
  setProject: (project: ProjectData, markUnsaved?: boolean) => void;
  newBlankProject: (name?: string) => void;
  loadSampleProject: () => void;
  renameProject: (name: string) => void;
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

function normalizeProjectData(project: ProjectData): ProjectData {
  return {
    ...project,
    objects: project.objects.map(normalizePlanObject),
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
    const initial = normalizeProjectData(saved ?? createStarterProject());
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

  newBlankProject: (name = "Untitled Floor Plan") => {
    const fresh = createBlankProject(name);
    set({ project: fresh, saveStatus: "unsaved" });
    get().saveNow();
  },

  loadSampleProject: () => {
    const sample = normalizeProjectData(createStarterProject());
    set({ project: sample, saveStatus: "unsaved" });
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
          rectangle: "Rectangle",
          line: "Line",
          column: "Column",
          beam: "Beam",
          stairs: "Stairs",
          door: "Door",
          window: "Window",
          "sliding-door": "Sliding Door",
          opening: "Opening",
          sofa: "Sofa",
          bed: "Bed",
          chair: "Chair",
          table: "Table",
          wardrobe: "Wardrobe",
          kitchen: "Kitchen",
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
        .map(normalizePlanObject);
      return {
        project: {
          ...state.project,
          updatedAt: new Date().toISOString(),
          objects: [...state.project.objects, ...toAdd],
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
        objects: state.project.objects.filter((o) => !idSet.has(o.id)),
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
        objects: state.project.objects.map((obj) => {
          const patch = patchMap.get(obj.id);
          if (!patch) return obj;
          if (isWallObject(obj)) {
            return syncWallGeometryFields(obj, patch as Partial<typeof obj>);
          }
          return { ...obj, ...patch } as PlanObject;
        }),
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
        objects: objects.map(normalizePlanObject),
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
    set((state) => ({
      project: {
        ...state.project,
        updatedAt: new Date().toISOString(),
        floors: state.project.floors.map((floor) =>
          floor.id === floorId ? { ...floor, ...patch } : floor
        ),
      },
      saveStatus: "unsaved",
    }));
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
