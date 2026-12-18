import type { MeasurementObject, OpeningObject, WallObject } from "@/types/objects";
import type { SnapResult } from "@/lib/snapping/snapEngine";
import { constrainDragPoint, constrainDragSnap, getDragAxis, planWallMerge, snapWallTranslation } from "./precisionDrag";
import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import { getWallEndpoints } from "./wall";

const floor = "ground";
const wall = (id: string, x: number, y: number, width: number, fields: Partial<WallObject> = {}): WallObject => ({
  id, x, y, width, type: "wall", floorId: floor, name: id,
  rotation: 0, height: 2700, depth: 200, elevationMm: 0, material: "concrete",
  visible: true, locked: false, layerId: "walls",
  ...fields,
});
const door = (hostWallId: string, x: number, y: number, offsetFromWallCenter: number, fields: Partial<OpeningObject> = {}): OpeningObject => ({
  id: `door-${hostWallId}`, type: "door", name: "door", floorId: floor, x, y,
  elevationMm: 0, rotation: 0, depth: 200, width: 500, height: 2100, layerId: "openings",
  visible: true, locked: false, hostWallId, offsetFromWallCenter, sillHeight: 0, doorSwing: "left-in",
  ...fields,
});

describe("Shift drag", () => {
  it("chooses the dominant direction and locks to either of the original coordinates", () => {
    const start = { x: 15.727275, y: 87.123456 };
    expect(getDragAxis(start, { x: 40, y: 90 })).toBe("x");
    expect(getDragAxis(start, { x: 12, y: -50 })).toBe("y");
    expect(constrainDragPoint(start, { x: 40, y: 10 }, "x")).toEqual({ x: 40, y: 87.123456 });
    expect(constrainDragPoint(start, { x: 40, y: 10 }, "y")).toEqual({ x: 15.727275, y: 10 });
  });

  it("does not allow endpoint magnets to pull the drag off-axis", () => {
    const start = { x: 1, y: 2 };
    const raw = { x: 300, y: 2 };
    const offAxis: SnapResult = {
      point: { x: 310, y: 3 }, kinds: ["endpoint"], endpointHighlight: { x: 310, y: 3 }, guides: [], snapped: true,
    };
    expect(constrainDragSnap(start, raw, offAxis, "x")).toEqual({ point: raw, kinds: [], guides: [], snapped: false });
    const onAxis = { ...offAxis, point: { x: 310, y: 2 } };
    expect(constrainDragSnap(start, raw, onAxis, "x").point).toEqual({ x: 310, y: 2 });
  });
});

describe("whole wall joins", () => {
  const host = wall("host", 0, 0, 4000);
  const moved = wall("moving", 3000, 500, 1000, { rotation: 90 });
  const options = {
    rawPoint: { x: 2110, y: 560 }, objects: [host, moved], effectiveScale: 0.1,
    settings: DEFAULT_PROJECT_SETTINGS, excludeIds: new Set([moved.id]),
  };

  it.each([90, -90])("translates from either end without resizing at %s degrees", (rotation) => {
    const wall = { ...moved, rotation };
    const snap = snapWallTranslation(wall, options, null)!;
    expect(snap).toMatchObject({ point: { x: 2000, y: 500 }, endpointHighlight: { x: 2000, y: 0 } });
    const ends = getWallEndpoints({ ...wall, ...snap.point });
    expect(ends[rotation === 90 ? "start" : "end"]).toEqual(snap.endpointHighlight);
  });

  it("respects the locked axis, selected walls and the snapping toggle", () => {
    expect(snapWallTranslation(moved, options, "x")).toBeNull();
    const join = snapWallTranslation(moved, { ...options, rawPoint: { x: 500, y: 650 } }, "y");
    expect(join).toMatchObject({ point: { x: 500, y: 500 }, endpointHighlight: { x: 500, y: 0 }, kinds: ["wall"] });
    expect(snapWallTranslation(moved, { ...options, excludeIds: new Set([moved.id, host.id]) }, null)).toBeNull();
    expect(snapWallTranslation(moved, { ...options, settings: { ...options.settings, snapEnabled: false } }, null)).toBeNull();
  });
});

