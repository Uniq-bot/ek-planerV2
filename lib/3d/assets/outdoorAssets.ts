import type { FurnitureAsset } from "./furnitureAssetTypes";

/** Outdoor models use the shared placement, persistence, and 3D fitting pipeline. */
export const OUTDOOR_ASSETS: readonly FurnitureAsset[] = [
  {
    "id": "outdoor-ac-unit",
    "name": "Outdoor AC Unit",
    "category": "outdoor",
    "objectTypes": [
      "decor"
    ],
    "subcategory": "equipment",
    "shape": "rectangle",
    "defaultDimensionsMm": {
      "width": 950,
      "depth": 1070,
      "height": 700
    },
    "material": "metal",
    "color": "#CDD3D2",
    "status": "installed",
    "modelPath": "/models/outdoor/ac_outdoor_unit_-_low_poly/scene.gltf",
    "thumbnail": "/models/outdoor/previews/outdoor-ac-unit.svg",
    "defaultScale": [
      1,
      1,
      1
    ],
    "source": {
      "platform": "Sketchfab",
      "creator": "Samad.Ahmed",
      "modelName": "AC Outdoor Unit - Low Poly",
      "modelUrl": "https://sketchfab.com/3d-models/ac-outdoor-unit-low-poly-314f9f270cbe4920bdb002afa937bcf5",
      "license": "CC-BY-4.0",
      "attribution": "This work is based on \"AC Outdoor Unit - Low Poly\" (https://sketchfab.com/3d-models/ac-outdoor-unit-low-poly-314f9f270cbe4920bdb002afa937bcf5) by Samad.Ahmed (https://sketchfab.com/Samad.Ahmed) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)"
    }
  },
  {
    "id": "pothos-plant",
    "name": "Potted Pothos",
    "category": "outdoor",
    "objectTypes": [
      "decor"
    ],
    "subcategory": "plant",
    "shape": "circle",
    "defaultDimensionsMm": {
      "width": 650,
      "depth": 770,
      "height": 620
    },
    "material": "wood",
    "color": "#46734D",
    "status": "installed",
    "modelPath": "/models/outdoor/free_pothos_potted_plant_-_money_plant/scene.gltf",
    "thumbnail": "/models/outdoor/previews/pothos-plant.svg",
    "defaultScale": [
      1,
      1,
      1
    ],
    "source": {
      "platform": "Sketchfab",
      "creator": "AllQuad",
      "modelName": "[FREE] Pothos Potted Plant - Money Plant",
      "modelUrl": "https://sketchfab.com/3d-models/free-pothos-potted-plant-money-plant-e9832f38484f4f85b3f9081b51fa3799",
      "license": "CC-BY-4.0",
      "attribution": "This work is based on \"[FREE] Pothos Potted Plant - Money Plant\" (https://sketchfab.com/3d-models/free-pothos-potted-plant-money-plant-e9832f38484f4f85b3f9081b51fa3799) by AllQuad (https://sketchfab.com/AllQuad) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)"
    }
  },
  {
    "id": "european-car",
    "name": "European Car",
    "category": "outdoor",
    "objectTypes": [
      "decor"
    ],
    "subcategory": "vehicle",
    "shape": "rounded",
    "defaultDimensionsMm": {
      "width": 1800,
      "depth": 3600,
      "height": 1350
    },
    "material": "metal",
    "color": "#647D8C",
    "status": "installed",
    "modelPath": "/models/outdoor/generic_80s_european_car/scene.gltf",
    "thumbnail": "/models/outdoor/previews/european-car.svg",
    "defaultScale": [
      1,
      1,
      1
    ],
    "source": {
      "platform": "Sketchfab",
      "creator": "Henry VIII",
      "modelName": "Generic 80s european car",
      "modelUrl": "https://sketchfab.com/3d-models/generic-80s-european-car-af108d4773df4722a62420f65dd5b8fe",
      "license": "CC-BY-4.0",
      "attribution": "This work is based on \"Generic 80s european car\" (https://sketchfab.com/3d-models/generic-80s-european-car-af108d4773df4722a62420f65dd5b8fe) by Henry VIII (https://sketchfab.com/henryviii) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)"
    }
  },
  {
    "id": "oak-trees",
    "name": "Oak Trees",
    "category": "outdoor",
    "objectTypes": [
      "decor"
    ],
    "subcategory": "tree",
    "shape": "circle",
    "defaultDimensionsMm": {
      "width": 5000,
      "depth": 5300,
      "height": 5100
    },
    "material": "wood",
    "color": "#557348",
    "status": "installed",
    "modelPath": "/models/outdoor/oak_trees/scene.gltf",
    "thumbnail": "/models/outdoor/previews/oak-trees.svg",
    "defaultScale": [
      1,
      1,
      1
    ],
    "source": {
      "platform": "Sketchfab",
      "creator": "DJMaesen",
      "modelName": "oak trees",
      "modelUrl": "https://sketchfab.com/3d-models/oak-trees-d841c3bcc5324daebee50f45619e05fc",
      "license": "CC-BY-4.0",
      "attribution": "This work is based on \"oak trees\" (https://sketchfab.com/3d-models/oak-trees-d841c3bcc5324daebee50f45619e05fc) by DJMaesen (https://sketchfab.com/bumstrum) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)"
    }
  },
  {
    id: "garden-shade-tree",
    name: "Garden Shade Tree",
    category: "outdoor",
    objectTypes: ["decor"],
    subcategory: "tree",
    shape: "circle",
    defaultDimensionsMm: { width: 3400, depth: 3300, height: 4500 },
    material: "wood",
    color: "#638747",
    status: "installed",
    explicitAssetOnly: true,
    modelPath: "/models/outdoor/garden-shade-tree/garden-shade-tree.glb",
    thumbnail: "/models/catalog-thumbnails/garden-shade-tree.webp",
    defaultScale: [1, 1, 1],
    source: {
      platform: "Local", creator: "EK Planner", modelName: "Garden Shade Tree",
      modelUrl: "/models/outdoor/garden-shade-tree/garden-shade-tree.glb",
      license: "Project asset", attribution: "Original procedural EK Planner tree model.",
    },
  },
  {
    "id": "prayer-plant",
    "name": "Prayer Plant",
    "category": "outdoor",
    "objectTypes": [
      "decor"
    ],
    "subcategory": "plant",
    "shape": "circle",
    "defaultDimensionsMm": {
      "width": 1100,
      "depth": 1000,
      "height": 1020
    },
    "material": "wood",
    "color": "#456C48",
    "status": "installed",
    "modelPath": "/models/outdoor/prayer_plant/scene.gltf",
    "thumbnail": "/models/outdoor/previews/prayer-plant.svg",
    "defaultScale": [
      1,
      1,
      1
    ],
    "source": {
      "platform": "Sketchfab",
      "creator": "sligocreatures",
      "modelName": "Prayer Plant",
      "modelUrl": "https://sketchfab.com/3d-models/prayer-plant-236bd37aa47b43e49c34360b3d5b854f",
      "license": "CC-BY-NC-4.0",
      "attribution": "This work is based on \"Prayer Plant\" (https://sketchfab.com/3d-models/prayer-plant-236bd37aa47b43e49c34360b3d5b854f) by sligocreatures (https://sketchfab.com/sligocreatures) licensed under CC-BY-NC-4.0 (http://creativecommons.org/licenses/by-nc/4.0/)"
    }
  },
  {
    "id": "rhyzome-plant",
    "name": "Rhyzome Plant",
    "category": "outdoor",
    "objectTypes": [
      "decor"
    ],
    "subcategory": "plant",
    "shape": "circle",
    "defaultDimensionsMm": {
      "width": 650,
      "depth": 660,
      "height": 1200
    },
    "material": "wood",
    "color": "#5D824B",
    "status": "installed",
    "modelPath": "/models/outdoor/rhyzome_plant/scene.gltf",
    "thumbnail": "/models/outdoor/previews/rhyzome-plant.svg",
    "defaultScale": [
      1,
      1,
      1
    ],
    "source": {
      "platform": "Sketchfab",
      "creator": "Blizzy",
      "modelName": "Rhyzome Plant",
      "modelUrl": "https://sketchfab.com/3d-models/rhyzome-plant-7191a1b935ac452987866573713e4da5",
      "license": "CC-BY-4.0",
      "attribution": "This work is based on \"Rhyzome Plant\" (https://sketchfab.com/3d-models/rhyzome-plant-7191a1b935ac452987866573713e4da5) by Blizzy (https://sketchfab.com/jeffbas) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)"
    }
  }
];
