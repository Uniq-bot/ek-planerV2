import { createWallGeometryAtHeight, wallWithEmbeddedSlabEdges } from "./wallMesh";
import type { SceneWall } from "./sceneModel";

jest.mock("three", () => {
  class MockBufferGeometry {
    attributes: Record<string, { array: number[] }> = {};
    boundingBox?: { min: { y: number }; max: { y: number } };

    setAttribute(name: string, attribute: { array: number[] }) {
      this.attributes[name] = attribute;
    }

    computeBoundingBox() {
      const positions = this.attributes.position?.array ?? [];
      const yValues = positions.filter((_, index) => index % 3 === 1);
      this.boundingBox = {
        min: { y: Math.min(...yValues) },
        max: { y: Math.max(...yValues) },
      };
    }

    computeBoundingSphere() {}
    computeVertexNormals() {}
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

describe("createWallGeometryAtHeight", () => {
  test("creates reduced display geometry without changing the source wall", () => {
    const wall = {
      id: "wall",
      floorId: "ground",
      name: "Wall",
      xMm: 0,
      yMm: 0,
      floorElevationMm: 0,
      elevationMm: 0,
      widthMm: 3000,
      depthMm: 150,
      heightMm: 2700,
      floorSlabEmbedMm: 0,
      ceilingSlabEmbedMm: 0,
      rotationRad: 0,
      material: "drywall",
      startConnected: false,
      endConnected: false,
      renderSegments: [],
      openings: [],
    } as SceneWall;

    const geometry = createWallGeometryAtHeight(wall, wall.heightMm * 0.45);

    expect(geometry.boundingBox?.min.y).toBe(0);
    expect(geometry.boundingBox?.max.y).toBeCloseTo(1.215);
    expect(wall.heightMm).toBe(2700);
    geometry.dispose();
  });

  test("extends rendered walls over floor and ceiling slabs while keeping openings at saved elevations", () => {
    const wall = {
      id: "embedded-wall",
      floorId: "ground",
      name: "Embedded wall",
      xMm: 0,
      yMm: 0,
      floorElevationMm: 0,
      elevationMm: 0,
      widthMm: 3000,
      depthMm: 150,
      heightMm: 2700,
      floorSlabEmbedMm: 150,
      ceilingSlabEmbedMm: 120,
      rotationRad: 0,
      material: "drywall",
      startConnected: false,
      endConnected: false,
      renderSegments: [],
      openings: [{
        id: "door",
        type: "door",
        name: "Door",
        widthMm: 900,
        heightMm: 2100,
        sillFromFloorMm: 0,
        sillFromWallBaseMm: 0,
        offsetFromWallCenterMm: -900,
        doorSwing: "left-in",
        wallDepthMm: 150,
      }, {
        id: "window",
        type: "window",
        name: "Window",
        widthMm: 1200,
        heightMm: 1200,
        sillFromFloorMm: 900,
        sillFromWallBaseMm: 900,
        offsetFromWallCenterMm: 0,
        doorSwing: "left-in",
        wallDepthMm: 150,
      }],
    } as SceneWall;

    const renderedWall = wallWithEmbeddedSlabEdges(wall);
    const geometry = createWallGeometryAtHeight(renderedWall, renderedWall.heightMm);

    expect(renderedWall.elevationMm).toBe(-150);
    expect(renderedWall.heightMm).toBe(2970);
    expect(renderedWall.openings[0].sillFromWallBaseMm).toBe(0);
    expect(renderedWall.openings[1].sillFromWallBaseMm).toBe(1050);
    expect(geometry.boundingBox?.min.y).toBe(0);
    expect(geometry.boundingBox?.max.y).toBeCloseTo(2.97);
    expect(wall.elevationMm).toBe(0);
    expect(wall.heightMm).toBe(2700);
    geometry.dispose();
  });
});
