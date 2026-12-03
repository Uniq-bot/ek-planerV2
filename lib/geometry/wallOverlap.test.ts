import { wallsOverlapAlongLane, wallOverlapError } from "./wallOverlap";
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
