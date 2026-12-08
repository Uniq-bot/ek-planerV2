jest.mock("nanoid", () => ({ nanoid: jest.fn(() => "electrical-test-id") }));

import { createDeleteObjectsCommand } from "@/lib/commands/historyCommands";
import { ELECTRICAL_CATALOG, applyElectricalCatalogItem, getElectricalCatalogItem } from "./catalog";
import { ELECTRICAL_VARIANTS } from "@/types/objects";
import { useEditorStore } from "@/store/editorStore";
import { PLAN_MESH_SCALE, planToModelPosition } from "@/lib/3d/planOrientation";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { createStampObject, createWallFromEndpoints } from "@/lib/geometry/objectFactory";
import { cloneObjectsWithOffset } from "@/lib/interactions/selectionInteractions";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { ElectricalObject, FurnitureObject, PlanObject } from "@/types/objects";
import { toggleLightLink } from "./actions";
import { electricalLinks, getElectricalPreview, isSwitchableLight, snapElectricalPoint } from "./planning";

const blank = createBlankProject();
const floorId = blank.activeFloorId;
const makePoint = (type: ElectricalObject["type"], id: string, patch?: Partial<ElectricalObject>) => ({
  ...createStampObject(type, { x: 0, y: 0 }, blank.settings) as ElectricalObject, id, floorId, ...patch,
});
const control = makePoint("switch", "control");
const light = makePoint("light", "light");
const otherLight = makePoint("light", "other-light");
const catalogLight: FurnitureObject = {
  ...light, type: "lamp", id: "tube", layerId: "furniture", assetId: "tube-light",
  shape: "rectangle", material: "metal", color: "#ffffff",
};
const upstairs = { ...blank.floors[0], id: "upstairs", name: "Upstairs", elevationMm: 3000 };

