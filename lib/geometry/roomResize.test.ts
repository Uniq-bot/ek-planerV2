jest.mock("nanoid", () => {
  let id = 0;
  return { nanoid: () => `resize-${++id}` };
});

import { resizeRoom } from "@/lib/commands/roomResizeCommand";
import { getFloorAreaSchedule } from "@/lib/measurements/areaSchedule";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { createNavyBalconyApartment } from "@/lib/storage/navyBalconyApartment";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { isWallObject, type OpeningObject, type PlanObject } from "@/types/objects";
import { createRoomWithWalls, createWallFromEndpoints } from "./objectFactory";
import { roomResizeContext, planRoomResize } from "./roomResize";
import { getWallEndpoints } from "./wall";

const project = () => useProjectStore.getState().project;
const schedule = () => getFloorAreaSchedule(project(), project().floors[0]);
const settings = { ...createBlankProject().settings, defaultWallThicknessMm: 150 };
const rectangle = (x = 0) => createRoomWithWalls({ x, y: 0 }, { x: x + 4000, y: 3000 }, settings);
const load = (objects: PlanObject[]) => {
  useProjectStore.setState({ project: { ...createBlankProject(), objects, settings } });
  useHistoryStore.getState().clearHistory();
  return { roomId: objects[0].id };
};

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test("uses clear dimensions, updates hosted openings and undoes the whole edit", () => {
  const objects = rectangle();
  const door: OpeningObject = {
    ...objects[2], type: "door", id: "door", name: "Door", width: 900, height: 2100,
    hostWallId: objects[2].id, offsetFromWallCenter: 0, doorSwing: "left-in", sillHeight: 0,
  };
  const target = load([...objects, door]);
  expect(roomResizeContext(project(), target)?.frame).toMatchObject({ width: 3850, depth: 2850 });
  expect(resizeRoom(target, { width: 5000, depth: 3200 })).toBeNull();
  expect(schedule().netMm2).toBeCloseTo(16e6);
  expect(project().objects[0]).toMatchObject({ width: 5150, depth: 3350 });
  expect(project().objects[5]).toMatchObject({ x: 5150, y: 1675 });
  expect(project().objects[2]).toMatchObject({ startPoint: { x: 5150, y: 0 }, endPoint: { x: 5150, y: 3350 } });
  expect(useHistoryStore.getState().past).toHaveLength(1);
  useHistoryStore.getState().undo();
  expect(project().objects[0]).toMatchObject(objects[0]);
  expect(project().objects[5]).toMatchObject(door);
  expect(schedule().netMm2).toBeCloseTo(3850 * 2850);
  useHistoryStore.getState().redo();
  expect(schedule().netMm2).toBeCloseTo(16e6);
});

test.each(["width", "depth", "both"] as const)("adjusts %s to reach the requested area from the opposite corner", adjust => {
  const target = load(rectangle());
  expect(resizeRoom(target, { areaMm2: 15e6, adjust, fromTop: true, fromLeft: true })).toBeNull();
  const { frame } = roomResizeContext(project(), target)!;
  expect(schedule().netMm2 / 1e6).toBeCloseTo(15, 3);
  expect(frame.left + frame.width).toBeCloseTo(3925);
  expect(frame.top + frame.depth).toBeCloseTo(2925);
  if (adjust === "width") expect(frame.depth).toBe(2850);
  if (adjust === "depth") expect(frame.width).toBe(3850);
  if (adjust === "both") expect(frame.width / frame.depth).toBeCloseTo(3850 / 2850);
});

test("a shared wall moves both room outlines without splitting or losing joins", () => {
  const objects = [...rectangle(), ...rectangle(4000).slice(0, -1)];
  const target = load(objects);
  expect(resizeRoom(target, { width: 4500 })).toBeNull();
  expect(project().objects.filter(isWallObject)).toHaveLength(7);
  expect(project().objects[5]).toMatchObject({ width: 3350, depth: 3000, x: 6325 });
  expect(schedule().enclosed.map(row => row.areaMm2)).toEqual([4500 * 2850, 3200 * 2850]);
  expect(resizeRoom(target, { width: 8200 })).toMatch(/join/);
  expect(useHistoryStore.getState().past).toHaveLength(1);
});

test("moves a divider in a continuous perimeter without cutting the through walls", () => {
  const objects = rectangle().slice(1);
  const divider = createWallFromEndpoints({ x: 2000, y: 0 }, { x: 2000, y: 3000 }, settings);
  load([...objects, divider]);
  const target = { loopId: schedule().enclosed[0].id };
  expect(resizeRoom(target, { width: 2300 })).toBeNull();
  expect(project().objects).toHaveLength(5);
  expect(project().objects[0].width).toBe(4000);
  expect(project().objects[4].x).toBe(2450);
  expect(schedule().enclosed).toHaveLength(2);
  expect(schedule().enclosed[0].areaMm2).toBeCloseTo(2300 * 2850);
});

