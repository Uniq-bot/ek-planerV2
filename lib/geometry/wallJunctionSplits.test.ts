import { isWallObject, type OpeningObject, type WallObject } from "@/types/objects";
import { getWallEndpoints, wallGeometryFromEndpoints } from "./wall";
import { getWallArcMidpoint, getWallArcLength, getWallArcPoseAtOffset } from "./wallArc";
import { splitWallJunctions } from "./wallJunctionSplits";

const make = (id: string, x1: number, y1: number, x2: number, y2: number, extras?: Partial<WallObject>): WallObject => ({
  ...wallGeometryFromEndpoints({ x: x1, y: y1 }, { x: x2, y: y2 }),
  id, name: id, type: "wall", layerId: "walls", height: 2700, depth: 150, elevationMm: 0,
  material: "concrete", locked: false, visible: true, floorId: "ground", ...extras,
});
const main = make("main", -2000, 0, 2000, 0);
const cross = make("cross", 0, -1000, 0, 1000);

test("an X creates four actual wall objects, sharing exactly one endpoint", () => {
  const split = splitWallJunctions([main, cross], new Set([cross.id]), "ground", []);
  const walls = split.objects.filter(isWallObject);
  expect(split).toMatchObject({ wallsSplit: 2, piecesAdded: 2 });
  expect(walls).toHaveLength(4);
  expect(new Set(walls.map(({ id }) => id)).size).toBe(4);
  expect(walls.every((wall) => Object.values(getWallEndpoints(wall)).some((p) => p.x === 0 && p.y === 0))).toBe(true);
  expect(splitWallJunctions(walls, new Set([main.id]), "ground", []).piecesAdded).toBe(0);
});

test("a T splits only the through wall and ignores other storeys and exact gaps", () => {
  const cross = make("stem", 0, -1000, 0, 0);
  const nearby = make("gap", 1000, -1000, 1000, -50, { preciseWallEnds: true });
  const upstairs = make("upper", -1000, -1000, -1000, 1000, { floorId: "up" });
  const result = splitWallJunctions([main, nearby, upstairs, cross], new Set([main.id]), "ground", []);
  expect(result).toMatchObject({ wallsSplit: 1, piecesAdded: 1 });
  expect(result.objects).toEqual(expect.arrayContaining([nearby, upstairs, cross]));
});

test("an opening retains its pose and is rehosted on the right piece, and cuts through the opening are skipped", () => {
  const window = {
    id: "window", type: "window", hostWallId: main.id, offsetFromWallCenter: 1000,
    x: 1000, y: 0, width: 700, depth: 150, height: 1000, elevationMm: 900,
    rotation: 0, sillHeight: 900, layerId: "openings", visible: true, locked: false, name: "Window",
  } as OpeningObject;
  const first = splitWallJunctions([main, window, cross], new Set([cross.id]), "ground", []);
  expect(first.objects.find(({ id }) => id === window.id)).toMatchObject({ hostWallId: "main-split-2", x: 1000, y: 0, offsetFromWallCenter: 0 });
  const throughOpening = make("bad", 1000, -1000, 1000, 1000);
  expect(splitWallJunctions([main, window, throughOpening], new Set([throughOpening.id]), "ground", []).piecesAdded).toBe(0);
});

test("sub-arcs stay curved and meet exactly at the split point", () => {
  const arc = { ...main, arcSagittaMm: 700 };
  const cut = make("cut", 0, -1500, 0, 1900);
  const result = splitWallJunctions([arc, cut], new Set([arc.id]), "ground", []);
  const walls = result.objects.filter(isWallObject);
  expect(walls).toHaveLength(4);
  const [first, second] = walls;
  const join = getWallEndpoints(first).end;
  expect(join).toEqual({ x: 0, y: 700 });
  expect(getWallEndpoints(second).start).toEqual(join);
  expect(getWallArcMidpoint(first).y).toBeGreaterThan(350);
  expect(getWallArcMidpoint(second).y).toBeGreaterThan(350);
});

test("a locked wall is not subdivided", () => {
  const locked = { ...main, locked: true };
  const result = splitWallJunctions([locked, cross], new Set([cross.id]), "ground", []);
  expect(result.wallsSplit).toBe(1);
  expect(result.objects[0]).toBe(locked);
});

test("cuts outside an arc opening rehost it; a cut inside its arc width is skipped", () => {
  const arc = { ...main, arcSagittaMm: 1600 };
  const opening = {
    id: "curve-window", name: "Curve Window", type: "window", width: 600, height: 900,
    hostWallId: arc.id, offsetFromWallCenter: 1200, depth: 150, sillHeight: 950,
    layerId: "openings", elevationMm: 950, visible: true, locked: false, x: 1200, y: 1000, rotation: 0,
  } as OpeningObject;
  const away = make("away", 0, -1000, 0, 2400);
  const crossing = make("through", 1200, -1000, 1200, 2500);
  const split = splitWallJunctions([arc, opening, away], new Set([away.id]), "ground", []);
  const saved = split.objects.find(({ id }) => id === opening.id);
  expect(saved).toMatchObject({ hostWallId: "main-split-2", width: 600 });
  if (saved?.type !== "window") throw new Error("expected a window");
  expect(saved.x).toBeCloseTo(1200, -1);
  expect(splitWallJunctions([arc, opening, crossing], new Set([crossing.id]), "ground", []).piecesAdded).toBe(0);
});

test.each([-1300, 1300])("an off-center crossing preserves the true arc length for sagitta %i", arcSagittaMm => {
  const arc = { ...main, arcSagittaMm };
  const line = make("off-center", 823, -2500, 823, 2500);
  const split = splitWallJunctions([arc, line], new Set([line.id]), "ground", []);
  const [left, right, lower, upper] = split.objects.filter(isWallObject);
  const join = getWallEndpoints(left).end;
  expect(join.y).toBeCloseTo(getWallArcPoseAtOffset(arc, 823).y, 3);
  expect(getWallEndpoints(right).start).toEqual(join);
  expect(getWallEndpoints(lower).end).toEqual(join);
  expect(getWallEndpoints(upper).start).toEqual(join);
  expect(getWallArcLength(left) + getWallArcLength(right)).toBeCloseTo(getWallArcLength(arc), 3);
});
