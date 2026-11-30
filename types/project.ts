import type { PlanObject } from "./objects";

export type MeasurementUnit = "mm" | "cm" | "m";

export type SaveStatus = "saved" | "saving" | "unsaved" | "error";

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  order: number;
  isDefault?: boolean;
}

export interface ProjectFloor {
  id: string;
  name: string;
  elevationMm: number;
  defaultCeilingHeightMm: number;
}

export interface RulerGuide {
  id: string;
  orientation: "horizontal" | "vertical";
  positionMm: number;
  locked: boolean;
}

export interface ProjectSettings {
  unit: MeasurementUnit;
  gridSizeMm: number;
  showGrid: boolean;
  showRulers: boolean;
  showGuides: boolean;
  showWallDimensions: boolean;
  snapEnabled: boolean;
  snapGrid: boolean;
  snapEndpoint: boolean;
  snapMidpoint: boolean;
  snapWall: boolean;
  snapIntersection: boolean;
  snapAlignment: boolean;
  snapPerpendicular: boolean;
  snapParallel: boolean;
  snapGuides: boolean;
  defaultWallThicknessMm: number;
  defaultWallHeightMm: number;
  canvasBackground: string;
}

export interface ProjectData {
  id: string;
  schemaVersion: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  activeFloorId: string;
  floors: ProjectFloor[];
  layers: Layer[];
  objects: PlanObject[];
  guides?: RulerGuide[];
  settings: ProjectSettings;
}

export const DEFAULT_LAYERS: Layer[] = [
  { id: "walls", name: "Walls", visible: true, locked: false, order: 0, isDefault: true },
  {
    id: "openings",
    name: "Doors and windows",
    visible: true,
    locked: false,
    order: 1,
    isDefault: true,
  },
  { id: "furniture", name: "Furniture", visible: true, locked: false, order: 2, isDefault: true },
  { id: "dimensions", name: "Dimensions", visible: true, locked: false, order: 3, isDefault: true },
  {
    id: "room-labels",
    name: "Room labels",
    visible: true,
    locked: false,
    order: 4,
    isDefault: true,
  },
  {
    id: "electrical",
    name: "Electrical",
    visible: true,
    locked: false,
    order: 5,
    isDefault: true,
  },
  {
    id: "landscape",
    name: "Landscape",
    visible: true,
    locked: false,
    order: 6,
    isDefault: true,
  },
];

export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  unit: "m",
  gridSizeMm: 500,
  showGrid: true,
  showRulers: true,
  showGuides: true,
  showWallDimensions: true,
  snapEnabled: true,
  snapGrid: true,
  snapEndpoint: true,
  snapMidpoint: true,
  snapWall: true,
  snapIntersection: true,
  snapAlignment: true,
  snapPerpendicular: true,
  snapParallel: true,
  snapGuides: true,
  defaultWallThicknessMm: 150,
  defaultWallHeightMm: 2700,
  canvasBackground: "#F7F7F5",
};
