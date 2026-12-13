jest.mock("nanoid", () => ({ nanoid: jest.fn(() => "electrical-test-id") }));

import { createDeleteObjectsCommand } from "@/lib/commands/historyCommands";
import { ELECTRICAL_CATALOG, applyElectricalCatalogItem, getElectricalCatalogItem } from "./catalog";
import { ELECTRICAL_VARIANTS } from "@/types/objects";
import { useEditorStore } from "@/store/editorStore";
import { PLAN_MESH_SCALE, planToModelPosition } from "@/lib/3d/planOrientation";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { createStampObject, createWallFromEndpoints } from "@/lib/geometry/objectFactory";
import { cloneObjectsWithOffset } from "@/lib/interactions/selectionInteractions";
import { createCircuitCourtyardHouse } from "@/lib/storage/circuitCourtyardHouse";
import { getPlanPowerPreview, getPowerTopology, MAIN_SUPPLY_KEY, boardPowerKey, circuitPowerKey } from "./powerPreview";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { ElectricalObject, FurnitureObject, PlanObject } from "@/types/objects";
import { addBoardCircuit, assignBoardPoint, removeBoardCircuit } from "./boardActions";
import { getBoardFixtureResults, isDistributionBoard, resolveBoardCircuits } from "./boardCircuits";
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

const board = makePoint("electrical-symbol", "board", { variant: "distribution-panel" });
const outlet = makePoint("outlet", "outlet");

test("named circuits survive serialization and are independent of switch links", () => {
  setup([board, outlet, light, control]);
  expect(addBoardCircuit(board.id, " Hall lighting ")).toBe(true);
  expect(addBoardCircuit(board.id, "hall lighting")).toBe(false);
  expect(addBoardCircuit(board.id, "Outlets")).toBe(true);
  assignBoardPoint(board.id, light.id, "Hall lighting");
  assignBoardPoint(board.id, outlet.id, "Outlets");
  assignBoardPoint(board.id, control.id, "Hall lighting");
  toggleLightLink(control.id, light.id);
  const saved = ProjectDataSchema.parse(JSON.parse(JSON.stringify(plan()))).objects;
  const links = resolveBoardCircuits(saved, floorId);
  expect([...links].map(([id, link]) => [id, link.circuit])).toEqual([[light.id, "Hall lighting"], [outlet.id, "Outlets"]]);
  expect(electricalLinks(saved, floorId).controllerByLight.get(light.id)).toBe(control.id);
  assignBoardPoint(board.id, light.id, "Outlets");
  expect(resolveBoardCircuits(plan().objects, floorId).get(light.id)?.circuit).toBe("Outlets");
  useHistoryStore.getState().undo();
  expect(resolveBoardCircuits(plan().objects, floorId).get(light.id)?.circuit).toBe("Hall lighting");
  removeBoardCircuit(board.id, "Hall lighting");
  expect(resolveBoardCircuits(plan().objects, floorId).has(light.id)).toBe(false);
  expect(electricalLinks(plan().objects, floorId).controllerByLight.get(light.id)).toBe(control.id);
  useHistoryStore.getState().undo();
  expect(resolveBoardCircuits(plan().objects, floorId).has(light.id)).toBe(true);
});

test("loads cannot be assigned across storeys or to a second or locked board", () => {
  const circuit = { name: "Power", pointIds: [] };
  const upper = makePoint("outlet", "upper-outlet", { floorId: upstairs.id });
  setup([{ ...board, boardCircuits: [circuit] },
    { ...board, id: "another", boardCircuits: [circuit] },
    { ...board, id: "locked", locked: true, boardCircuits: [circuit] }, outlet, upper, light]);
  assignBoardPoint(board.id, outlet.id, circuit.name);
  assignBoardPoint("another", outlet.id, circuit.name);
  assignBoardPoint("locked", light.id, circuit.name);
  assignBoardPoint(board.id, upper.id, circuit.name);
  expect([...resolveBoardCircuits(plan().objects, floorId).keys()]).toEqual([outlet.id]);
  expect(plan().objects[1]).toHaveProperty("boardCircuits", [circuit]);
  expect(plan().objects[2]).toHaveProperty("boardCircuits", [circuit]);
});

