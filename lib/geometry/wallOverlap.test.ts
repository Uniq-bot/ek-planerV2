import { sameWallFinish, wallsOverlapAlongLane, wallOverlapError } from "./wallOverlap";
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

test("legacy and current default concrete finishes can share a wall", () => {
  const legacy = wall("legacy", { material: "concrete" });
  const modern = wall("modern", { material: "concrete",
    wallMaterial: { materialType: "concrete", materialId: "new", textureAssetId: null,
      scaleX: 2, scaleY: 2, roughness: 0.9 },
  });
  expect(sameWallFinish(legacy, modern)).toBe(true);
  expect(sameWallFinish(legacy, wall("brick"))).toBe(false);
});

describe("same-lane checks use the curved wall geometry", () => {
  it("permits a wall in the arc's empty chord and rejects a duplicated or reversed arc", () => {
    const curved = wall("curved", { width: 6000, arcSagittaMm: 1600 });
    expect(wallsOverlapAlongLane(curved, wall("interior", { width: 1800 }), "ground")).toBe(false);
    expect(wallsOverlapAlongLane(curved, { ...curved, id: "duplicate" }, "ground")).toBe(true);
    expect(wallsOverlapAlongLane(curved, { ...curved, id: "reverse", rotation: 180, arcSagittaMm: -1600 }, "ground")).toBe(true);
  });
});
