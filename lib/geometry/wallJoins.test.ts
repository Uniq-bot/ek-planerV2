import type { WallObject } from "@/types/objects";
import { computeWallTopology } from "./wallJoins";

function wall(
  id: string,
  x: number,
  y: number,
  width: number,
  rotation: number,
  depth = 150,
  height = 2700
): WallObject {
  return {
    id,
    type: "wall",
    name: id,
    x,
    y,
    width,
    depth,
    height,
    elevationMm: 0,
    rotation,
    layerId: "walls",
    visible: true,
    locked: false,
    material: "drywall",
  };
}

function segmentsByWall(walls: WallObject[]) {
  return computeWallTopology(walls).renderByWallId;
}

describe("wall topology used by the 3D wall generator", () => {
  test("keeps a straight unconnected wall as one unchanged centerline segment", () => {
    const source = wall("straight", 1000, 500, 2400, 0);
    const segment = segmentsByWall([source]).get(source.id)!.subSegments[0];

    expect(segment.start).toEqual({ x: -200, y: 500 });
    expect(segment.end).toEqual({ x: 2200, y: 500 });
    expect(segment.startConnected).toBe(false);
    expect(segment.endConnected).toBe(false);
    expect(segment.polyPoints).toHaveLength(4);
  });

  test("miter-joins a 90 degree corner without moving either centerline endpoint", () => {
    const horizontal = wall("horizontal", 0, 0, 1000, 0);
    const vertical = wall("vertical", 500, 500, 1000, 90);
    const topology = segmentsByWall([horizontal, vertical]);
    const horizontalJoin = topology.get(horizontal.id)!.subSegments[0];
    const verticalJoin = topology.get(vertical.id)!.subSegments[0];

    expect(horizontalJoin.end).toEqual({ x: 500, y: 0 });
    expect(horizontalJoin.endConnected).toBe(true);
    expect(verticalJoin.start).toEqual({ x: 500, y: 0 });
    expect(verticalJoin.startConnected).toBe(true);
    expect(horizontalJoin.polyPoints[1]).toEqual(verticalJoin.polyPoints[0]);
    expect(horizontalJoin.polyPoints[2]).toEqual(verticalJoin.polyPoints[3]);
  });

  test("handles a non-90 degree corner with finite bounded miter points", () => {
    const horizontal = wall("horizontal", 0, 0, 1000, 0);
    const diagonal = wall("diagonal", 500 + Math.SQRT1_2 * 500, Math.SQRT1_2 * 500, 1000, 45);
    const topology = segmentsByWall([horizontal, diagonal]);
    const joined = [
      ...topology.get(horizontal.id)!.subSegments,
      ...topology.get(diagonal.id)!.subSegments,
    ];

    expect(joined.some((segment) => segment.startConnected || segment.endConnected)).toBe(true);
    expect(joined.flatMap((segment) => segment.polyPoints).every((point) =>
      Number.isFinite(point.x) && Number.isFinite(point.y)
    )).toBe(true);
  });

  test("splits T-junctions and marks the connected branch as a junction", () => {
    const horizontal = wall("horizontal", 0, 0, 2000, 0);
    const branch = wall("branch", 0, 500, 1000, 90);
    const topology = segmentsByWall([horizontal, branch]);

    expect(topology.get(horizontal.id)!.subSegments).toHaveLength(2);
    expect(topology.get(horizontal.id)!.subSegments.some((segment) => segment.startJunction || segment.endJunction)).toBe(true);
    expect(topology.get(branch.id)!.subSegments[0].startJunction).toBe(true);
  });

  test("splits X-junctions into four connected arms", () => {
    const horizontal = wall("horizontal", 0, 0, 2000, 0);
    const vertical = wall("vertical", 0, 0, 2000, 90);
    const topology = segmentsByWall([horizontal, vertical]);
    const arms = [
      ...topology.get(horizontal.id)!.subSegments,
      ...topology.get(vertical.id)!.subSegments,
    ];

    expect(arms).toHaveLength(4);
    expect(arms.every((segment) => segment.startConnected || segment.endConnected)).toBe(true);
    expect(arms.every((segment) => segment.startJunction || segment.endJunction)).toBe(true);
  });

  test("uses each wall thickness at a mixed-thickness join", () => {
    const horizontal = wall("horizontal", 0, 0, 1000, 0, 100);
    const vertical = wall("vertical", 500, 500, 1000, 90, 240);
    const topology = segmentsByWall([horizontal, vertical]);
    const horizontalSegment = topology.get(horizontal.id)!.subSegments[0];
    const verticalSegment = topology.get(vertical.id)!.subSegments[0];

    expect(horizontalSegment.polyPoints[1]).toEqual(verticalSegment.polyPoints[0]);
    expect(horizontalSegment.polyPoints[2]).toEqual(verticalSegment.polyPoints[3]);
    expect(horizontalSegment.polyPoints.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
  });

  test("leaves separated endpoints unconnected", () => {
    const horizontal = wall("horizontal", 0, 0, 1000, 0);
    const nearby = wall("nearby", 650, 500, 1000, 90);
    const topology = segmentsByWall([horizontal, nearby]);

    expect(topology.get(horizontal.id)!.subSegments[0].endConnected).toBe(false);
    expect(topology.get(nearby.id)!.subSegments[0].startConnected).toBe(false);
  });
});

test("precise ends preserve a deliberate near miss but still join exact corners", () => {
  const horizontal = wall("horizontal", 0, 0, 1000, 0);
  const near = { ...wall("vertical", 500, 510, 1000, 90), preciseWallEnds: true };
  const free = segmentsByWall([horizontal, near]);
  expect(free.get("vertical")!.subSegments[0]).toMatchObject({
    start: { x: 500, y: 10 }, startConnected: false,
  });
  expect(free.get("horizontal")!.subSegments[0].endConnected).toBe(false);
  const joined = segmentsByWall([horizontal, { ...near, y: 500 }]);
  expect(joined.get("vertical")!.subSegments[0].startConnected).toBe(true);
});

test("joins a relaxed branch touching a wall face without moving the saved endpoint", () => {
  const host = wall("host", 0, 0, 2000, 0, 200);
  const branch = wall("branch", 0, 600, 1000, 90);
  const joined = segmentsByWall([host, branch]);
  expect(joined.get("host")!.subSegments).toHaveLength(2);
  expect(joined.get("branch")!.subSegments[0]).toMatchObject({
    start: { x: 0, y: 0 }, startConnected: true, startJunction: true,
  });
  expect(branch).toMatchObject({ y: 600, width: 1000 });
  for (const precise of [[{ ...host, preciseWallEnds: true }, branch],
    [host, { ...branch, preciseWallEnds: true }]]) {
    const unjoined = segmentsByWall(precise);
    expect(unjoined.get("host")!.subSegments).toHaveLength(1);
    expect(unjoined.get("branch")!.subSegments[0].start).toEqual({ x: 0, y: 100 });
  }
});

test("bevels an acute wedge without pulling its corners past a tiny intersection arm", () => {
  const host = wall("host", 0, 0, 5000, 0, 250);
  const branch = wall("branch", 1500, 67, 3000, 2.56, 120);
  const nearby = wall("nearby", 24, 0, 1400, 90, 210);
  const geometries = segmentsByWall([host, branch, nearby]);
  const segments = [...geometries.values()].flatMap((geometry) => geometry.subSegments);
  expect(segments.some((segment) => segment.startJunction || segment.endJunction)).toBe(true);

  for (const { start, end, polyPoints } of segments) {
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const along = ({ x, y }: { x: number; y: number }) =>
      ((x - start.x) * (end.x - start.x) + (y - start.y) * (end.y - start.y)) / length;
    expect(polyPoints.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
    expect(Math.max(along(polyPoints[0]), along(polyPoints[3]))).toBeLessThanOrEqual(length * 0.45 + 1e-7);
    expect(Math.min(along(polyPoints[1]), along(polyPoints[2]))).toBeGreaterThanOrEqual(length * 0.55 - 1e-7);
  }
});

test("a horizontal wall crossing near an arc's sample vertex produces two clean intersections", () => {
  const curved = { ...wall("curved", 0, 0, 4000, 0, 200), arcSagittaMm: 1000 };
  const horizontal = wall("horizontal", 0, 996, 3000, 0, 150);
  const geometries = segmentsByWall([curved, horizontal]);
  const crossing = geometries.get("horizontal")!.subSegments;

  expect(crossing).toHaveLength(3);
  expect(crossing[0].endJunction).toBe(true);
  expect(crossing[1]).toMatchObject({ startJunction: true, endJunction: true });
  expect(crossing[2].startJunction).toBe(true);
  for (const segment of geometries.get("curved")!.subSegments) {
    expect(Math.hypot(segment.end.x - segment.start.x, segment.end.y - segment.start.y)).toBeGreaterThan(0);
    expect(segment.polyPoints.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true);
  }
});

test("a long 35-degree V uses a proper miter without tapering either wall", () => {
  const first = wall("v-a", 2000, 0, 4000, 0, 150);
  const angle = 35 * Math.PI / 180;
  const second = wall("v-b", Math.cos(angle) * 2000, Math.sin(angle) * 2000, 4000, 35, 150);
  const topology = segmentsByWall([first, second]);
  const a = topology.get(first.id)!.subSegments[0];
  expect(a.outlineEdges).toBeUndefined();
  expect(a.startConnected).toBe(true);
  expect(a.polyPoints[0].y).toBeCloseTo(-75);
  expect(a.polyPoints[3].y).toBeCloseTo(75);
  expect(a.polyPoints[1].y).toBeCloseTo(-75);
  expect(a.polyPoints[2].y).toBeCloseTo(75);
});

test("a nearly overlapping V keeps full-width wall strips and clips their interior outlines", () => {
  const first = wall("hairpin-a", 2000, 0, 4000, 0, 150);
  const angle = 3 * Math.PI / 180;
  const second = wall("hairpin-b", Math.cos(angle) * 1800, Math.sin(angle) * 1800, 3600, 3, 150);
  const topology = segmentsByWall([first, second]);
  const a = topology.get(first.id)!.subSegments[0];
  const b = topology.get(second.id)!.subSegments[0];
  const width = (segment: typeof a) => Math.hypot(
    segment.polyPoints[0].x - segment.polyPoints[3].x,
    segment.polyPoints[0].y - segment.polyPoints[3].y,
  );
  expect(width(a)).toBeCloseTo(150);
  expect(width(b)).toBeCloseTo(150);
  expect(a.outlineEdges).toBeDefined();
  expect(b.outlineEdges).toBeDefined();
  expect(a.outlineEdges!.some(([p1, p2]) =>
    p1.y === 75 && p2.y === 75 && Math.min(p1.x, p2.x) > 75)).toBe(true);
});

test("a wall ending on the face at a corner closes the room in either draw order", () => {
  const walls = [
    wall("north", 1500, 0, 3000, 0),
    wall("east", 3000, 1037.5, 1925, 90),
    wall("south", 1500, 2000, 3000, 0),
    wall("west", 0, 1000, 2000, 90),
  ];
  for (const order of [walls, [...walls].reverse()]) {
    expect(computeWallTopology(order).loops).toHaveLength(1);
  }
});
