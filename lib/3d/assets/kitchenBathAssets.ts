import type { FurnitureAsset } from "./furnitureAssetTypes";

function fixture(
  id: string,
  name: string,
  category: "kitchen" | "bathroom",
  [width, depth, height]: [number, number, number],
  material: FurnitureAsset["material"],
  color: string,
  shape: FurnitureAsset["shape"] = "rectangle",
  elevationMm = 0,
  type: FurnitureAsset["objectTypes"][number] = category === "kitchen" ? "kitchen" : "decor",
): FurnitureAsset {
  const modelPath = `/models/furniture/kitchen-bath/${id}.glb`;
  return {
    id, name, category, objectTypes: [type], subcategory: id,
    defaultDimensionsMm: { width, depth, height },
    placementSettings: { elevationMm },
    defaultScale: [1, 1, 1],
    shape, material, color, explicitAssetOnly: true, status: "installed", modelPath,
    thumbnail: `/models/catalog-thumbnails/${id}.webp`,
    source: {
      platform: "Local", creator: "EK Planner", modelName: name, modelUrl: modelPath,
      license: "Project asset", attribution: "Original EK Planner fixture model.",
    },
  };
}

export const KITCHEN_BATH_ASSETS: readonly FurnitureAsset[] = [
  fixture("quartz-kitchen-island", "Quartz Kitchen Island", "kitchen", [1800, 950, 920], "laminate", "#778E80"),
  fixture("french-door-fridge", "French-Door Refrigerator", "kitchen", [910, 750, 1820], "metal", "#B1BAC1"),
  fixture("induction-range", "Induction Range", "kitchen", [600, 660, 910], "metal", "#272C31"),
  fixture("farmhouse-sink-cabinet", "Farmhouse Sink Cabinet", "kitchen", [970, 650, 1140], "wood", "#AE7648"),
  fixture("countertop-stand-mixer", "Countertop Stand Mixer", "kitchen", [260, 400, 370], "metal", "#AD503A", "rounded", 920, "decor"),
  fixture("rimless-close-coupled-toilet", "Close-Coupled Toilet", "bathroom", [400, 670, 810], "laminate", "#F4F0E9", "rounded"),
  fixture("floating-oak-vanity", "Floating Oak Vanity", "bathroom", [910, 500, 520], "wood", "#AE7648", "rectangle", 440),
  fixture("freestanding-soaking-tub", "Freestanding Soaking Tub", "bathroom", [1700, 800, 620], "laminate", "#ECE9E2", "rounded"),
  fixture("frameless-corner-shower", "Frameless Corner Shower", "bathroom", [950, 950, 2010], "metal", "#BFDBDF"),
  fixture("heated-towel-ladder", "Heated Towel Ladder", "bathroom", [560, 125, 980], "metal", "#272C31", "rectangle", 650),
];

