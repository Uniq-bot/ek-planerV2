import { createBlankProject } from "./sampleProject";
import { syncStaircaseOpenings } from "@/lib/floors/stairOpenings";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { createFence } from "@/lib/fences/factory";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { exteriorBoxPoints } from "@/lib/geometry/exterior";
import { computeOpeningWorldPose, syncWallGeometryFields, wallGeometryFromEndpoints } from "@/lib/geometry/wall";
import type { FurnitureObject, LandscapeObject, OpeningObject, Point2D, RoomObject, StructureObject, WallObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";

type Rect = [left: number, front: number, right: number, rear: number];

const GROUND = "floor-ground";
const MEZZANINE = "floor-mezzanine";
const RISE = 3000;
const SLAB = 150;
const WALL_HEIGHT = RISE - SLAB;
const PLASTER = "#F4F0E7";
const CHARCOAL = "#393E3C";
const OAK = "#A57857";

function outline([x0, y0, x1, y1]: Rect): Point2D[] {
  return exteriorBoxPoints({ x: x0, y: y0 }, { x: x1, y: y1 });
}

/** An editable modern house. The west half of the main volume is double-height,
 * not a hidden or transparent floor. The shorter service wing has its own roof. */
export function createGardenAtriumProject(): ProjectData {
  const project = createBlankProject("Garden Atrium House");
  const objects = project.objects;
  Object.assign(project.floors[0], {
    floorToFloorHeightMm: RISE, slabThicknessMm: SLAB, defaultCeilingHeightMm: WALL_HEIGHT,
  });
  project.floors.push({
    ...project.floors[0], id: MEZZANINE, name: "Mezzanine",
    elevationMm: RISE, parentFloorId: GROUND,
  });
  project.settings = {
    ...project.settings, defaultWallHeightMm: WALL_HEIGHT, defaultWallThicknessMm: 200,
    showWallDimensions: false,
    sunStudy: { latitude: 27.7172, longitude: 85.324, utcOffsetHours: 5.75, date: "2026-10-12", time: "14:00", northRotationDeg: 0 },
  };

  const wall = (id: string, name: string, floorId: string, x0: number, y0: number, x1: number, y1: number, color = PLASTER, depth = 200) => {
    const object = syncWallGeometryFields({
      ...wallGeometryFromEndpoints({ x: x0, y: y0 }, { x: x1, y: y1 }),
      id, name, floorId, type: "wall", layerId: "walls", visible: true, locked: false,
      height: WALL_HEIGHT, elevationMm: 0, depth, material: "concrete", color,
      wallMaterial: { materialId: `${id}-finish`, materialType: "paint", textureAssetId: null,
        colorTint: color, scaleX: 2, scaleY: 2, roughness: 0.83 },
    });
    objects.push(object);
    return object;
  };
  const opening = (id: string, name: string, host: WallObject, type: OpeningObject["type"],
    offset: number, width: number, height: number, sillHeight: number, styleId?: string) => {
    const pose = computeOpeningWorldPose(host, offset, width);
    objects.push({
      id, name, floorId: host.floorId, type, layerId: "openings", visible: true, locked: false,
      x: pose.x, y: pose.y, rotation: pose.rotation, width, height, depth: host.depth,
      elevationMm: sillHeight, hostWallId: host.id, offsetFromWallCenter: pose.clampedOffset,
      sillHeight, doorSwing: "left-in", styleId,
    } satisfies OpeningObject);
  };
  const groundFront = wall("atrium-front", "Garden-facing wall", GROUND, 3200, 0, 11200, 0);
  const groundEast = wall("atrium-east", "East garden wall", GROUND, 11200, 0, 11200, 7600);
  wall("atrium-rear", "Rear living wall", GROUND, 11200, 7600, 3200, 7600);
  const divider = wall("wing-divider", "Kitchen and lounge divider", GROUND, 3200, 7600, 3200, 0);
  const wingFront = wall("wing-front", "Charcoal entry wing", GROUND, 0, 0, 3200, 0, CHARCOAL);
  const wingWest = wall("wing-west", "West garden wall", GROUND, 0, 7600, 0, 0, CHARCOAL);
  wall("wing-rear", "Utility wing rear wall", GROUND, 3200, 7600, 0, 7600, CHARCOAL);
  const bathWall = wall("bath-divider", "Bathroom partition", GROUND, 0, 5250, 3200, 5250, PLASTER, 120);

  opening("garden-sliders", "Garden sliding doors", groundFront, "sliding-door", -1990, 3400, 2470, 0, "door-sliding-black-frame");
  opening("garden-window", "Living room picture glazing", groundFront, "window", 1960, 3490, 2470, 110, "window-steel-gallery");
  opening("east-window", "Corner glazing", groundEast, "window", -1850, 3050, 2410, 140, "window-steel-gallery");
  opening("front-entry", "Glazed front entry", wingFront, "door", 120, 1500, 2240, 0, "door-glazed-black-double");
  opening("kitchen-pass", "Kitchen opening", divider, "opening", 1700, 1350, 2270, 0);
  opening("bath-door", "Bathroom door", bathWall, "door", 200, 820, 2100, 0);
  opening("kitchen-window", "West picture window", wingWest, "window", 1400, 1770, 1210, 1050, "window-steel-single");

  const upperFront = wall("clerestory-front", "Double-height front glazing", MEZZANINE, 3200, 0, 11200, 0);
  const upperEast = wall("upper-east", "Mezzanine east wall", MEZZANINE, 11200, 0, 11200, 7600, CHARCOAL);
  wall("upper-rear", "Mezzanine rear wall", MEZZANINE, 11200, 7600, 3200, 7600);
  const upperWest = wall("atrium-upper-west", "Tall west atrium wall", MEZZANINE, 3200, 7600, 3200, 0);
  opening("clerestory-west", "Atrium upper window", upperFront, "window", -1980, 3420, 2270, 225, "window-steel-gallery");
  opening("clerestory-east", "Mezzanine upper window", upperFront, "window", 1960, 3480, 2270, 225, "window-steel-gallery");
  opening("mezzanine-east-light", "Mezzanine side window", upperEast, "window", 1920, 2300, 1550, 760, "window-steel-gallery");
  opening("atrium-west-light", "High garden light", upperWest, "window", -100, 2900, 1380, 1050, "window-steel-gallery");

  const room = (id: string, name: string, floorId: string, [x0, y0, x1, y1]: Rect, roomCategory: RoomObject["roomCategory"], tile = false) => {
    objects.push({
      id, name, floorId, type: "room", layerId: "room-labels", visible: true, locked: false,
      x: (x0 + x1) / 2, y: (y0 + y1) / 2, width: x1 - x0, depth: y1 - y0,
      height: WALL_HEIGHT, elevationMm: 0, rotation: 0, floorSurfaceEnabled: true, roomCategory,
      floorMaterial: tile ? "tile" : "wood", floorTextureId: tile ? "floor-tiles-02" : "old-wooden-floor-03",
      fillColor: tile ? "#E7E5DF" : "#D7B493", showArea: true,
    } satisfies RoomObject);
  };
  room("living-floor", "Double-height garden lounge", GROUND, [3200, 0, 11200, 7600], "living");
  room("kitchen-floor", "Kitchen and entry", GROUND, [0, 0, 3200, 5250], "kitchen", true);
  room("bath-floor", "Bathroom and utility", GROUND, [0, 5250, 3200, 7600], "bathroom", true);
  room("mezzanine-floor", "Mezzanine loft", MEZZANINE, [7200, 100, 11100, 7500], "bedroom");

  // Roof elevation is the TOP of the assembly, not the wall/roof junction.
  const roof = (id: string, name: string, floorId: string, area: Rect, wallTop: number, thickness: number, undersideColor: string) => {
    const result = createExteriorObject("roof", outline(area), floorId);
    if (result.type !== "roof") throw new Error("Invalid roof");
    objects.push({
      ...result, id, name, roofStyle: "flat-concrete", pitchDeg: 0, height: thickness, elevationMm: wallTop + thickness,
      autoElevation: false, overhangMm: 0, color: "#4B514E", edgeColor: "#303433", undersideColor, finish: "concrete",
    });
  };
  roof("roof-high", "Atrium flat roof", MEZZANINE, [2730, -760, 11700, 8110], WALL_HEIGHT, 220, PLASTER);
  roof("roof-wing", "Low wing flat roof", GROUND, [-550, -760, 3200, 8110], WALL_HEIGHT, 200, PLASTER);
  roof("roof-entry-canopy", "Warm timber garden canopy", GROUND, [3200, -1700, 11420, 0], WALL_HEIGHT, 200, OAK);

  const stair: StructureObject = {
    id: "oak-stair", name: "Oak stairs to mezzanine", type: "stairs", floorId: GROUND,
    x: 9940, y: 3370, width: 4300, depth: 1050, height: RISE, rotation: 90, elevationMm: 0,
    layerId: "walls", visible: true, locked: false, material: "wood",
    fromFloorId: GROUND, toFloorId: MEZZANINE, stairShape: "straight", stepCount: 17, stepDepthMm: 4300 / 17,
    openingAuto: true, openingClearanceMm: 60, manualPositionOverride: true,
    leftRailingEnabled: true, rightRailingEnabled: true, railingStyle: "glass", railingMaterial: "black-steel",
    railingColor: "#3C433E",
  };
  objects.push(stair, {
    ...createFence("glass-railing", [{ x: 7225, y: 130 }, { x: 7225, y: 7470 }], MEZZANINE),
    id: "mezzanine-glass", name: "Glass rail overlooking the atrium", color: CHARCOAL,
  });

  const furnishing = (id: string, assetId: string, floorId: string, x: number, y: number, overrides: Partial<FurnitureObject> = {}) => {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing required atrium asset: ${assetId}`);
    objects.push({ ...createFurnitureFromLibrary(asset, x, y), id, floorId, ...overrides });
  };
  const simpleFurniture = (id: string, name: string, type: FurnitureObject["type"], x: number, y: number, width: number, depth: number, height: number, color: string, rotation = 0) => {
    objects.push({ id, name, type, floorId: GROUND, layerId: "furniture", visible: true, locked: false, x, y,
      width, depth, height, color, rotation, elevationMm: 0, shape: "rectangle", material: type === "sofa" ? "fabric" : "wood" });
  };
  simpleFurniture("lounge-sofa", "Cream lounge sofa", "sofa", 5530, 4095, 2440, 890, 810, "#E9DFD1", 180);
  simpleFurniture("lounge-window-sofa", "Window sofa", "sofa", 4260, 2130, 2050, 870, 780, "#E8DDD0", 90);
  simpleFurniture("lounge-coffee", "Walnut coffee table", "table", 5810, 2910, 1220, 670, 390, "#765640");
  simpleFurniture("kitchen-units", "White oak kitchen", "kitchen", 1040, 4490, 1950, 720, 920, "#BA9472");
  furnishing("dining-table", "table", GROUND, 6200, 5820, { width: 1500, depth: 850 });
  furnishing("loft-bed", "bed", MEZZANINE, 9170, 6430, { width: 1550, depth: 1990, rotation: 90 });
  furnishing("loft-chair", "sofa-single", MEZZANINE, 8090, 900, { rotation: 90 });
  furnishing("loft-side-table", "foyer-table", MEZZANINE, 8190, 1660, { width: 480, depth: 420 });

  furnishing("atrium-light-a", "twin-led-tube", GROUND, 5340, 2500, { elevationMm: 5700 });
  furnishing("atrium-light-b", "twin-led-tube", GROUND, 5340, 4480, { elevationMm: 5700 });
  furnishing("kitchen-light", "compact-led-tube", GROUND, 1510, 3550, { elevationMm: 2800 });
  furnishing("stair-light", "diffused-led-tube", GROUND, 9500, 3720, { elevationMm: 5730, rotation: 90 });
  furnishing("loft-light", "compact-led-tube", MEZZANINE, 9300, 6350, { elevationMm: 2800 });
  furnishing("canopy-light-a", "compact-led-tube", GROUND, 4790, -970, { elevationMm: 2800 });
  furnishing("canopy-light-b", "compact-led-tube", GROUND, 8470, -970, { elevationMm: 2800 });

  const terrain = (id: string, name: string, area: Rect, color: string, elevationMm: number, height: number, floorTextureId?: string) => {
    const result = createExteriorObject("terrace", outline(area), GROUND);
    if (result.type !== "terrace") throw new Error("Invalid garden surface");
    objects.push({ ...result, id, name, layerId: "landscape", surfaceType: "terrace", railingStyle: "none",
      color, floorTextureId, elevationMm, height });
  };
  terrain("site-lawn", "Garden and lawn", [-2600, -5850, 14300, 10300], "#758B50", -180, 80);
  terrain("site-patio", "Stone terrace", [200, -2000, 11950, -15], "#D8D1C4", -20, 160);
  terrain("site-step-top", "Terrace step", [1730, -2310, 11950, -1990], "#BEBBB0", -75, 100);
  terrain("site-step-bottom", "Lower garden step", [1580, -2580, 11950, -2300], "#B4B4A8", -125, 60);
  terrain("site-walk", "Concrete entry walk", [400, -5830, 3040, -2575], "#CCC8BE", -145, 45);
  terrain("site-bed", "Front planting bed", [3670, -4650, 11100, -2840], "#645344", -150, 42);
  terrain("site-east-bed", "Side planting bed", [12000, -2500, 13800, 7800], "#645344", -150, 42);
  const plant = (id: string, name: string, type: LandscapeObject["type"], x: number, y: number,
    width: number, height: number, color: string, elevationMm = -150) => {
    objects.push({ id, name, type, floorId: GROUND, x, y, width, depth: width, height, elevationMm, color,
      shape: "circle", rotation: 0, layerId: "landscape", visible: true, locked: false });
  };
  plant("garden-maple", "Garden maple", "tree", 11940, -4470, 1850, 3200, "#789843", -180);
  plant("garden-birch", "Side garden birch", "tree", 13000, 4750, 2100, 4350, "#8CA24B");
  plant("garden-screen", "Rear shade tree", "tree", -1280, 8540, 2300, 4400, "#547846", -180);
  [4050, 4950, 5850, 6750, 7650, 8550, 9450, 10350].forEach((x, i) => {
    plant(`garden-front-shrub-${i}`, "Front garden shrub", "plant", x, -3510 - 280 * (i % 2),
      690 + (i % 3) * 110, 580 + (i % 3) * 145, ["#6D874A", "#9AA567", "#587249"][i % 3]);
  });
  [100, 1350, 2600, 5700, 7000].forEach((y, i) => {
    plant(`garden-side-shrub-${i}`, "Side garden shrub", "plant", 12900, y, 780, 870, "#60794B");
  });
  project.objects = syncStaircaseOpenings(objects, project.floors, GROUND);
  return project;
}
