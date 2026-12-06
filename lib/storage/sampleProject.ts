import { syncStaircaseOpenings } from "@/lib/floors/stairOpenings";
import { FURNITURE_ASSET_REGISTRY } from "@/lib/3d/assets/furnitureAssets";
import type { FurnitureObject, StructureObject } from "@/types/objects";
import { nanoid } from "nanoid";
import type {
  OpeningObject,
  PlanObject,
  RoomObject,
  WallObject,
} from "@/types/objects";
import {
  DEFAULT_CEILING_THICKNESS_MM,
  DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM,
  DEFAULT_FLOOR_SLAB_THICKNESS_MM,
  DEFAULT_LAYERS,
  DEFAULT_PROJECT_SETTINGS,
  DEFAULT_SLAB_INSET_MM,
  type ProjectData,
} from "@/types/project";
import { computeOpeningWorldPose, wallGeometryFromEndpoints } from "@/lib/geometry/wall";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { exteriorBoxPoints } from "@/lib/geometry/exterior";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { createFence } from "@/lib/fences/factory";

function makeWall(
  id: string,
  name: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness = 150
): WallObject {
  const g = wallGeometryFromEndpoints({ x: x1, y: y1 }, { x: x2, y: y2 });
  return {
    id,
    type: "wall",
    name,
    x: g.x,
    y: g.y,
    width: Math.round(g.width),
    depth: thickness,
    height: 2700,
    elevationMm: 0,
    rotation: Number(g.rotation.toFixed(2)),
    layerId: "walls",
    visible: true,
    locked: false,
    material: "concrete",
  };
}

function makeHostedOpening(
  id: string,
  type: OpeningObject["type"],
  name: string,
  wall: WallObject,
  offsetFromWallCenter: number,
  width: number,
  doorSwing: OpeningObject["doorSwing"] = "left-in"
): OpeningObject {
  const pose = computeOpeningWorldPose(wall, offsetFromWallCenter, width);
  const isWindow = type === "window";
  return {
    id,
    type,
    name,
    x: pose.x,
    y: pose.y,
    width,
    depth: wall.depth,
    height: isWindow ? 1200 : 2100,
    elevationMm: isWindow ? 900 : 0,
    rotation: pose.rotation,
    layerId: "openings",
    visible: true,
    locked: false,
    hostWallId: wall.id,
    offsetFromWallCenter: pose.clampedOffset,
    sillHeight: isWindow ? 900 : 0,
    doorSwing,
  };
}

export function createBlankProject(name = "Untitled Floor Plan"): ProjectData {
  const now = new Date().toISOString();
  const floorId = "floor-ground";
  return {
    id: nanoid(12),
    schemaVersion: 1,
    name,
    createdAt: now,
    updatedAt: now,
    activeFloorId: floorId,
    floors: [
      {
        id: floorId,
        name: "Ground Floor",
        elevationMm: 0,
        floorToFloorHeightMm: DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM,
        defaultCeilingHeightMm: 2700,
        slabThicknessMm: DEFAULT_FLOOR_SLAB_THICKNESS_MM,
        ceilingThicknessMm: DEFAULT_CEILING_THICKNESS_MM,
        slabInsetMm: DEFAULT_SLAB_INSET_MM,
      },
    ],
    layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    objects: [],
    settings: { ...DEFAULT_PROJECT_SETTINGS },
  };
}

