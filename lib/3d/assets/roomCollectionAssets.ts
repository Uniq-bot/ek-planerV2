import type { FurnitureAsset } from "./furnitureAssetTypes";

function local(
  id: string, name: string, type: FurnitureAsset["objectTypes"][number],
  [width, depth, height]: [number, number, number], material: FurnitureAsset["material"],
  color: string, shape: FurnitureAsset["shape"] = "rectangle", elevationMm = 0,
): FurnitureAsset {
  const modelPath = `/models/furniture/room-collection/${id}.glb`;
  return {
    id, name, objectTypes: [type], subcategory: id,
    category: id === "juniper-library" ? "living" : type === "bed" || type === "wardrobe" ? "bedroom" : type === "lamp" ? "lighting" : "living",
    defaultDimensionsMm: { width, depth, height }, placementSettings: { elevationMm },
    shape, material, color, explicitAssetOnly: true, status: "installed", defaultScale: [1, 1, 1],
    // Normalize authored backs/headboards to the same side as the 2D footprints.
    defaultRotation: type === "chair" || type === "sofa" || type === "bed" ? [0, Math.PI, 0] : undefined,
    thumbnail: `/models/furniture/previews/${id}.svg`, modelPath,
    source: { platform: "Local", creator: "EK Planner", modelName: name, modelUrl: modelPath,
      license: "Project asset", attribution: "Original procedural EK Planner model." },
  };
}

export const ROOM_COLLECTION_ASSETS: readonly FurnitureAsset[] = [
  local("juniper-library", "Walnut library wall", "wardrobe", [2590, 407, 2220], "wood", "#704632"),
  local("ember-reading-chair", "Ember reading chair", "chair", [875, 805, 925], "fabric", "#A85843", "rounded"),
  local("gallery-sofa", "Stone upholstered sofa", "sofa", [3070, 960, 925], "fabric", "#C9C8C0", "rounded"),
  local("ivory-barrel-chair", "Ivory barrel chair", "chair", [765, 747, 850], "fabric", "#E9E2D3", "rounded"),
  local("walnut-plinth-table", "Walnut table with dried grasses", "table", [1720, 790, 1070], "wood", "#97603A"),
  local("gallery-abstract", "Framed color-block artwork", "decor", [1590, 61, 1020], "wood", "#B6A088", "rectangle", 1450),
  local("black-reading-lamp", "Matte black reading lamp", "lamp", [330, 280, 1520], "metal", "#222526", "circle"),
  local("oak-platform-bed", "Slatted oak platform bed", "bed", [2070, 2240, 1100], "wood", "#B98756"),
  local("oak-nightstand", "Oak floating-drawer nightstand", "wardrobe", [520, 455, 470], "wood", "#B78455"),
];

