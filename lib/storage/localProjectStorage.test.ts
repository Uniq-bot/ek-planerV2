import type { FloorOpeningObject, FurnitureObject, WallObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";
import { DEFAULT_LAYERS, DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import { loadProjectFromLocalStorage, saveProjectToLocalStorage } from "./localProjectStorage";

describe("project height persistence", () => {
  const values = new Map<string, string>();
  const fakeLocalStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };

  beforeEach(() => {
    values.clear();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: fakeLocalStorage, location: { search: "" } },
    });
  });

  afterAll(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  test("keeps existing millimetre heights through save and reload", () => {
    const wall = {
      id: "wall-persisted-height",
      type: "wall" as const,
      name: "Tall wall",
      x: 0,
      y: 0,
      width: 3000,
      height: 3500,
      depth: 150,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      material: "concrete" as const,
      preciseWallEnds: true,
      wallMaterial: {
        materialId: "finish-brick",
        textureAssetId: "brick-wall-09",
        scaleX: 2,
        scaleY: 1.5,
        roughness: 0.92,
        materialType: "brick" as const,
      },
    };
    const project: ProjectData = {
      id: "p-height-persistence",
      schemaVersion: 1,
      name: "Height persistence test",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      activeFloorId: "ground",
      floors: [{
        id: "ground",
        name: "Ground Floor",
        elevationMm: 0,
        floorToFloorHeightMm: 3000,
        defaultCeilingHeightMm: 2700,
        slabThicknessMm: 150,
        ceilingThicknessMm: 120,
        ceilingTextureId: "warm-slats",
        autoWallLoopFloors: false,
        slabInsetMm: 20,
      }],
      layers: DEFAULT_LAYERS.map((layer) => ({ ...layer })),
      objects: [wall, {
        id: "furniture-persisted-asset",
        assetId: "sofa-single",
        type: "sofa",
        name: "Single Sofa",
        x: 1200,
        y: 1500,
        width: 1000,
        depth: 920,
        height: 850,
        elevationMm: 0,
        rotation: 0,
        layerId: "furniture",
        visible: true,
        locked: false,
        shape: "rounded",
        material: "fabric",
        color: "#B99474",
        category: "living",
        subcategory: "sofa",
        anchorPoint: "center",
        createdAt: "2026-01-01T00:00:00.000Z",
        modifiedAt: "2026-01-01T00:00:00.000Z",
      } satisfies FurnitureObject, {
        id: "furniture-persisted-light",
        assetId: "tube-light",
        type: "lamp",
        name: "Tube Light",
        x: 2300,
        y: 1800,
        width: 1200,
        depth: 100,
        height: 90,
        elevationMm: 2550,
        rotation: 0,
        layerId: "furniture",
        visible: true,
        locked: false,
        shape: "rectangle",
        material: "metal",
        color: "#E7E5E4",
        category: "lighting",
        subcategory: "tube-light",
      } satisfies FurnitureObject, {
        id: "polygon-floor-opening",
        type: "floor-opening",
        name: "Vent shaft",
        x: 2600,
        y: 2000,
        width: 600,
        depth: 600,
        height: 0,
        elevationMm: 0,
        rotation: 15,
        layerId: "walls",
        visible: true,
        locked: false,
        floorId: "ground",
        openingType: "service-ventilation",
        shape: "polygon",
        polygonPoints: [{ x: -300, y: -300 }, { x: 300, y: -300 }, { x: 0, y: 300 }],
      } satisfies FloorOpeningObject],
      settings: { ...DEFAULT_PROJECT_SETTINGS },
    };

    saveProjectToLocalStorage(project);
    window.location.search = "?starter=circuit-house";
    expect(loadProjectFromLocalStorage()).toBeNull();
    saveProjectToLocalStorage({ ...project, id: "demo", name: "Circuit demo" });
    expect(loadProjectFromLocalStorage()?.id).toBe("demo");
    window.location.search = "";
    expect(loadProjectFromLocalStorage()?.id).toBe(project.id);
    const reloaded = loadProjectFromLocalStorage();
    expect(reloaded?.floors[0].ceilingTextureId).toBe("warm-slats");
    expect(reloaded?.floors[0].autoWallLoopFloors).toBe(false);
    expect(reloaded?.objects.find((object) => object.id === wall.id)).toMatchObject({ preciseWallEnds: true });

    expect(reloaded?.objects[0].height).toBe(3500);
    expect(reloaded?.objects[0]).toMatchObject({
      wallMaterial: {
        materialId: "finish-brick",
        textureAssetId: "brick-wall-09",
        scaleX: 2,
        scaleY: 1.5,
        roughness: 0.92,
        materialType: "brick",
      },
    });
    expect(reloaded?.objects[1]).toMatchObject({
      assetId: "sofa-single",
      category: "living",
      subcategory: "sofa",
      width: 1000,
      depth: 920,
      height: 850,
    });
    expect(reloaded?.objects[2]).toMatchObject({
      assetId: "tube-light",
      type: "lamp",
      category: "lighting",
      elevationMm: 2550,
    });
    expect(reloaded?.objects[3]).toMatchObject({
      type: "floor-opening",
      openingType: "service-ventilation",
      shape: "polygon",
      rotation: 15,
      floorId: "ground",
      polygonPoints: [{ x: -300, y: -300 }, { x: 300, y: -300 }, { x: 0, y: 300 }],
    });
  });

  test("loads older projects without wall texture settings or assignments", () => {
    const wall: WallObject = {
      id: "legacy-wall",
      type: "wall",
      name: "Legacy wall",
      x: 1000,
      y: 0,
      width: 2000,
      height: 2700,
      depth: 150,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      material: "concrete",
    };
    const project: ProjectData = {
      id: "legacy-project",
      schemaVersion: 1,
      name: "Older project",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      activeFloorId: "ground",
      floors: [{
        id: "ground",
        name: "Ground Floor",
        elevationMm: 0,
        floorToFloorHeightMm: 3000,
        defaultCeilingHeightMm: 2700,
        slabThicknessMm: 150,
        ceilingThicknessMm: 120,
        slabInsetMm: 20,
      }],
      layers: DEFAULT_LAYERS.map((layer) => ({ ...layer })),
      objects: [wall],
      settings: { ...DEFAULT_PROJECT_SETTINGS },
    };
    const legacyProject = JSON.parse(JSON.stringify(project)) as {
      settings: Record<string, unknown>;
      objects: unknown[];
      floors: Array<Record<string, unknown>>;
    };
    delete legacyProject.settings.defaultWallMaterial;
    for (const floor of legacyProject.floors) {
      delete floor.floorToFloorHeightMm;
      delete floor.slabThicknessMm;
      delete floor.ceilingThicknessMm;
      delete floor.slabInsetMm;
    }
    values.set("ek-planner:project:v1", JSON.stringify(legacyProject));

    const loaded = loadProjectFromLocalStorage();

    expect(loaded?.settings.defaultWallMaterial).toEqual(DEFAULT_PROJECT_SETTINGS.defaultWallMaterial);
    expect(loaded?.floors[0]).toMatchObject({
      floorToFloorHeightMm: 2700,
      slabThicknessMm: 150,
      ceilingThicknessMm: 120,
      slabInsetMm: 0,
    });
    expect(loaded?.objects[0]).not.toHaveProperty("wallMaterial");
  });
});