describe("Alt wall merge", () => {
  const target = wall("fixed", 1000, 0, 2000);
  const source = wall("dragged", 2500, 500, 2000, { rotation: 180 });

  it("extends the target, rehosts both openings, and preserves a reverse wall's swing in world space", () => {
    const fixedDoor = door(target.id, 500, 0, -500);
    const draggedDoor = door(source.id, 2850, 500, -350, { rotation: 180 });
    const result = planWallMerge(source, { x: 2500, y: 50 }, [target, source, fixedDoor, draggedDoor], floor, []);
    expect(result.kind).toBe("merge");
    if (result.kind !== "merge") return;
    expect(result.wallId).toBe(target.id);
    expect(result.objects).toHaveLength(3);
    expect(result.objects[0]).toMatchObject({ id: target.id, startPoint: { x: 0, y: 0 }, endPoint: { x: 3500, y: 0 } });
    expect(result.objects[1]).toMatchObject({ hostWallId: target.id, x: 500, y: 0, offsetFromWallCenter: -1250 });
    expect(result.objects[2]).toMatchObject({ hostWallId: target.id, x: 2850, y: 0, offsetFromWallCenter: 1100, doorSwing: "right-out" });
    expect(draggedDoor.hostWallId).toBe(source.id);
  });

  it("does not flatten curved walls, perpendicular corners, other floors, or Shift-locked centerlines", () => {
    const position = { x: 2500, y: 50 };
    expect(planWallMerge(source, position, [source, { ...target, arcSagittaMm: 250 }], floor, []).kind).toBe("none");
    expect(planWallMerge(source, position, [source, { ...target, rotation: 90 }], floor, []).kind).toBe("none");
    expect(planWallMerge(source, position, [source, { ...target, floorId: "upper" }], floor, []).kind).toBe("none");
    expect(planWallMerge(source, position, [source, target], floor, [], "x").kind).toBe("none");
  });

  it("requires actual thickness and length overlap, not merely touching edges", () => {
    expect(planWallMerge(source, { x: 2500, y: 200 }, [source, target], floor, []).kind).toBe("none");
    expect(planWallMerge(source, { x: 3000, y: 0 }, [source, target], floor, []).kind).toBe("none");
    expect(planWallMerge(source, { x: 2500, y: 198 }, [source, target], floor, []).kind).toBe("merge");
  });

  it("refuses a destructive merge with a locked or visibly different wall or colliding openings", () => {
    const position = { x: 2500, y: 0 };
    expect(planWallMerge(source, position, [source, { ...target, locked: true }], floor, []).kind).toBe("blocked");
    expect(planWallMerge(source, position, [source, { ...target, material: "brick" }], floor, []).kind).toBe("blocked");
    expect(planWallMerge(source, position, [source, target, door(source.id, 1750, 500, 750), door(target.id, 1750, 0, 750)], floor, []).kind).toBe("blocked");
  });

  it("preserves a measurement and only detaches the endpoint erased by the merge", () => {
    const dimension: MeasurementObject = {
      ...target, id: "dim", name: "Test dimension", type: "linear-dimension", x: 1000, y: 0,
      points: [{ x: -1000, y: 0 }, { x: 1000, y: 0 }],
      attachedRefs: [
        { objectId: target.id, pointIndex: 0, anchor: "start" },
        { objectId: target.id, pointIndex: 1, anchor: "end" },
      ],
      offsetMm: 100, color: "#000000",
    };
    const result = planWallMerge(source, { x: 2500, y: 0 }, [target, source, dimension], floor, []);
    expect(result.kind).toBe("merge");
    if (result.kind !== "merge") return;
    expect(result.objects[1]).toMatchObject({ points: dimension.points, attachedRefs: [dimension.attachedRefs![0]] });
  });
});