/** A compact one-bedroom house with editable garden surfaces and local outdoor models. */
export function createGardenHouseProject(): ProjectData {
  const project = createBlankProject("Garden Cottage");
  const floorId = project.activeFloorId;
  const objects = project.objects;
  const wall = (id: string, name: string, x1: number, y1: number, x2: number, y2: number, thickness = 180) => {
    const result = makeWall(`garden-${id}`, name, x1, y1, x2, y2, thickness);
    result.floorId = floorId;
    result.wallMaterial = {
      materialId: `${result.id}-paint`, textureAssetId: null, materialType: "paint",
      scaleX: 2, scaleY: 2, roughness: 0.85, colorTint: "#F1E9D8",
    };
    objects.push(result);
    return result;
  };
  const north = wall("north", "Rear wall", 0, 0, 8000, 0);
  const east = wall("east", "Driveway wall", 8000, 0, 8000, 6000);
  const south = wall("south", "Garden wall", 8000, 6000, 0, 6000);
  const west = wall("west", "Bedroom wall", 0, 6000, 0, 0);
  const partition = wall("partition", "Living room partition", 3200, 0, 3200, 6000, 120);
  wall("bath-partition", "Bathroom partition", 0, 4000, 3200, 4000, 120);
  const opening = (id: string, type: OpeningObject["type"], host: WallObject, offset: number, width: number) => {
    objects.push({ ...makeHostedOpening(`garden-${id}`, type, id === "entry" ? "Garden entrance" : type === "window" ? "Window" : "Interior door", host, offset, width), floorId });
  };
  opening("entry", "door", south, -1600, 1000);
  opening("bedroom-door", "door", partition, -400, 850);
  opening("bathroom-door", "door", partition, 2000, 800);
  opening("bedroom-window", "window", west, 1000, 1800);
  opening("kitchen-window", "window", north, 1600, 1800);
  opening("living-window", "window", east, 800, 2200);
  opening("bathroom-window", "window", south, 2400, 900);

  const room = (id: string, name: string, x: number, y: number, width: number, depth: number, category: RoomObject["roomCategory"]) => {
    const bathroom = category === "bathroom";
    objects.push({
      id: `garden-${id}`, type: "room", name, floorId, x, y, width, depth,
      height: 2700, elevationMm: 0, rotation: 0, visible: true, locked: false, layerId: "room-labels",
      roomCategory: category, floorMaterial: bathroom ? "tile" : "wood", floorSurfaceEnabled: true,
      floorTextureId: bathroom ? "floor-tiles-02" : "diagonal-parquet", fillColor: bathroom ? "#E1E8E3" : "#E4CFAD", showArea: true,
    });
  };
  room("bedroom", "Bedroom", 1600, 2000, 3200, 4000, "bedroom");
  room("bathroom", "Bathroom", 1600, 5000, 3200, 2000, "bathroom");
  room("living", "Living · dining · kitchen", 5600, 3000, 4800, 6000, "living");

  const surface = (id: string, name: string, x1: number, y1: number, x2: number, y2: number, textureId?: string, color = "#FFFFFF", elevationMm = 0) => {
    const result = createExteriorObject("terrace", exteriorBoxPoints({ x: x1, y: y1 }, { x: x2, y: y2 }), floorId);
    if (result.type !== "terrace") throw new Error("Expected a garden surface");
    objects.push({ ...result, id: `garden-${id}`, name, height: 80, elevationMm, surfaceType: "terrace", color, floorTextureId: textureId, railingStyle: "none" });
  };
  surface("lawn", "Garden lawn", -6000, -1500, 12000, 13000, undefined, "#829B61", -40);
  surface("patio", "Garden patio", 4000, 6100, 8000, 8500, "floor-tiles-02");
  surface("path", "Pebble entrance path", 5000, 8500, 6200, 12500, "ganges-river-pebbles");
  surface("planting-bed", "Leafy planting bed", 0, 6700, 3000, 8700, "farm-soil");
  surface("vegetable-bed", "Kitchen garden", 0, 9300, 3000, 11700, "farm-furrows");
  surface("driveway", "Gravel driveway", 8500, 4000, 11500, 12500, "rocky-terrain-02");
  const fence = (id: string, style: "picket" | "pedestrian-gate" | "driveway-gate", points: [number, number][]) => {
    objects.push({ ...createFence(style, points.map(([x, y]) => ({ x, y })), floorId), id: `garden-${id}` });
  };
  fence("boundary", "picket", [[5000, 12800], [-5800, 12800], [-5800, -1300], [11800, -1300], [11800, 12800], [11500, 12800]]);
  fence("front-fence", "picket", [[6200, 12800], [8500, 12800]]);
  fence("garden-gate", "pedestrian-gate", [[5000, 12800], [6200, 12800]]);
  fence("driveway-gate", "driveway-gate", [[8500, 12800], [11500, 12800]]);
  const roof = createExteriorObject("roof", exteriorBoxPoints({ x: 0, y: 0 }, { x: 8000, y: 6000 }), floorId);
  if (roof.type === "roof") objects.push({ ...roof, id: "garden-roof", name: "Cottage gable roof", roofStyle: "gable", pitchDeg: 24, color: "#875344" });

  const furniture = (id: string, assetId: string, x: number, y: number, rotation?: number) => {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing garden model: ${assetId}`);
    const result = createFurnitureFromLibrary(asset, x, y);
    objects.push({ ...result, id: `garden-${id}`, floorId, rotation: rotation ?? result.rotation });
  };
  furniture("bed", "bed", 1550, 1500);
  furniture("wardrobe", "wardrobe-dressing-desk", 1500, 3500);
  furniture("sofa", "sofa-single", 7000, 4600, 180);
  furniture("table", "table", 5400, 2700);
  furniture("swing", "garden-swing-chair", 7100, 7500, 180);
  furniture("oak", "oak-trees", -3000, 3000);
  furniture("pothos", "pothos-plant", 4400, 6800);
  furniture("prayer", "prayer-plant", 750, 7600);
  furniture("rhyzome", "rhyzome-plant", 2200, 7600);
  furniture("car", "european-car", 10000, 7600);
  furniture("ac", "outdoor-ac-unit", 8600, 1500);
  objects.push({
    id: "garden-kitchen", type: "kitchen", name: "Kitchen counter", floorId, x: 5600, y: 550,
    width: 2600, depth: 650, height: 900, elevationMm: 0, rotation: 0,
    layerId: "furniture", visible: true, locked: false, shape: "rectangle", material: "wood", color: "#B99A76",
  });
  return project;
}

/** A furnished, three-storey family home, with an open terrace and no bathrooms. */
export function createStarterProject(): ProjectData {
  const project = createBlankProject("Cedar House — Three Storeys");
  project.floors = ["Ground Floor", "First Floor", "Second Floor"].map((name, index) => ({
    id: `floor-${index}`, name, elevationMm: index * 3100,
    floorToFloorHeightMm: 3100, defaultCeilingHeightMm: 2900,
    slabThicknessMm: 200, ceilingThicknessMm: 150, slabInsetMm: 0,
  }));
  project.activeFloorId = project.floors[0].id;
  const objects: PlanObject[] = [];

  for (let level = 0; level < 3; level++) {
    const floorId = project.floors[level].id;
    const prefix = `cedar-${level}`;
    const depth = level === 2 ? 7000 : 9000;
    const addWall = (suffix: string, name: string, x1: number, y1: number, x2: number, y2: number, exterior = true) => {
      const wall = makeWall(`${prefix}-${suffix}`, name, x1, y1, x2, y2, exterior ? 200 : 120);
      wall.floorId = floorId;
      wall.height = 2900;
      wall.wallMaterial = {
        materialId: `${wall.id}-finish`, textureAssetId: null,
        materialType: "paint", scaleX: 2, scaleY: 2, roughness: 0.82,
        colorTint: exterior ? "#F0E8DA" : "#FAF6EE",
      };
      objects.push(wall);
      return wall;
    };
    const north = addWall("north", "North facade", 0, 0, 12000, 0);
    const east = addWall("east", "East facade", 12000, 0, 12000, depth);
    const south = addWall("south", "Garden facade", 12000, depth, 0, depth);
    const west = addWall("west", "West facade", 0, depth, 0, 0);
    const spine = addWall("spine", "Bedroom corridor wall", 4800, 0, 4800, depth, false);
    addWall("divider", "Bedroom partition", 0, 4500, 4800, 4500, false);
    const opening = (suffix: string, type: OpeningObject["type"], wall: WallObject, offset: number, width: number) => {
      const result = makeHostedOpening(`${prefix}-${suffix}`, type, type === "window" ? "Picture window" : "Interior door", wall, offset, width);
      result.floorId = floorId;
      if (type === "window") { result.height = 1700; result.sillHeight = 700; result.elevationMm = 700; }
      objects.push(result);
    };
    opening("bedroom-door", "door", spine, 2400 - depth / 2, 950);
    opening("south-room-door", "door", spine, (4500 + depth) / 2 - depth / 2, 950);
    opening("north-bedroom-window", "window", north, -3500, 2400);
    opening("north-living-window", "window", north, 1800, 2600);
    opening("west-window", "window", west, depth / 2 - 2200, 2400);
    opening("south-bedroom-window", "window", south, 3400, level === 2 ? 1600 : 2400);
    opening("garden-glazing", level === 2 ? "sliding-door" : "window", south, -2200, 3000);
    opening("east-window", "window", east, depth / 2 - 2000, 2400);
    if (level === 0) opening("entry", "door", north, 4600, 1100);

    const room = (suffix: string, name: string, x: number, y: number, width: number, roomDepth: number, bedroom = false) => {
      const result: RoomObject = {
        id: `${prefix}-${suffix}`, type: "room", name, floorId,
        x, y, width, depth: roomDepth, height: 2900, elevationMm: 0, rotation: 0,
        visible: true, locked: false, layerId: "room-labels",
        roomCategory: bedroom ? "bedroom" : "living", floorMaterial: "wood",
        floorSurfaceEnabled: true, floorTextureId: "diagonal-parquet", fillColor: "#DEC6A0", showArea: true,
      };
      objects.push(result);
    };
    room("bedroom-north", level === 0 ? "Guest bedroom" : level === 1 ? "Bedroom two" : "Principal bedroom", 2400, 2250, 4800, 4500, true);
    room("room-south", level === 0 ? "Study & reading room" : level === 1 ? "Bedroom three" : "Dressing & reading room", 2400, (4500 + depth) / 2, 4800, depth - 4500, level === 1);
    room("living", level === 0 ? "Living · dining · kitchen" : level === 1 ? "Family lounge" : "Sky lounge", 8400, depth / 2, 7200, depth);

    const furniture = (suffix: string, assetId: string, x: number, y: number, rotation = 0) => {
      const asset = FURNITURE_ASSET_REGISTRY.find((item) => item.id === assetId)!;
      const item: FurnitureObject = {
        id: `${prefix}-${suffix}`, name: asset.name, type: asset.objectTypes[0], assetId,
        floorId, x, y, width: asset.defaultDimensionsMm.width, depth: asset.defaultDimensionsMm.depth,
        height: asset.defaultDimensionsMm.height, elevationMm: 0, rotation,
        layerId: "furniture", visible: true, locked: false,
        shape: asset.shape, material: asset.material, color: asset.color, category: asset.category,
      };
      objects.push(item);
    };
    furniture("bed", "bed", 2400, 1650);
    furniture("wardrobe", "wardrobe-dressing-desk", 1400, 3850);
    if (level === 1) {
      furniture("second-bed", "bed", 2400, 6200, 180);
      furniture("second-wardrobe", "wardrobe-dressing-desk", 1400, 8350);
    } else {
      furniture("reading-chair", "sofa-single", 1600, depth - 1000, 180);
      furniture("reading-table", "foyer-table", 3500, depth - 800);
    }
    furniture("lounge-chair-a", "sofa-single", 6800, depth - 1300, 180);
    furniture("lounge-chair-b", "sofa-single", 8400, depth - 1300, 180);
    furniture("dining", "table", 7100, 3000);
    if (level === 0) {
      objects.push({
        id: `${prefix}-kitchen`, type: "kitchen", name: "Oak kitchen island", assetId: "cedar-procedural-kitchen",
        floorId, x: 7200, y: 650, width: 3400, depth: 700, height: 920, elevationMm: 0, rotation: 0,
        layerId: "furniture", visible: true, locked: false, shape: "rectangle", material: "wood", color: "#B58C64",
      } as FurnitureObject);
    }
    if (level < 2) {
      const stair: StructureObject = {
        id: `${prefix}-stair`, type: "stairs", name: "Oak staircase", floorId,
        x: 10900, y: 2500, width: 4200, depth: 1200, height: 3100, elevationMm: 0,
        rotation: 90, layerId: "walls", visible: true, locked: false, material: "wood",
        fromFloorId: floorId, toFloorId: project.floors[level + 1].id,
        stairShape: "straight", stepCount: 18, stepDepthMm: 4200 / 18,
        openingAuto: true, openingClearanceMm: 75, manualPositionOverride: true,
        leftRailingEnabled: true, rightRailingEnabled: true, railingMaterial: "black-steel", railingColor: "#383D3C",
      };
      objects.push(stair);
    } else {
      room("terrace", "Open roof terrace", 6000, 8000, 12000, 2000);
      const terrace = objects[objects.length - 1] as RoomObject;
      terrace.floorMaterial = "tile";
      terrace.floorTextureId = "floor-tiles-02";
      terrace.manualFloor = true;
      terrace.floorSurfaceEnabled = true;
      const parapet = addWall("terrace-rail", "Terrace parapet", 12000, 9000, 0, 9000);
      parapet.height = 950;
      for (const [suffix, x] of [["west", 0], ["east", 12000]] as const) {
        const rail = addWall(`terrace-${suffix}`, "Terrace side parapet", x, 7000, x, 9000);
        rail.height = 950;
      }
      furniture("terrace-swing", "garden-swing-chair", 7500, 8100);
    }
    // A small warm fixture in each occupied room also works with the night preset.
    for (const [index, x, y] of [[0, 2400, 2250], [1, 2400, (4500 + depth) / 2], [2, 7500, depth - 1800]]) {
      objects.push({ id: `${prefix}-light-${index}`, type: "light", name: "Warm ceiling light", floorId,
        x, y, width: 250, depth: 250, height: 80, elevationMm: 2800, rotation: 0,
        layerId: "electrical", visible: true, locked: false, variant: "ceiling-light", color: "#FFE4B5" });
    }
  }
  project.objects = syncStaircaseOpenings(objects, project.floors, project.activeFloorId);
  return project;
}

/** Editable living-room study based on the reference's composition, not measured from it. */
export function createSunlitLoungeProject(): ProjectData {
  const project = createBlankProject("Sunlit Lounge");
  const floorId = project.activeFloorId;
  const objects = project.objects;
  const w = 5600, d = 4850, h = 2720;
  project.floors[0].defaultCeilingHeightMm = h;
  project.floors[0].floorToFloorHeightMm = 2900;
  const wall = (id: string, name: string, x1: number, y1: number, x2: number, y2: number) => {
    const result = makeWall(`lounge-${id}`, name, x1, y1, x2, y2, 145);
    result.floorId = floorId;
    result.height = h;
    result.wallMaterial = {
      materialId: "lounge-warm-stone", textureAssetId: null, materialType: "paint",
      scaleX: 2, scaleY: 2, roughness: 0.9, colorTint: "#C8BDA8",
    };
    objects.push(result);
    return result;
  };
  const front = wall("front", "Entry wall", 0, 0, w, 0);
  wall("right", "Lamp-side wall", w, 0, w, d);
  wall("rear", "Warm stone feature wall", w, d, 0, d);
  const west = wall("window-wall", "Window wall", 0, d, 0, 0);
  objects.push({
    ...makeHostedOpening("lounge-window", "window", "Tall window", west, -770, 1850),
    floorId, height: 1510, elevationMm: 640, sillHeight: 640,
  }, {
    ...makeHostedOpening("lounge-door", "door", "Living room entry", front, 1830, 950), floorId,
  }, {
    id: "lounge-room", type: "room", name: "Living room", floorId, x: w / 2, y: d / 2,
    width: w, depth: d, height: h, elevationMm: 0, rotation: 0, visible: true, locked: false,
    layerId: "room-labels", roomCategory: "living", floorMaterial: "wood", floorSurfaceEnabled: true,
    floorTextureId: "old-wooden-floor-03", fillColor: "#D6B98F", showArea: true,
  });
  const add = (id: string, assetId: string, x: number, y: number, rotation = 0, scale = 1, elevationMm?: number) => {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing Sunlit Lounge model: ${assetId}`);
    const item = createFurnitureFromLibrary(asset, x, y);
    objects.push({
      ...item, id: `lounge-${id}`, floorId, rotation, width: item.width * scale,
      depth: item.depth * scale, height: item.height * scale, elevationMm: elevationMm ?? item.elevationMm,
    });
  };
  add("rug", "washed-rug", 2740, 2540, 0, 1, 8);
  add("sofa", "linen-sofa", 3310, 4270);
  add("chair-window", "cane-lounge-chair", 990, 3000, 77);
  add("chair-front", "cane-lounge-chair", 850, 1900, 64);
  add("coffee-table", "woven-coffee-table", 2930, 2700);
  add("pouf", "boucle-ottoman", 3990, 2620);
  add("art-ledge", "picture-ledge", 3390, 4635);
  add("floor-lamp", "tripod-lamp", 5160, 4280);
  add("curtains", "pleated-curtains", 163, 3195, 90);
  add("blanket-ladder", "blanket-ladder", 1510, 4540, -5);
  add("tall-plant", "rhyzome-plant", 650, 4100, -12, 1.19);
  add("small-plant", "pothos-plant", 1460, 3500, 6, 0.71);
  return project;
}