const plan = () => useProjectStore.getState().project;
const setup = (objects: PlanObject[]) => {
  useProjectStore.setState({ project: { ...blank, floors: [...blank.floors, upstairs], objects } });
  useHistoryStore.getState().clearHistory();
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

test("wall points snap to the correct face from both sides but not across a room", () => {
  const wall = createWallFromEndpoints({ x: 0, y: 0 }, { x: 2500, y: 0 }, blank.settings);
  expect(snapElectricalPoint({ x: 700, y: 110 }, [wall], 0.1)).toEqual({ x: 700, y: 89, rotation: 0 });
  expect(snapElectricalPoint({ x: 700, y: -110 }, [wall], 0.1)).toEqual({ x: 700, y: -89, rotation: 180 });
  expect(snapElectricalPoint({ x: 700, y: 800 }, [wall], 0.1)).toBeNull();
});

test("supports a real catalog emitter and one switch controlling a bank of fixtures", () => {
  expect(isSwitchableLight(catalogLight)).toBe(true);
  const linked = { ...control, linkedLightIds: [light.id, light.id, catalogLight.id, "missing", "outlet", "upper-light"] };
  const { links } = electricalLinks([linked, light, otherLight, catalogLight,
    makePoint("outlet", "outlet"), makePoint("light", "upper-light", { floorId: upstairs.id })], floorId);
  expect(links.map(({ light }) => light.id)).toEqual([light.id, catalogLight.id]);
  expect([...getElectricalPreview(links, new Set([control.id])).switchedLights]).toEqual([light.id, catalogLight.id]);
  expect(getElectricalPreview(links).switches.get(control.id)).toBe(true);
});

test("linking, unlinking, save validation and undo keep stable fixture IDs", () => {
  setup([control, light, otherLight]);
  toggleLightLink(control.id, light.id);
  expect(electricalLinks(ProjectDataSchema.parse(JSON.parse(JSON.stringify(plan()))).objects, floorId)
    .controllerByLight.get(light.id)).toBe(control.id);
  toggleLightLink(control.id, light.id);
  expect(electricalLinks(plan().objects, floorId).links).toHaveLength(0);
  useHistoryStore.getState().undo();
  expect(electricalLinks(plan().objects, floorId).links).toHaveLength(1);
});

test("deleting a fixture clears the link and undo restores it", () => {
  setup([{ ...control, linkedLightIds: [light.id] }, light]);
  useHistoryStore.getState().executeCommand(createDeleteObjectsCommand([light]));
  expect(plan().objects[0]).toHaveProperty("linkedLightIds", []);
  useHistoryStore.getState().undo();
  expect(electricalLinks(plan().objects, floorId).links).toHaveLength(1);
});

test("locked switches and second controllers can't make conflicting changes", () => {
  setup([{ ...control, linkedLightIds: [light.id] }, makePoint("switch", "competitor"),
    makePoint("switch", "locked", { locked: true }), light, otherLight]);
  toggleLightLink("competitor", light.id);
  toggleLightLink("locked", otherLight.id);
  expect(plan().objects[1]).not.toHaveProperty("linkedLightIds");
  expect(plan().objects[2]).not.toHaveProperty("linkedLightIds");
});

test("copying a switch without its light does not control the original", () => {
  const copies = cloneObjectsWithOffset([{ ...control, linkedLightIds: [light.id] }]);
  expect(copies[0]).toHaveProperty("linkedLightIds", []);
});

test("3D electrical points respect hidden layers and excluded floors", () => {
  setup([light, makePoint("light", "upper", { floorId: upstairs.id })]);
  const { objects, layers, floors, activeFloorId } = plan();
  expect(deriveSceneModel({ objects, layers, floors, activeFloorId, visibleFloorIds: [floorId] })
    .electrical.map(({ object }) => object.id)).toEqual([light.id]);
  expect(deriveSceneModel({ objects, layers: layers.map((layer) =>
    layer.id === "electrical" ? { ...layer, visible: false } : layer), floors, activeFloorId }).electrical).toEqual([]);
});

test("electrical fixtures keep both north and south plan positions inside the reflected 3D model", () => {
  for (const y of [-1800, 2450]) {
    const fixture = makePoint("light", "light", { x: 1350, y, elevationMm: 2700 });
    const local = planToModelPosition(fixture.x, upstairs.elevationMm + fixture.elevationMm, fixture.y);
    expect(local.map((value, axis) => value * PLAN_MESH_SCALE[axis])).toEqual([1.35, 5.7, y / 1000]);
  }
});

test("all catalog fixtures stamp, serialize, and resolve with matching types", () => {
  expect(new Set(ELECTRICAL_CATALOG.map((item) => item.id)).size).toBe(ELECTRICAL_CATALOG.length);
  expect(ELECTRICAL_CATALOG).toHaveLength(ELECTRICAL_VARIANTS.length);
  const objects = ELECTRICAL_CATALOG.map((item) => {
    expect(getElectricalCatalogItem(item.id)).toBe(item);
    const base = makePoint(item.tool, item.id);
    const placed = applyElectricalCatalogItem(base, item.id, 2550);
    expect(placed).toMatchObject({ variant: item.id, name: item.name, type: item.tool, layerId: "electrical",
      elevationMm: item.mount === "ceiling" ? 2550 : item.elevationMm });
    expect(isSwitchableLight(placed)).toBe(item.group === "Lighting");
    return placed;
  });
  expect(ProjectDataSchema.parse({ ...blank, objects }).objects).toEqual(objects);
});

test("stores a catalog variant without altering the basic electrical shortcuts", () => {
  const editor = useEditorStore.getState();
  editor.selectElectricalVariant("split-ac");
  expect(useEditorStore.getState()).toMatchObject({ activeTool: "electrical-symbol", selectedElectricalVariant: "split-ac" });
  editor.setActiveTool("outlet");
  expect(useEditorStore.getState()).toMatchObject({ activeTool: "outlet", selectedElectricalVariant: null });
});
