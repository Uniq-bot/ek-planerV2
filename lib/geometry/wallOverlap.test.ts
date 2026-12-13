import { trimDrawnWallOverlaps, wallsOverlapAlongLane, wallOverlapError } from "./wallOverlap";
import type { WallObject } from "@/types/objects";

const wall = (id: string, patch: Partial<WallObject> = {}): WallObject => ({
  id, type: "wall", name: id, x: 0, y: 0, width: 3000, depth: 150,
  height: 2700, elevationMm: 0, rotation: 0, layerId: "walls",
  visible: true, locked: false, material: "brick", ...patch,
});

describe("same-lane wall restriction", () => {
  it.each([0, 180, 360])("rejects duplicate walls facing %s degrees", (rotation) => {
    expect(wallsOverlapAlongLane(wall("a"), wall("b", { rotation }), "ground")).toBe(true);
  });
  it("rejects partial overlaps and parallel walls occupying the same thickness", () => {
    expect(wallsOverlapAlongLane(wall("a"), wall("b", { x: 2000 }), "ground")).toBe(true);
    expect(wallsOverlapAlongLane(wall("a"), wall("b", { y: 100 }), "ground")).toBe(true);
  });
  it("allows end joins, adjacent walls, crossings, corners and separate floors", () => {
    for (const patch of [
      { x: 3000 }, { y: 150 }, { rotation: 90 }, { x: 1500, y: 1500, rotation: 90 },
      { rotation: 45 }, { floorId: "upstairs" }, { elevationMm: 2700 },
    ]) expect(wallsOverlapAlongLane(wall("a"), wall("b", patch), "ground")).toBe(false);
  });
  it("handles rotated and reversed walls", () => {
    expect(wallsOverlapAlongLane(wall("a", { rotation: 45 }), wall("b", { x: 1000, y: 1000, rotation: 225 }), "ground")).toBe(true);
  });
  it("checks batch additions without blocking unrelated edits to old overlaps", () => {
    const objects = [wall("a"), wall("b")];
    expect(wallOverlapError(objects, new Set(["b"]), "ground")).toMatch(/cannot overlap/);
    expect(wallOverlapError(objects, new Set(["other"]), "ground")).toBeNull();
  });
});

describe("trim compatible overlaps while drawing straight walls", () => {
  const existing = wall("first", { x: 2525, width: 5050 });
  const proposed = wall("second", { x: 5240, width: 6480 });

  it("retains the 5.05 m host wall and creates only the uncovered 3.43 m wall", () => {
    const fragments = trimDrawnWallOverlaps(proposed, [existing], "ground");
    expect(fragments).toHaveLength(1);
    expect(fragments[0]).toMatchObject({
      id: "second", width: 3430,
      startPoint: { x: 5050, y: 0 }, endPoint: { x: 8480, y: 0 },
    });
    expect(existing).toMatchObject({ id: "first", width: 5050, x: 2525 });
    expect(wallOverlapError([existing, ...fragments], new Set(["second"]), "ground")).toBeNull();
  });

  it("works in either direction and adds nothing if the requested run is fully covered", () => {
    const [reverse] = trimDrawnWallOverlaps({ ...proposed, rotation: 180 }, [existing], "ground");
    expect(reverse).toMatchObject({
      id: "second", width: 3430,
      startPoint: { x: 8480, y: 0 }, endPoint: { x: 5050, y: 0 },
    });
    expect(trimDrawnWallOverlaps({ ...proposed, x: 1000, width: 2000 }, [existing], "ground")).toEqual([]);
  });

  it("keeps every uncovered section with distinct IDs even if a suffix already exists", () => {
    const first = wall("first", { width: 2000 });
    const occupiedId = wall("second-2", { x: 2500, width: 1000 });
    const fragments = trimDrawnWallOverlaps({ ...proposed, x: 0, width: 9000 }, [occupiedId, first], "ground");
    expect(fragments.map(({ id, startPoint, endPoint }) => [id, startPoint?.x, endPoint?.x])).toEqual([
      ["second", -4500, -1000], ["second-3", 1000, 2000], ["second-4", 3000, 4500],
    ]);
    expect(wallOverlapError([first, occupiedId, ...fragments], new Set(fragments.map((item) => item.id)), "ground")).toBeNull();
  });

  it("leaves crossings, side-by-side overlaps and incompatible wall attributes to existing rules", () => {
    for (const patch of [
      { rotation: 90 }, { y: 65 }, { floorId: "upstairs" }, { depth: 200 },
      { height: 3000 }, { elevationMm: 50 }, { material: "concrete" as const }, { layerId: "different" },
      { arcSagittaMm: 900 },
    ]) {
      expect(trimDrawnWallOverlaps(proposed, [{ ...existing, ...patch }], "ground")).toEqual([proposed]);
    }
    expect(wallOverlapError([{ ...existing, depth: 200 }, proposed], new Set(["second"]), "ground")).toMatch(/cannot overlap/);
    expect(wallOverlapError([{ ...existing, rotation: 90 }, proposed], new Set(["second"]), "ground")).toBeNull();
  });

  it("can trim against the legacy concrete default without depending on material assignment IDs", () => {
    const legacy = { ...existing, material: "concrete" as const };
    const modern = { ...proposed, material: "concrete" as const,
      wallMaterial: { materialType: "concrete" as const, materialId: "new", textureAssetId: null,
        scaleX: 2, scaleY: 2, roughness: 0.9 },
    };
    expect(trimDrawnWallOverlaps(modern, [legacy], "ground")[0].width).toBe(3430);
  });
});

describe("same-lane checks use the curved wall geometry", () => {
  it("permits a wall in the arc's empty chord and rejects a duplicated or reversed arc", () => {
    const curved = wall("curved", { width: 6000, arcSagittaMm: 1600 });
    expect(wallsOverlapAlongLane(curved, wall("interior", { width: 1800 }), "ground")).toBe(false);
    expect(wallsOverlapAlongLane(curved, { ...curved, id: "duplicate" }, "ground")).toBe(true);
    expect(wallsOverlapAlongLane(curved, { ...curved, id: "reverse", rotation: 180, arcSagittaMm: -1600 }, "ground")).toBe(true);
  });
});

test("snaps a near-collinear run before trimming, unless exact ends were requested", () => {
  const existing = wall("existing");
  const moved = wall("moved", { x: 1800, y: 10, rotation: 0.2 });
  const [extension] = trimDrawnWallOverlaps(moved, [existing], "ground");
  expect(extension.startPoint).toEqual({ x: 1500, y: 0 });
  expect(extension.y).toEqual(0);
  const exact = { ...moved, preciseWallEnds: true };
  expect(trimDrawnWallOverlaps(exact, [existing], "ground")).toEqual([exact]);
});