test("deleting points prunes board links and undo restores them; board-only copies are unlinked", () => {
  setup([{ ...board, boardCircuits: [{ name: "Lights", pointIds: [light.id] }] }, light]);
  const original = plan().objects[0];
  expect(isDistributionBoard(original)).toBe(true);
  expect(cloneObjectsWithOffset([original])[0]).toHaveProperty("boardCircuits", [{ name: "Lights", pointIds: [] }]);
  useHistoryStore.getState().executeCommand(createDeleteObjectsCommand([light]));
  expect(plan().objects[0]).toHaveProperty("boardCircuits", [{ name: "Lights", pointIds: [] }]);
  useHistoryStore.getState().undo();
  expect(resolveBoardCircuits(plan().objects, floorId).get(light.id)?.board.id).toBe(board.id);
});

test("fixture search matches renamed lights and catalog types without including off-floor points", () => {
  const named = { ...light, name: "Hall fixture", variant: "pendant-light" as const };
  const tube = { ...catalogLight, name: "Kitchen worktop" };
  const upper = { ...named, id: "upper", floorId: upstairs.id };
  const points = [outlet, named, tube, upper, control];
  expect(getBoardFixtureResults(points, floorId, "PENDANT hall", true).map(({ point, number }) => [point.id, number]))
    .toEqual([[named.id, 2]]);
  expect(getBoardFixtureResults(points, floorId, "tube worktop", true).map(({ point }) => point.id)).toEqual([tube.id]);
  expect(getBoardFixtureResults(points, floorId, "outlet", true)).toHaveLength(0);
  expect(getBoardFixtureResults(points, floorId, "outlet").map(({ point }) => point.id)).toEqual([outlet.id]);
});

test("circuit demo provides two boards, four circuits, and wall controls for all lights", () => {
  const demo = ProjectDataSchema.parse(createCircuitCourtyardHouse());
  const power = getPowerTopology(demo.objects, demo.activeFloorId);
  expect(power.boards.map((entry) => entry.circuits.length)).toEqual([2, 2]);
  expect(power.supplies).toHaveLength(9);
  expect(power.links).toHaveLength(9);
  expect(new Set(power.supplies.map((entry) => entry.pointId)))
    .toEqual(new Set(power.links.map(({ light }) => light.id)));
  const mainOff = getPlanPowerPreview(power, new Set(), new Set([MAIN_SUPPLY_KEY]));
  expect(mainOff.switchedLights.size).toBe(9);
  expect([...mainOff.switches.values()].every(Boolean)).toBe(true);
});

test("switch, circuit, board and main preview states combine without overwriting each other", () => {
  const demo = createCircuitCourtyardHouse();
  const unassigned = { ...light, floorId: demo.activeFloorId };
  const power = getPowerTopology([...demo.objects, unassigned], demo.activeFloorId);
  const switchOff = new Set(["circuit-primary-switch"]);
  const circuitOff = circuitPowerKey("entry-db", "Hall lights");
  const branchOff = getPlanPowerPreview(power, switchOff, new Set([circuitOff]));
  expect([...branchOff.switchedLights].sort()).toEqual(["hall-light-east", "hall-light-west", "primary-ceiling-light"]);
  const boardOff = getPlanPowerPreview(power, switchOff, new Set([boardPowerKey("living-db")]));
  expect([...boardOff.switchedLights].sort()).toEqual([
    "dining-pendant", "kitchen-task-light", "living-pendant", "living-window-light", "primary-ceiling-light",
  ]);
  expect(getPlanPowerPreview(power, switchOff, new Set([MAIN_SUPPLY_KEY])).switchedLights.has(unassigned.id)).toBe(false);
  expect([...getPlanPowerPreview(power, switchOff, new Set()).switchedLights]).toEqual(["primary-ceiling-light"]);
});
