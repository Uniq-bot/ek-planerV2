import type { FloorOpeningObject, RoomObject, StructureObject, WallObject } from "@/types/objects";

jest.mock("nanoid", () => ({ nanoid: () => "test-command-id" }));

import { createAddObjectsCommand, createDeleteObjectsCommand, createMoveReferenceImageCommand, createReferenceImageCommand, createUpdateFloorCommand, createUpdateObjectsCommand } from "./historyCommands";
import { attachWallDimension } from "@/lib/measurements/liveDimensions";
import { createMeasurementDimension } from "@/lib/geometry/objectFactory";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useHistoryStore } from "@/store/historyStore";
import { useEditorStore } from "@/store/editorStore";
import { actionDeleteObjects, actionDeleteSelection } from "@/lib/interactions/editorActions";
import { useProjectStore } from "@/store/projectStore";

const testWall: WallObject = {
  id: "wall-height-test",
  type: "wall",
  name: "Wall",
  x: 0,
  y: 0,
  width: 3000,
  height: 2700,
  depth: 150,
  elevationMm: 0,
  rotation: 0,
  layerId: "walls",
  visible: true,
  locked: false,
  material: "concrete",
};

describe("height history commands", () => {
  const originalProject = useProjectStore.getState().project;
  const originalLayers = originalProject.layers;
  beforeEach(() => {
    jest.useFakeTimers();
    const project = originalProject;
    useProjectStore.setState({
      project: {
        ...project,
        objects: [{ ...testWall }],
        floors: project.floors.map((floor, index) =>
          index === 0 ? { ...floor, defaultCeilingHeightMm: 2700 } : floor
        ),
      },
      saveStatus: "saved",
    });
    useHistoryStore.setState({ past: [], future: [] });
  });

  afterEach(() => {
    const store = useProjectStore.getState();
    useProjectStore.setState({ project: {
      ...store.project,
      layers: originalLayers,
    } });
    useEditorStore.getState().setSelectedIds([]);
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test("wall edits carry exact dimensions through undo, redo and serialization", () => {
    const start = { x: -1500, y: 0 }, end = { x: 1500, y: 0 };
    const dim = attachWallDimension(createMeasurementDimension("aligned-dimension", start, end), [testWall], start, end);
    const project = useProjectStore.getState().project;
    useProjectStore.setState({ project: { ...project, objects: [testWall, dim] } });
    const history = useHistoryStore.getState();
    const saved = () => ProjectDataSchema.parse(JSON.parse(JSON.stringify(useProjectStore.getState().project))).objects[1];
    history.executeCommand(createUpdateObjectsCommand([{
      id: testWall.id, before: { width: 3000 }, after: { width: 4250.125 },
    }]));
    expect(saved()).toMatchObject({ width: 4250.125, attachedRefs: dim.attachedRefs });
    useHistoryStore.getState().undo();
    expect(saved().width).toBe(3000);
    useHistoryStore.getState().redo();
    expect(saved().width).toBe(4250.125);
  });

  test("wall shrink cannot strand or overlap hosted openings", () => {
    const opening = (x: number) => ({
      ...testWall, id: String(x), type: "window" as const, width: 800, height: 900, x,
      hostWallId: testWall.id, offsetFromWallCenter: x, sillHeight: 950, doorSwing: "left-in" as const,
    });
    const project = useProjectStore.getState().project;
    useProjectStore.setState({ project: { ...project, objects: [testWall, opening(-800), opening(800)] } });
    const resize = (width: number) => createUpdateObjectsCommand([{
      id: testWall.id, before: { width: 3000 }, after: { width },
    }]).validate?.();
    expect(resize(700)).toMatch(/beyond/);
    expect(resize(1500)).toMatch(/overlap/);
    expect(resize(2000)).toBeNull();
  });

  test.each(["ft", "in", "cm"] as const)("importing a scaled reference fits the workspace and saves %s with one undo", (unit) => {
    const before = useProjectStore.getState().project;
    const image = {
      dataUrl: "data:image/png;base64,abc", x: -2000, y: -1000, widthMm: 15240, aspectRatio: 2, opacity: 0.4, visible: true,
    };
    const history = useHistoryStore.getState();
    useEditorStore.getState().setViewportSize(900, 600);
    history.executeCommand(createReferenceImageCommand(image, "Import reference image", unit));
    const imported = useProjectStore.getState().project;
    expect(imported.objects).toBe(before.objects);
    expect(imported.settings).toEqual({ ...before.settings, unit });
    expect(ProjectDataSchema.parse(imported).referenceImage).toEqual(image);
    expect(useEditorStore.getState().zoom).toBeCloseTo((900 - 144) / (image.widthMm * 0.1));
    history.undo();
    expect(useProjectStore.getState().project.referenceImage).toBeUndefined();
    expect(useProjectStore.getState().project.settings).toEqual(before.settings);
    history.redo();
    expect(useProjectStore.getState().project.referenceImage).toEqual(image);
    expect(useProjectStore.getState().project.settings.unit).toBe(unit);
    useProjectStore.getState().updateSettings({ unit: "mm" });
    history.undo();
    expect(useProjectStore.getState().project.settings.unit).toBe("mm");
  });

  test.each([undefined, "ft²", "m²"] as const)("plot calibration with area unit %s and grid survive validation, undo and redo", (areaUnit) => {
    const before = useProjectStore.getState().project;
    const plot = {
      area: { ropani: 0, aana: 4, paisa: 0, daam: 0 },
      areaUnit,
      boundary: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
    };
    const image = {
      dataUrl: "data:image/png;base64,abc", x: 0, y: 0, widthMm: 37 * 304.8, aspectRatio: 1, opacity: 0.4, visible: true, plot,
    };
    const history = useHistoryStore.getState();
    history.executeCommand(createReferenceImageCommand(image, "Scale from land area", "in", 304.8));
    const saved = JSON.parse(JSON.stringify(useProjectStore.getState().project));
    expect(ProjectDataSchema.parse(saved).referenceImage).toEqual(image);
    expect(saved.settings).toEqual({ ...before.settings, unit: "in", gridSizeMm: 304.8 });
    expect(ProjectDataSchema.safeParse({ ...saved, referenceImage: { ...image, widthMm: 10000 } }).success).toBe(false);
    saved.referenceImage.plot.boundary[0].x = -1;
    expect(ProjectDataSchema.safeParse(saved).success).toBe(false);
    history.undo();
    expect(useProjectStore.getState().project.settings).toEqual(before.settings);
    expect(useProjectStore.getState().project.referenceImage).toBeUndefined();
    history.redo();
    expect(useProjectStore.getState().project.referenceImage).toEqual(image);
    expect(useProjectStore.getState().project.settings.gridSizeMm).toBe(304.8);
    useProjectStore.getState().updateSettings({ gridSizeMm: 100 });
    history.undo();
    expect(useProjectStore.getState().project.settings.gridSizeMm).toBe(100);
  });

  test("deleting the selected reference preserves plan objects and is reversible", () => {
    const referenceImage = {
      dataUrl: "data:image/png;base64,abc", x: 225, y: -120, widthMm: 8000, aspectRatio: 1.5, opacity: 0.4, visible: true,
    };
    useProjectStore.getState().setReferenceImage(referenceImage);
    const editor = useEditorStore.getState();
    editor.setSelectedIds([testWall.id]);
    editor.selectRegion({ kind: "reference" });
    expect(useEditorStore.getState().selectedIds).toEqual([]);
    actionDeleteSelection();
    expect(useEditorStore.getState().selectedRegion).toBeNull();
    expect(useProjectStore.getState().project.referenceImage).toBeUndefined();
    expect(useProjectStore.getState().project.objects).toEqual([testWall]);
    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.referenceImage).toEqual(referenceImage);
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.referenceImage).toBeUndefined();
    useHistoryStore.getState().undo();
    editor.selectRegion({ kind: "reference" });
    editor.setSelectedIds([testWall.id]);
    expect(useEditorStore.getState().selectedRegion).toBeNull();
    actionDeleteSelection();
    expect(useProjectStore.getState().project.referenceImage).toEqual(referenceImage);
  });

  test("moving the reference image is one edit and undo preserves later visibility and opacity changes", () => {
    const referenceImage = {
      dataUrl: "data:image/png;base64,abc", x: -300, y: 100, widthMm: 8000, aspectRatio: 1.5, opacity: 0.4, visible: true,
    };
    const project = useProjectStore.getState().project;
    useProjectStore.setState({ project: { ...project, referenceImage } });
    expect(createMoveReferenceImageCommand(referenceImage)).toBeNull();
    const position = { x: 44.125, y: -120 };
    useHistoryStore.getState().executeCommand(createMoveReferenceImageCommand(position)!);
    const moved = useProjectStore.getState().project;
    expect(moved.referenceImage).toEqual({ ...referenceImage, ...position });
    expect(moved.objects).toBe(project.objects);
    expect(useProjectStore.getState().saveStatus).toBe("unsaved");
    const changes = { opacity: 0.65, visible: false };
    useProjectStore.getState().setReferenceImage({ ...moved.referenceImage!, ...changes });
    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.referenceImage).toEqual({ ...referenceImage, ...changes });
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.referenceImage).toEqual({ ...referenceImage, ...changes, ...position });
  });

  test("bulk wall dimensions and dependent floors undo and redo together", () => {
    const project = useProjectStore.getState().project;
    const base = { ...project.floors[0], id: "ground", parentFloorId: undefined, elevationMm: 0 };
    const walls = [{ ...testWall, floorId: "ground" }, { ...testWall, id: "second-wall", y: 5000, floorId: "ground" }];
    useProjectStore.getState().setProject({ ...project, activeFloorId: "ground", objects: walls,
      floors: [base, { ...base, id: "first", parentFloorId: "ground", elevationMm: 2700 },
        { ...base, id: "second", parentFloorId: "first", elevationMm: 5700, floorToFloorHeightMm: 3000 }],
    });
    const before = useProjectStore.getState().project.floors.map((floor) => floor.elevationMm);
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand(walls.map((wall) => ({
      id: wall.id, before: { height: wall.height, depth: wall.depth }, after: { height: 3500, depth: 200 },
    }))));
    const changed = useProjectStore.getState().project;
    expect(changed.objects.filter((object) => object.type === "wall").map((wall) => [wall.height, wall.depth]))
      .toEqual([[3500, 200], [3500, 200]]);
    expect(changed.floors.map((floor, index) => floor.elevationMm - before[index])).toEqual([0, 800, 800]);
    expect(useHistoryStore.getState().past).toHaveLength(1);
    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.floors.map((floor) => floor.elevationMm)).toEqual(before);
    expect(useProjectStore.getState().project.objects.filter((object) => object.type === "wall").map((wall) => wall.height)).toEqual([2700, 2700]);
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.floors).toEqual(changed.floors);
  });

  test("overlapping wall additions do not change project data or history", () => {
    useHistoryStore.getState().executeCommand(createAddObjectsCommand([{ ...testWall, id: "duplicate" }]));
    expect(useProjectStore.getState().project.objects).toHaveLength(1);
    expect(useHistoryStore.getState().past).toHaveLength(0);
  });

  test("ordinary wall moves can temporarily overlap and still undo/redo", () => {
    const second = { ...testWall, id: "second", y: 1000 };
    useHistoryStore.getState().executeCommand(createAddObjectsCommand([second]));
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([
      { id: second.id, before: { y: 1000 }, after: { y: 0 } },
    ]));
    expect(useProjectStore.getState().project.objects.find((object) => object.id === second.id)?.y).toBe(0);
    expect(useHistoryStore.getState().past).toHaveLength(2);
    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects.find((object) => object.id === second.id)?.y).toBe(1000);
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.objects.find((object) => object.id === second.id)?.y).toBe(0);
  });

  test("wall shape edits still reject overlaps and allow crossings", () => {
    const second = { ...testWall, id: "second", x: 2000, y: 0, width: 1000 };
    useHistoryStore.getState().executeCommand(createAddObjectsCommand([second]));
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([
      { id: second.id, before: { width: 1000 }, after: { width: 2400 } },
    ]));
    expect(useProjectStore.getState().project.objects.find((object) => object.id === second.id)?.width).toBe(1000);
    expect(useHistoryStore.getState().past).toHaveLength(1);
    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([
      { id: second.id, before: { x: 2000, rotation: 0 }, after: { x: 0, rotation: 90 } },
    ]));
    expect(useProjectStore.getState().project.objects.find((object) => object.id === second.id)?.rotation).toBe(90);
    expect(useHistoryStore.getState().past).toHaveLength(2);
  });

  test("explicit 3D deletion removes only its target, supports undo/redo and skips locked objects", () => {
    const locked = { ...testWall, id: "locked", y: 2000, locked: true };
    const store = useProjectStore.getState();
    const layers = store.project.layers;
    const layerId = layers.find((layer) => layer.id !== testWall.layerId)!.id;
    const protectedByLayer = { ...testWall, id: "layer-locked", y: 4000, layerId };
    useProjectStore.setState({ project: {
      ...store.project,
      objects: [testWall, locked, protectedByLayer],
      layers: layers.map((layer) => layer.id === layerId ? { ...layer, locked: true } : layer),
    } });
    useEditorStore.getState().setSelectedIds([locked.id]);
    expect(actionDeleteObjects([locked.id, protectedByLayer.id])).toBe(false);
    expect(useHistoryStore.getState().past).toHaveLength(0);
    expect(actionDeleteObjects([testWall.id])).toBe(true);
    expect(useProjectStore.getState().project.objects.map(({ id }) => id)).toEqual([locked.id, protectedByLayer.id]);
    expect(useEditorStore.getState().selectedIds).toEqual([locked.id]);
    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects.some(({ id }) => id === testWall.id)).toBe(true);
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.objects.some(({ id }) => id === testWall.id)).toBe(false);
  });

  test("object height edits undo and redo through the shared project store", () => {
    const command = createUpdateObjectsCommand(
      [{ id: testWall.id, before: { height: 2700 }, after: { height: 3500 } }],
      "Set Wall height"
    );
    useHistoryStore.getState().executeCommand(command);
    expect(useProjectStore.getState().project.objects[0].height).toBe(3500);
    expect(useProjectStore.getState().saveStatus).toBe("unsaved");

    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects[0].height).toBe(2700);

    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.objects[0].height).toBe(3500);
    expect(useProjectStore.getState().project.objects[0].width).toBe(3000);
    expect(useProjectStore.getState().project.objects[0].depth).toBe(150);

    jest.advanceTimersByTime(450);
    expect(useProjectStore.getState().saveStatus).toBe("saved");
  });

  test("room ceiling defaults undo and redo on their existing floor record", () => {
    const floor = useProjectStore.getState().project.floors[0];
    const command = createUpdateFloorCommand(
      floor.id,
      { defaultCeilingHeightMm: 2700 },
      { defaultCeilingHeightMm: 3200 },
      "Set Ground Floor ceiling height"
    );
    useHistoryStore.getState().executeCommand(command);
    expect(useProjectStore.getState().project.floors[0].defaultCeilingHeightMm).toBe(3200);

    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.floors[0].defaultCeilingHeightMm).toBe(2700);

    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.floors[0].defaultCeilingHeightMm).toBe(3200);
  });

  test("deleting and undoing a manual floor opening removes and restores its saved cutout data", () => {
    const floorId = useProjectStore.getState().project.activeFloorId;
    const opening: FloorOpeningObject = {
      id: "manual-floor-opening",
      type: "floor-opening",
      name: "Service opening",
      x: 1000,
      y: 1000,
      width: 500,
      depth: 700,
      height: 0,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      floorId,
      openingType: "general",
      shape: "rectangle",
    };
    useProjectStore.setState((state) => ({
      project: { ...state.project, objects: [...state.project.objects, opening] },
    }));

    useHistoryStore.getState().executeCommand(createDeleteObjectsCommand([opening]));
    expect(useProjectStore.getState().project.objects.some((object) => object.id === opening.id)).toBe(false);

    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects.find((object) => object.id === opening.id)).toEqual(opening);
  });

  test("stair opening generation, movement, undo, and redo stay linked in project data", () => {
    const current = useProjectStore.getState().project;
    const ground = { ...current.floors[0], id: "ground", name: "Ground", elevationMm: 0, floorToFloorHeightMm: 3000 };
    const upper = {
      ...ground,
      id: "upper",
      name: "Upper",
      elevationMm: 3000,
      parentFloorId: "ground",
    };
    const upperRoom: RoomObject = {
      id: "upper-room",
      type: "room",
      name: "Upper room",
      x: 0,
      y: 0,
      width: 5000,
      depth: 4000,
      height: 2700,
      elevationMm: 0,
      rotation: 0,
      layerId: "room-labels",
      visible: true,
      locked: false,
      floorId: "upper",
      roomCategory: "hall",
      floorMaterial: "concrete",
      floorSurfaceEnabled: true,
      fillColor: "#cccccc",
      showArea: true,
    };
    const stair: StructureObject = {
      id: "linked-stair",
      type: "stairs",
      name: "Stair",
      x: 0,
      y: 0,
      width: 1000,
      depth: 1500,
      height: 3000,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      floorId: "ground",
      material: "concrete",
    };
    useProjectStore.setState((state) => ({
      project: {
        ...state.project,
        activeFloorId: "ground",
        floors: [ground, upper],
        objects: [upperRoom],
      },
    }));

    useHistoryStore.getState().executeCommand(createAddObjectsCommand([stair]));
    const openingId = "floor-opening:stair:linked-stair:floor:upper";
    expect(useProjectStore.getState().project.objects.find((object) => object.id === openingId)?.x).toBe(0);

    useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([
      { id: stair.id, before: { x: 0 }, after: { x: 500 } },
    ]));
    expect(useProjectStore.getState().project.objects.find((object) => object.id === openingId)?.x).toBe(500);
    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects.find((object) => object.id === openingId)?.x).toBe(0);

    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects.some((object) => object.id === openingId)).toBe(false);
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.objects.find((object) => object.id === openingId)?.x).toBe(0);
  });
});
