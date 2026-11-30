import type { FurnitureObject, OpeningObject, WallObject } from "@/types/objects";
import type { Layer, ProjectFloor } from "@/types/project";
import { deriveSceneModel } from "./sceneModel";

jest.mock("three", () => {
  class MockBufferGeometry {
    attributes: Record<string, { array: number[] }> = {};
    setAttribute(name: string, attribute: { array: number[] }) {
      this.attributes[name] = attribute;
    }
    computeVertexNormals() {}
    computeBoundingBox() {}
    computeBoundingSphere() {}
    dispose() {}
  }
  class MockFloat32BufferAttribute {
    constructor(public array: number[]) {}
  }
  return {
    BufferGeometry: MockBufferGeometry,
    Float32BufferAttribute: MockFloat32BufferAttribute,
  };
});

import { createWallGeometry } from "./wallMesh";

const floors: ProjectFloor[] = [
  { id: "ground", name: "Ground Floor", elevationMm: 0, defaultCeilingHeightMm: 2700 },
];

const layers: Layer[] = [
  { id: "walls", name: "Walls", visible: true, locked: false, order: 0 },
  { id: "openings", name: "Openings", visible: true, locked: false, order: 1 },
  { id: "furniture", name: "Furniture", visible: true, locked: false, order: 2 },
];

function wall(height: number): WallObject {
  return {
    id: "wall-1",
    type: "wall",
    name: "Test Wall",
    x: 1500,
    y: 0,
    width: 3000,
    height,
    depth: 150,
    elevationMm: 0,
    rotation: 0,
    layerId: "walls",
    visible: true,
    locked: false,
    material: "drywall",
  };
}

const door: OpeningObject = {
  id: "door-1",
  type: "door",
  name: "Door",
  x: 1500,
  y: 0,
  width: 900,
  height: 2100,
  depth: 150,
  elevationMm: 0,
  rotation: 0,
  layerId: "openings",
  visible: true,
  locked: false,
  hostWallId: "wall-1",
  offsetFromWallCenter: 0,
  sillHeight: 0,
  doorSwing: "left-in",
};

const furniture: FurnitureObject = {
  id: "sofa-1",
  type: "sofa",
  name: "Sofa",
  x: 800,
  y: 900,
  width: 2000,
  height: 850,
  depth: 900,
  elevationMm: 0,
  rotation: 0,
  layerId: "furniture",
  visible: true,
  locked: false,
  shape: "rectangle",
  material: "fabric",
  color: "#64748B",
};

describe("deriveSceneModel vertical dimensions", () => {
  test("uses stored wall, opening, and furniture heights without mutating project objects", () => {
    const sourceWall = wall(3500);
    const sourceObjects = [sourceWall, door, furniture];
    const before = structuredClone(sourceObjects);
    const scene = deriveSceneModel({
      objects: sourceObjects,
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].heightMm).toBe(3500);
    expect(scene.walls[0].openings[0].heightMm).toBe(2100);
    expect(scene.furniture[0].heightMm).toBe(850);

    const geometry = createWallGeometry(scene.walls[0]) as unknown as {
      attributes: { position: { array: number[] } };
    };
    const maxGeometryHeight = Math.max(
      ...geometry.attributes.position.array.filter((_, index) => index % 3 === 1)
    );
    expect(maxGeometryHeight).toBe(3.5);
    expect(sourceObjects).toEqual(before);
  });

  test("keeps a hosted opening within its wall after a height edit", () => {
    const tallerWindow: OpeningObject = {
      ...door,
      id: "window-1",
      type: "window",
      height: 2200,
      sillHeight: 900,
      elevationMm: 900,
    };
    const scene = deriveSceneModel({
      objects: [wall(2700), tallerWindow],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].openings[0].heightMm).toBe(1800);
    expect(scene.walls[0].openings[0].sillFromWallBaseMm).toBe(900);
  });
});