function buildCollectionRoom(config: {
  name: string; prefix: string; width: number; depth: number; height: number;
  category: RoomObject["roomCategory"]; wall: string; accent?: string; floorTexture: string;
  windowWidth: number; windowHeight: number; windowSill: number; windowOffset: number;
  windowStyle?: string;
}) {
  const { prefix, width: w, depth: d, height: h } = config;
  const project = createBlankProject(config.name);
  const floorId = project.activeFloorId;
  const objects = project.objects;
  project.floors[0].defaultCeilingHeightMm = h;
  project.floors[0].floorToFloorHeightMm = h + 180;
  const wall = (id: string, name: string, x1: number, y1: number, x2: number, y2: number, tint = config.wall) => {
    const result = makeWall(`${prefix}-${id}`, name, x1, y1, x2, y2, 150);
    Object.assign(result, { floorId, height: h, wallMaterial: {
      materialId: `${prefix}-${id}-paint`, textureAssetId: null, materialType: "paint",
      scaleX: 2, scaleY: 2, roughness: 0.9, colorTint: tint,
    }});
    objects.push(result);
    return result;
  };
  const entry = wall("entry-wall", "Entry wall", 0, 0, w, 0);
  wall("right-wall", "Right wall", w, 0, w, d);
  wall("back-wall", "Feature wall", w, d, 0, d, config.accent ?? config.wall);
  const glazing = wall("window-wall", "Window wall", 0, d, 0, 0);
  objects.push({
    ...makeHostedOpening(`${prefix}-window`, "window", "Tall window", glazing, config.windowOffset, config.windowWidth),
    floorId, styleId: config.windowStyle, height: config.windowHeight,
    elevationMm: config.windowSill, sillHeight: config.windowSill,
  }, {
    ...makeHostedOpening(`${prefix}-door`, "door", "Entry", entry, w / 2 - 720, 900), floorId,
  }, {
    id: `${prefix}-room`, type: "room", name: config.category === "bedroom" ? "Bedroom" : "Living room",
    floorId, x: w / 2, y: d / 2, width: w, depth: d, height: h, rotation: 0, elevationMm: 0,
    visible: true, locked: false, layerId: "room-labels", floorSurfaceEnabled: true,
    roomCategory: config.category, floorMaterial: "wood", floorTextureId: config.floorTexture,
    fillColor: "#D6B98F", showArea: true,
  });
  function add(id: string, assetId: string, x: number, y: number, rotation = 0, scale = 1, elevationMm?: number, dimensions?: {width: number; depth: number}) {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing ${config.name} asset: ${assetId}`);
    const item = createFurnitureFromLibrary(asset, x, y);
    objects.push({
      ...item, id: `${prefix}-${id}`, floorId, rotation, width: dimensions?.width ?? item.width * scale,
      depth: dimensions?.depth ?? item.depth * scale, height: item.height * scale, elevationMm: elevationMm ?? item.elevationMm,
    });
  }
  return {project, add};
}

export function createGalleryLoungeProject(): ProjectData {
  const {project, add} = buildCollectionRoom({
    name: "Gallery Lounge", prefix: "gallery", width: 6060, depth: 4710, height: 2800,
    category: "living", wall: "#E6DDCF", accent: "#D5CCBF", floorTexture: "diagonal-parquet",
    windowWidth: 3520, windowHeight: 2530, windowSill: 105, windowOffset: -260, windowStyle: "window-steel-gallery",
  });
  add("rug", "washed-rug", 2970, 2390, 0, 1, 8, {width: 4880, depth: 3010});
  add("sofa", "gallery-sofa", 3710, 4110);
  add("chair-one", "ivory-barrel-chair", 1210, 2700, 73);
  add("chair-two", "ivory-barrel-chair", 1040, 1520, 57);
  add("table", "walnut-plinth-table", 3160, 2510);
  add("art", "gallery-abstract", 3750, 4597);
  add("lamp", "black-reading-lamp", 5500, 4250);
  // Planting outside the tall glazing, kept separate from the interior objects.
  add("garden-oak", "oak-trees", -2300, 3590, 0, .47);
  return project;
}

export function createLinenBedroomProject(): ProjectData {
  const {project, add} = buildCollectionRoom({
    name: "Linen & Oak Bedroom", prefix: "linen-bedroom", width: 5200, depth: 4640, height: 2680,
    category: "bedroom", wall: "#ECE1D0", accent: "#AAB0A0", floorTexture: "old-wooden-floor-03",
    windowWidth: 1850, windowHeight: 1510, windowSill: 660, windowOffset: -540, windowStyle: "window-twin-casement",
  });
  add("rug", "washed-rug", 2720, 2500, 0, 1, 8, {width: 3300, depth: 2980});
  add("bed", "oak-platform-bed", 2740, 3305);
  add("left-nightstand", "oak-nightstand", 1240, 4135);
  add("right-nightstand", "oak-nightstand", 4210, 4135);
  add("plant", "pothos-plant", 4200, 4135, 22, .49, 470);
  add("artwork", "gallery-abstract", 2740, 4529, 0, .66, 1475);
  add("curtains", "pleated-curtains", 170, 2860, 90, .92, 235);
  add("chair", "ivory-barrel-chair", 820, 2290, 67);
  add("floor-lamp", "tripod-lamp", 700, 3220);
  add("pouf", "boucle-ottoman", 3630, 1560);
  return project;
}

/** A warm, fully editable library lounge, with a separate reading corner and a clear entry path. */
export function createJuniperReadingRoomProject(): ProjectData {
  const { project, add } = buildCollectionRoom({
    name: "Juniper Reading Room", prefix: "juniper", width: 6200, depth: 4820, height: 2820,
    category: "living", wall: "#DED2BE", accent: "#516451", floorTexture: "diagonal-parquet",
    windowWidth: 2760, windowHeight: 1740, windowSill: 620, windowOffset: 160,
    windowStyle: "window-steel-gallery",
  });
  add("rug", "washed-rug", 3270, 2520, 0, 1, 8, { width: 3750, depth: 2620 });
  add("library", "juniper-library", 3200, 4500);
  add("sofa", "linen-sofa", 5350, 2650, -90, .92);
  add("reading-chair", "ember-reading-chair", 1450, 3110, 61);
  add("guest-chair", "cane-lounge-chair", 1720, 1560, 114);
  add("low-table", "walnut-plinth-table", 3310, 2580, 90, .82);
  add("floor-lamp", "black-reading-lamp", 1050, 3900, -30);
  add("pouf", "boucle-ottoman", 2300, 3480, -15, .95);
  add("framed-art", "gallery-abstract", 6070, 2590, -90, .92, 1460);
  add("tall-plant", "rhyzome-plant", 5400, 4250, 15, .94);
  add("reading-plant", "pothos-plant", 905, 1290, 12, .7);
  return project;
}
