import type { FurnitureAsset } from "./furnitureAssetTypes";

function localAsset(
  id: string, name: string, type: FurnitureAsset["objectTypes"][number],
  [width, depth, height]: [number, number, number],
  material: FurnitureAsset["material"], color: string, shape: FurnitureAsset["shape"] = "rectangle",
  elevationMm = 0,
): FurnitureAsset {
  const modelPath = `/models/furniture/living-room/${id}.glb`;
  return {
    id, name, category: type === "lamp" ? "lighting" : "living", objectTypes: [type], subcategory: id,
    shape, material, color, explicitAssetOnly: true, defaultDimensionsMm: { width, depth, height },
    placementSettings: { elevationMm }, defaultScale: [1, 1, 1], status: "installed",
    // These meshes were authored with backs along -Z. The 2D symbol's back
    // is north at zero rotation, represented by +Z inside the plan mesh group.
    defaultRotation: type === "chair" || type === "sofa" ? [0, Math.PI, 0] : undefined,
    modelPath, thumbnail: `/models/furniture/previews/${id}.svg`,
    source: {
      platform: "Local", creator: "EK Planner", modelName: name, modelUrl: modelPath,
      license: "Project asset", attribution: "Original procedural EK Planner model.",
    },
  };
}

export const LIVING_ROOM_ASSETS: readonly FurnitureAsset[] = [
  localAsset("linen-sofa", "Cream linen sofa", "sofa", [2880, 920, 960], "fabric", "#E6DFD2", "rounded"),
  localAsset("cane-lounge-chair", "Oak and cane lounge chair", "chair", [710, 680, 870], "wood", "#AD7E4F", "rounded"),
  localAsset("woven-coffee-table", "Round woven coffee table", "table", [1080, 1080, 490], "wood", "#BA8A52", "circle"),
  localAsset("boucle-ottoman", "Bouclé pouf", "decor", [480, 480, 430], "fabric", "#DFD7C7", "circle"),
  localAsset("washed-rug", "Stonewashed area rug", "decor", [3860, 2910, 13], "fabric", "#D6CBBE"),
  localAsset("picture-ledge", "Oak picture ledge and framed prints", "decor", [2910, 285, 800], "wood", "#AD7E4F", "rectangle", 1440),
  localAsset("tripod-lamp", "Linen tripod floor lamp", "lamp", [510, 510, 1550], "wood", "#C3A380", "circle"),
  localAsset("pleated-curtains", "Pleated linen curtains and blinds", "decor", [2940, 125, 2270], "fabric", "#D3C1A4", "rectangle", 140),
  localAsset("blanket-ladder", "Oak blanket ladder", "decor", [550, 310, 1730], "wood", "#AD7E4F"),
];

