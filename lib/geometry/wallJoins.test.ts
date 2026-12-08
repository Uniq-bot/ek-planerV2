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
