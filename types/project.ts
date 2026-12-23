import type { PlanObject, Point2D, WallMaterialAssignment } from "./objects";

export const MEASUREMENT_UNITS = ["mm", "cm", "m", "ft", "in"] as const;
export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];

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
  /** Vertical distance from this floor's datum to its next floor. */
  floorToFloorHeightMm: number;
  defaultCeilingHeightMm: number;
  slabThicknessMm: number;
  /** Legacy field retained for older project files; ceiling finishes add no thickness. */
  ceilingThicknessMm: number;
  /** Material on the underside of the next storey’s slab. */
  ceilingTextureId?: string;
  /** Uniform inset in millimetres from the room or wall-loop slab perimeter. */
  slabInsetMm: number;
  /** Floor immediately below this one, used to keep elevations stacked. */
  parentFloorId?: string;
  /** Optional source floor whose room/wall footprint drives a slab-only level. */
  slabSourceFloorId?: string;
  /** Opt in to generating slabs from enclosed walls on this storey. */
  autoWallLoopFloors?: boolean;
}

/** Wall detection always runs, but creating a surface requires an explicit opt-in. */
export function usesAutomaticFloors(floor: ProjectFloor | undefined): boolean {
  return floor?.autoWallLoopFloors === true;
}

/** New floor datums align with the default wall top. */
export const DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM = 2700;
export const DEFAULT_FLOOR_SLAB_THICKNESS_MM = 150;
export const DEFAULT_CEILING_THICKNESS_MM = 120;
export const DEFAULT_SLAB_INSET_MM = 0;

export interface RulerGuide {
  id: string;
  orientation: "horizontal" | "vertical";
  positionMm: number;
  locked: boolean;
}

export const MIN_REFERENCE_WIDTH_MM = 100;
export const MAX_REFERENCE_WIDTH_MM = 100_000;
export const MAX_PLOT_CORNERS = 256;
export const PLOT_AREA_UNITS = ["ft²", "m²", "aana"] as const;
export type PlotAreaUnit = (typeof PLOT_AREA_UNITS)[number];

export interface LandArea {
  ropani: number;
  aana: number;
  paisa: number;
  daam: number;
}

export interface ReferencePlot {
  area: LandArea;
  /** Display unit for the total. The area itself stays in the original land units. */
  areaUnit?: PlotAreaUnit;
  /** Ordered corners as fractions of the image width and height. */
  boundary: Point2D[];
}

export interface PlanReferenceImage {
  /** Compressed, embedded image so projects remain portable in JSON exports. */
  dataUrl: string;
  x: number;
  y: number;
  widthMm: number;
  /** Image pixel width divided by pixel height, retained for proportional scaling. */
  aspectRatio: number;
  plot?: ReferencePlot;
  /** No known real-world length or area has been supplied yet. */
  estimated?: boolean;
  opacity: number;
  visible: boolean;
}

export interface SunStudySettings {
  latitude: number;
  longitude: number;
  utcOffsetHours: number;
  date: string;
  time: string;
  northRotationDeg: number;
}

export interface DesignBrief {
  needs: string;
  site: string;
  interiors: string;
  rooms: { id: string; name: string; area: number; near: string }[];
}

export interface ProjectSettings {
  designBrief?: DesignBrief;
  sunStudy?: SunStudySettings;
  unit: MeasurementUnit;
  gridSizeMm: number;
  showGrid: boolean;
  showRulers: boolean;
  showGuides: boolean;
  showWallDimensions: boolean;
  showFloorTextures?: boolean;
  showRoomNames?: boolean;
  showRoomAreas?: boolean;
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
  defaultWallMaterial: WallMaterialAssignment;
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
  referenceImage?: PlanReferenceImage;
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
  showWallDimensions: false,
  showFloorTextures: false,
  showRoomNames: false,
  showRoomAreas: false,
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
  defaultWallMaterial: {
    materialId: "wall-material-default",
    textureAssetId: null,
    scaleX: 2,
    scaleY: 2,
    roughness: 0.9,
    materialType: "concrete",
  },
  canvasBackground: "#F7F7F5",
};
