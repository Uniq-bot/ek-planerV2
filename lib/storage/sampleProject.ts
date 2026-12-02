import { nanoid } from "nanoid";
import type {
  ElectricalObject,
  MeasurementObject,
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

export function createStarterProject(): ProjectData {
  const now = new Date().toISOString();
  const floorId = "floor-ground";

  // 8.4m x 6.8m modern 1-bedroom apartment centered cleanly near (0..8400, 0..6800)
  const wNorth = makeWall("wall-north", "North Exterior Wall", 0, 0, 8400, 0, 180);
  const wEast = makeWall("wall-east", "East Exterior Wall", 8400, 0, 8400, 6800, 180);
  const wSouth = makeWall("wall-south", "South Exterior Wall", 8400, 6800, 0, 6800, 180);
  const wWest = makeWall("wall-west", "West Exterior Wall", 0, 6800, 0, 0, 180);

  // Interior partitions
  const wBedEast = makeWall("wall-bed-east", "Bedroom Partition", 3800, 0, 3800, 3600, 130);
  const wBedSouth = makeWall("wall-bed-south", "Living Partition", 0, 3600, 3800, 3600, 130);
  const wBathWest = makeWall("wall-bath-west", "Bathroom West Wall", 5600, 0, 5600, 2900, 130);
  const wBathSouth = makeWall("wall-bath-south", "Bathroom South Wall", 5600, 2900, 8400, 2900, 130);

  const rooms: RoomObject[] = [
    {
      id: "room-bedroom",
      type: "room",
      name: "Bedroom",
      x: 1900,
      y: 1800,
      width: 3650,
      depth: 3450,
      height: 2700,
      elevationMm: 0,
      rotation: 0,
      layerId: "room-labels",
      visible: true,
      locked: false,
      roomCategory: "bedroom",
      floorMaterial: "wood",
      floorSurfaceEnabled: true,
      fillColor: "#F8FAFC",
      showArea: true,
    },
    {
      id: "room-hall",
      type: "room",
      name: "Hall",
      x: 4700,
      y: 1800,
      width: 1650,
      depth: 3450,
      height: 2700,
      elevationMm: 0,
      rotation: 0,
      layerId: "room-labels",
      visible: true,
      locked: false,
      roomCategory: "hall",
      floorMaterial: "tile",
      floorSurfaceEnabled: true,
      fillColor: "#F1F5F9",
      showArea: true,
    },
    {
      id: "room-bath",
      type: "room",
      name: "Bathroom",
      x: 7000,
      y: 1450,
      width: 2650,
      depth: 2750,
      height: 2700,
      elevationMm: 0,
      rotation: 0,
      layerId: "room-labels",
      visible: true,
      locked: false,
      roomCategory: "bathroom",
      floorMaterial: "tile",
      floorSurfaceEnabled: true,
      fillColor: "#ECFEFF",
      showArea: true,
    },
    {
      id: "room-living",
      type: "room",
      name: "Living & Kitchen",
      x: 4200,
      y: 5200,
      width: 8200,
      depth: 3000,
      height: 2700,
      elevationMm: 0,
      rotation: 0,
      layerId: "room-labels",
      visible: true,
      locked: false,
      roomCategory: "living",
      floorMaterial: "wood",
      floorSurfaceEnabled: true,
      fillColor: "#F8FAFC",
      showArea: true,
    },
  ];

  const openings: OpeningObject[] = [
    makeHostedOpening("open-entry", "door", "Main Entry Door", wNorth, 500, 900, "right-in"),
    makeHostedOpening("open-bed-door", "door", "Bedroom Door", wBedSouth, 900, 850, "left-in"),
    makeHostedOpening("open-bath-door", "door", "Bathroom Door", wBathWest, 0, 800, "right-in"),
    makeHostedOpening("open-bed-win", "window", "Bedroom Window", wNorth, -2300, 1500),
    makeHostedOpening("open-living-win1", "window", "Living Window", wSouth, 2300, 1600),
    makeHostedOpening("open-dining-win2", "window", "Dining Window", wSouth, -900, 1800),
  ];

  const dimensions: MeasurementObject[] = [
    {
      id: "dim-north",
      type: "linear-dimension",
      name: "Exterior Width",
      x: 4200,
      y: 0,
      width: 8400,
      depth: 300,
      height: 0,
      elevationMm: 0,
      rotation: 0,
      layerId: "dimensions",
      visible: true,
      locked: false,
      points: [
        { x: -4200, y: 0 },
        { x: 4200, y: 0 },
      ],
      offsetMm: -550,
      color: "#2563EB",
    },
    {
      id: "dim-west",
      type: "linear-dimension",
      name: "Exterior Depth",
      x: 0,
      y: 3400,
      width: 6800,
      depth: 300,
      height: 0,
      elevationMm: 0,
      rotation: 0,
      layerId: "dimensions",
      visible: true,
      locked: false,
      points: [
        { x: 0, y: -3400 },
        { x: 0, y: 3400 },
      ],
      offsetMm: 550,
      color: "#2563EB",
    },
  ];

  const electrical: ElectricalObject[] = [
    {
      id: "elec-living-light",
      type: "light",
      name: "Living Ceiling Light",
      x: 1900,
      y: 5250,
      width: 320,
      depth: 320,
      height: 120,
      elevationMm: 2700,
      rotation: 0,
      layerId: "electrical",
      visible: true,
      locked: false,
      variant: "ceiling-light",
      color: "#D97706",
    },
    {
      id: "elec-bed-light",
      type: "light",
      name: "Bedroom Ceiling Light",
      x: 1900,
      y: 1800,
      width: 320,
      depth: 320,
      height: 120,
      elevationMm: 2700,
      rotation: 0,
      layerId: "electrical",
      visible: true,
      locked: false,
      variant: "ceiling-light",
      color: "#D97706",
    },
  ];

  const objects: PlanObject[] = [
    ...rooms,
    wNorth,
    wEast,
    wSouth,
    wWest,
    wBedEast,
    wBedSouth,
    wBathWest,
    wBathSouth,
    ...openings,
    ...dimensions,
    ...electrical,
  ];

  return {
    id: nanoid(12),
    schemaVersion: 1,
    name: "Studio Residence — Plan 1",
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
    objects,
    settings: { ...DEFAULT_PROJECT_SETTINGS },
  };
}
