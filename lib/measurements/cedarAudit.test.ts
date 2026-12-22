jest.mock("nanoid", () => ({ nanoid: () => crypto.randomUUID() }));

import { readFileSync } from "node:fs";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { resolveExistingStairPlacement } from "@/lib/floors/stairPlacement";
import { floorOpeningPolygon, isSimplePolygon, polygonsOverlap, roomFootprint } from "@/lib/geometry/floorOpening";
import { distanceBetween, polygonAreaMm2 } from "@/lib/geometry/math";
import { computeOpeningWorldPose, getWallEndpoints } from "@/lib/geometry/wall";
import { getWallArcLength, getWallArcPoseAtOffset, wallArcLengthFromOffset } from "@/lib/geometry/wallArc";
import { computeWallTopology } from "@/lib/geometry/wallJoins";
import { wallOverlapError } from "@/lib/geometry/wallOverlap";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useProjectStore } from "@/store/projectStore";
import { isFloorOpeningObject, isOpeningObject, isRoomObject, isWallObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";
import { getFloorAreaSchedule } from "./areaSchedule";
import { wallLengths } from "./liveDimensions";
import { mmToUnit, unitToMm } from "./units";

function load(suffix: string) {
  return ProjectDataSchema.parse(JSON.parse(readFileSync(`Cedar-House${suffix}.ekplan.json`, "utf8"))) as ProjectData;
}

const source = load("");
const checked = load("-Checked");
const curved = load("-Curve-Study");

test("Cedar House keeps the original objects and closes only the missing bedroom return", () => {
  const differences = checked.objects.filter((o, i) => JSON.stringify(o) !== JSON.stringify(source.objects[i]));
  expect(differences.map(o => o.id)).toEqual(["balcony-wall-119"]);
  expect(differences[0]).toMatchObject({ width: 3000, endPoint: { x: 2620, y: 900 } });
  expect(getFloorAreaSchedule(source, source.floors[1]).enclosed).toHaveLength(3);
  const bath = getFloorAreaSchedule(checked, checked.floors[1]).enclosed.find(o => o.name === "Bath");
  // 125 mm partition continues into a 210 mm facade. The face steps by 42.5 mm.
  expect(bath?.areaMm2).toBeCloseTo(2512.5 * 2437.5 + 2470 * 305);
});

describe.each([checked, curved])("$name", project => {
  const study = project.id === curved.id;
  const scene = deriveSceneModel({ ...project, visibleFloorIds: project.floors.map(f => f.id) });

  test("the editor preserves all objects, valid dimensions and floors on reload", () => {
    useProjectStore.getState().setProject(project, false);
    const saved = JSON.parse(JSON.stringify(useProjectStore.getState().project));
    expect(saved).toEqual(JSON.parse(JSON.stringify(project)));
    expect(new Set(project.objects.map(obj => obj.id)).size).toEqual(284);
    expect(project.objects).toHaveLength(284);
    expect(project.floors.map(f => f.elevationMm)).toEqual([450, 3850, 7250]);
    for (const obj of project.objects) {
      expect(project.floors.some(f => f.id === obj.floorId)).toBe(true);
      expect(obj.width > 0 && obj.depth > 0 && obj.height >= 0).toBe(true);
      for (const value of [obj.width, obj.depth, obj.height, obj.elevationMm]) {
        for (const unit of ["ft", "m", "in", "cm", "mm"] as const) {
          if (Math.abs(unitToMm(mmToUnit(value, unit), unit) - value) > 1e-6) throw Error(obj.id);
        }
      }
    }
  });

  test("all 3D wall segments, wall endpoints and 30 hosted openings match the plan", () => {
    expect(scene.diagnostics).toEqual([]);
    expect(scene.walls).toHaveLength(32);
    expect(scene.walls.flatMap(w => w.openings)).toHaveLength(30);
    const openings = project.objects.filter(isOpeningObject);
    expect(openings).toHaveLength(30);
    for (const wall of project.objects.filter(isWallObject)) {
      const mesh = scene.walls.find(w => w.id === wall.id)!;
      expect(mesh).toMatchObject({ widthMm: wall.width, depthMm: wall.depth, heightMm: wall.height, floorId: wall.floorId });
      expect(mesh.renderSegments.length).toBeGreaterThan(0);
      for (const segment of mesh.renderSegments) {
        expect(segment.points.every(pt => Number.isFinite(pt.x) && Number.isFinite(pt.y))).toBe(true);
        expect(polygonAreaMm2(segment.points)).toBeGreaterThan(0);
      }
      const { start, end } = getWallEndpoints(wall);
      expect(distanceBetween(start, wall.startPoint!)).toBeLessThan(0.001);
      expect(distanceBetween(end, wall.endPoint!)).toBeLessThan(0.001);
      expect(distanceBetween(start, end)).toBeCloseTo(wall.width, 3);
      const hosted = openings.filter(o => o.hostWallId === wall.id).sort((a,b) => a.offsetFromWallCenter - b.offsetFromWallCenter);
      let edge = -getWallArcLength(wall) / 2;
      for (const o of hosted) {
        const center = wallArcLengthFromOffset(wall, o.offsetFromWallCenter);
        expect(center - o.width / 2).toBeGreaterThanOrEqual(edge - 0.001);
        edge = center + o.width / 2;
        expect(edge).toBeLessThanOrEqual(getWallArcLength(wall) / 2 + 0.001);
        expect(o.sillHeight + o.height).toBeLessThanOrEqual(wall.height);
        const pose = computeOpeningWorldPose(wall, o.offsetFromWallCenter, o.width);
        expect(distanceBetween(o, pose)).toBeLessThan(0.001);
        expect(o.rotation).toBeCloseTo(pose.rotation, 4);
        expect(o.depth).toBe(wall.depth);
        expect(o.floorId).toBe(wall.floorId);
        expect(mesh.openings.find(x => x.id === o.id)).toMatchObject({ widthMm: o.width, heightMm: o.height });
      }
    }
  });

  test("the three levels have nine enclosures, twelve room zones and consistent totals", () => {
    expect(scene.rooms).toHaveLength(12);
    const floorLengths = [48750, 58770, study ? 48222.2825 : 47750];
    for (const [index, floor] of project.floors.entries()) {
      const objects = project.objects.filter(obj => obj.floorId === floor.id);
      const schedule = getFloorAreaSchedule(project, floor);
      const walls = objects.filter(isWallObject);
      const loops = computeWallTopology(walls).loops;
      expect(wallOverlapError(objects, new Set(walls.map(w => w.id)), floor.id)).toBeNull();
      expect(loops).toHaveLength([2, 4, 3][index]);
      expect(loops.every(l => isSimplePolygon(l.innerPolygon))).toBe(true);
      expect(schedule.enclosed).toHaveLength(loops.length);
      expect(schedule.netMm2).toBeCloseTo([69112600, 77751637.5, study ? 63442511.148 : 61132537.5][index], 2);
      expect(schedule.clearMm2).toBeCloseTo(schedule.netMm2 - [873750, 7681475, 7681475][index]);
      const lengths = wallLengths(project.objects, floor.id, new Set());
      expect(lengths.floor).toBeCloseTo(floorLengths[index], 3);
      expect(lengths.project).toBeCloseTo(floorLengths.reduce((a, b) => a + b), 3);
      const rooms = objects.filter(isRoomObject);
      for (const [i, room] of rooms.entries()) {
        const poly = roomFootprint(room);
        expect(isSimplePolygon(poly)).toBe(true);
        expect(rooms.slice(i + 1).some(other => polygonsOverlap(poly, roomFootprint(other)))).toBe(false);
        expect(schedule.enclosed.some(row => row.name.includes(room.name))).toBe(true);
      }
    }
  });

  test("both 3.4 m stair rises meet a matching slab cut without collision warnings", () => {
    const stairs = project.objects.filter(o => o.type === "stairs");
    const cuts = project.objects.filter(isFloorOpeningObject);
    expect(stairs).toHaveLength(2);
    expect(cuts).toHaveLength(2);
    expect(scene.floorOpenings).toHaveLength(2);
    for (const s of stairs) {
      if (s.type !== "stairs") throw Error(s.id);
      const from = project.floors.find(f => f.id === s.fromFloorId)!;
      const to = project.floors.find(f => f.id === s.toFloorId)!;
      expect(to.elevationMm - from.elevationMm).toBe(s.height);
      const cut = cuts.find(o => o.linkedStaircaseId === s.id)!;
      expect(cut).toMatchObject({ floorId: to.id, x: s.x, y: s.y, rotation: s.rotation, elevationMm: to.elevationMm });
      expect(polygonAreaMm2(floorOpeningPolygon(cut))).toBeCloseTo(3440 * 2200 - 2310 * 140);
      const result = resolveExistingStairPlacement(s, project.objects, project.floors, from.id, project.layers);
      expect(result).toMatchObject({ valid: true, openingWithinSlab: true, warnings: [] });
    }
  });
});

test("the curve study retains the partition and two windows on a 420 mm bow", () => {
  const wall = curved.objects.filter(isWallObject).find(w => w.id === "suite-wall-197")!;
  const radius = (4225 ** 2 + 420 ** 2) / (2 * 420);
  expect(getWallArcLength(wall)).toBeCloseTo(2 * radius * Math.asin(4225 / radius), 4);
  const partition = curved.objects.filter(isWallObject).find(w => w.id === "suite-wall-205")!;
  expect(distanceBetween(getWallEndpoints(partition).start, getWallArcPoseAtOffset(wall, 375))).toBeLessThan(0.001);
  const scene = deriveSceneModel(curved);
  const mesh = scene.walls.find(w => w.id === wall.id)!;
  expect(mesh.curved).toBe(true);
  expect(mesh.openings.filter(o => o.arc)).toHaveLength(2);
});

test("an offset upper stair still warns about clearance at the landing", () => {
  const lower = checked.objects.find(o => o.id === "garden-stairs-25");
  if (lower?.type !== "stairs") throw Error("Missing ground staircase");
  const objects = checked.objects.map(o => o.id === "balcony-stairs-128" ? { ...o, x: o.x + 200 } : o);
  const placement = resolveExistingStairPlacement(lower, objects, checked.floors, "garden", checked.layers);
  expect(placement.warnings.join(" ")).toContain("Opening clearance overlaps");
});