test("an L-shaped enclosure can be resized without a room label", () => {
  const points = [[0, 0], [4000, 0], [4000, 1500], [2000, 1500], [2000, 3000], [0, 3000]]
    .map(([x, y]) => ({ x, y }));
  load(points.map((point, i) => createWallFromEndpoints(point, points[(i + 1) % points.length], settings)));
  const target = { loopId: schedule().enclosed[0].id };
  expect(resizeRoom(target, { areaMm2: 12e6 })).toBeNull();
  expect(schedule().netMm2 / 1e6).toBeCloseTo(12, 3);
  const walls = project().objects.filter(isWallObject);
  expect(walls).toHaveLength(6);
  walls.forEach((wall, i) => expect(getWallEndpoints(wall).end).toEqual(getWallEndpoints(walls[(i + 1) % walls.length]).start));
});

test("invalid sizes, locked geometry and doors that would no longer fit leave the plan unchanged", () => {
  const objects = rectangle();
  const target = load(objects);
  const original = project();
  expect(resizeRoom(target, { areaMm2: -1 })).toMatch(/valid/);
  expect(resizeRoom(target, { depth: NaN })).toMatch(/valid/);
  expect(planRoomResize({ ...original, layers: original.layers.map(l => ({ ...l, locked: true })) }, target, { width: 5000 })).toMatchObject({ error: expect.stringMatching(/Unlock/) });
  expect(project()).toBe(original);
  const door: OpeningObject = {
    ...objects[1], type: "door", id: "door", name: "Door", width: 900, height: 2100,
    hostWallId: objects[1].id, offsetFromWallCenter: 0, doorSwing: "left-in", sillHeight: 0,
  };
  load([...objects, door]);
  expect(resizeRoom(target, { width: 400 })).toMatch(/fit/);
  expect(useHistoryStore.getState().past).toHaveLength(0);
});

test("straight runs stay aligned across the furnished apartment's bedrooms and bathroom", () => {
  const original = createNavyBalconyApartment();
  useProjectStore.setState({ project: original });
  useHistoryStore.getState().clearHistory();
  const before = schedule().enclosed;
  const bath = before.find(row => row.name === "North bathroom")!;
  const areaMm2 = bath.areaMm2 * 1.05;
  expect(resizeRoom({ loopId: bath.id }, { areaMm2 })).toBeNull();
  expect(schedule().enclosed).toHaveLength(before.length);
  expect(schedule().enclosed.find(row => row.id === bath.id)!.areaMm2 / 1e6).toBeCloseTo(areaMm2 / 1e6, 4);
  for (const id of ["north-bath-south", "north-west-bedroom-south", "north-middle-bedroom-south"]) {
    expect(project().objects.find(o => o.id === id)?.rotation).toBe(0);
  }
  expect(project().objects.find(o => o.id === "bed-1")).toEqual(original.objects.find(o => o.id === "bed-1"));
  useHistoryStore.getState().undo();
  expect(schedule().enclosed).toEqual(before);
});

test("a curved side keeps its curvature through resizing and another area edit", () => {
  const objects = rectangle();
  const east = objects[2];
  if (!isWallObject(east)) throw new Error("Expected a wall");
  east.arcSagittaMm = -350;
  const target = load(objects);
  expect(resizeRoom(target, { areaMm2: 14e6 })).toBeNull();
  expect(schedule().netMm2 / 1e6).toBeCloseTo(14, 3);
  expect(resizeRoom(target, { areaMm2: 12e6 })).toBeNull();
  expect(schedule().netMm2 / 1e6).toBeCloseTo(12, 3);
  expect(project().objects[2]).toMatchObject({ arcSagittaMm: expect.any(Number) });
});

test("standalone rotated outlines keep their shape when changing area", () => {
  const room = { ...rectangle()[0], rotation: 30 };
  const target = load([room]);
  expect(resizeRoom(target, { areaMm2: 18e6 })).toBeNull();
  expect(schedule().outlines[0].areaMm2 / 1e6).toBeCloseTo(18, 3);
  expect(project().objects[0]).toMatchObject({ rotation: 30 });
  expect(project().objects[0].width / project().objects[0].depth).toBeCloseTo(4 / 3);
});

test("a different fixed corner can grow a room without consuming its neighbor", () => {
  const target = load([...rectangle(), ...rectangle(4000).slice(0, -1)]);
  const before = project();
  expect(resizeRoom(target, { width: 8500 })).toMatch(/join/);
  expect(project()).toBe(before);
  expect(resizeRoom(target, { width: 8500, fromLeft: true })).toBeNull();
  expect(project().objects[5]).toMatchObject({ width: 4000, depth: 3000, x: 6000 });
  expect(schedule().enclosed).toHaveLength(2);
  expect(schedule().enclosed[0].areaMm2).toBeCloseTo(8500 * 2850);
});

test("shrinking a room cannot force separate windows on the same wall to overlap", () => {
  const objects = rectangle();
  const windows: OpeningObject[] = [-1100, 1100].map(offset => ({
    ...objects[1], type: "window", id: `window-${offset}`, name: "Window", width: 900, height: 1200,
    x: objects[1].x + offset, hostWallId: objects[1].id, offsetFromWallCenter: offset, doorSwing: "left-in", sillHeight: 800,
  }));
  const target = load([...objects, ...windows]);
  const before = project();
  expect(resizeRoom(target, { width: 1300 })).toMatch(/farther apart/);
  expect(project()).toBe(before);
  expect(useHistoryStore.getState().past).toHaveLength(0);
});
