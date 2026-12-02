import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";

jest.mock("nanoid", () => ({ nanoid: () => "generated-id" }));

import { createWallFromEndpoints } from "./objectFactory";

describe("wall texture defaults", () => {
  test("new walls copy the project default material assignment", () => {
    const settings = {
      ...DEFAULT_PROJECT_SETTINGS,
      defaultWallMaterial: {
        materialId: "project-default",
        textureAssetId: "brick-wall-09",
        scaleX: 2,
        scaleY: 1.5,
        roughness: 0.92,
        materialType: "brick" as const,
      },
    };

    const wall = createWallFromEndpoints({ x: 0, y: 0 }, { x: 4000, y: 0 }, settings);

    expect(wall.material).toBe("brick");
    expect(wall.wallMaterial).toMatchObject({
      textureAssetId: "brick-wall-09",
      scaleX: 2,
      scaleY: 1.5,
      roughness: 0.92,
      materialType: "brick",
    });
    expect(wall.wallMaterial?.materialId).not.toBe("project-default");
  });
});
