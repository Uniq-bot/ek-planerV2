import type { FurnitureAsset } from "./furnitureAssetTypes";

function tubeLight(
  id: string, name: string, [width, depth, height]: [number, number, number],
  fixtureLight: NonNullable<FurnitureAsset["fixtureLight"]>,
): FurnitureAsset {
  const modelPath = `/models/furniture/tube-lights/${id}.glb`;
  return {
    id, name, category: "lighting", objectTypes: ["lamp"], subcategory: "tube-light",
    shape: "rectangle", material: "metal", color: "#E7E5E4",
    defaultDimensionsMm: { width, depth, height }, placementSettings: { elevationMm: 2550 - height },
    defaultScale: [1, 1, 1], explicitAssetOnly: true, status: "installed", fixtureLight,
    thumbnail: `/models/furniture/previews/${id}.svg`, modelPath,
    source: { platform: "Local", creator: "EK Planner", modelName: name, modelUrl: modelPath,
      license: "Project asset", attribution: "Original EK Planner fixture model." },
  };
}

export const TUBE_LIGHT_ASSETS: readonly FurnitureAsset[] = [
  tubeLight("compact-led-tube", "Compact LED Tube Light", [600, 48, 45], { color: "#FFE8CC", intensity: 10, distance: 4 }),
  tubeLight("twin-led-tube", "Twin LED Tube Light", [1200, 135, 65], { color: "#FFF5E7", intensity: 22, distance: 6 }),
  tubeLight("diffused-led-tube", "Diffused LED Tube Light", [1500, 78, 55], { color: "#E6F1FF", intensity: 18, distance: 6 }),
];
