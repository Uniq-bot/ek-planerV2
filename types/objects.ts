export interface Point2D {
  x: number;
  y: number;
}

export type ObjectType =
  | "wall"
  | "room"
  | "rectangle"
  | "line"
  | "column"
  | "beam"
  | "stairs"
  | "door"
  | "window"
  | "sliding-door"
  | "opening"
  | "sofa"
  | "bed"
  | "chair"
  | "table"
  | "wardrobe"
  | "kitchen"
  | "linear-dimension"
  | "aligned-dimension"
  | "area-measurement"
  | "perimeter-measurement"
  | "tree"
  | "plant"
  | "outdoor-furniture"
  | "path"
  | "light"
  | "switch"
  | "outlet"
  | "electrical-symbol"
  | "text";

export type WallMaterial =
  | "concrete"
  | "brick"
  | "drywall"
  | "wood"
  | "stone"
  | "glass";

export type DoorSwingDirection =
  | "left-in"
  | "left-out"
  | "right-in"
  | "right-out";

export type FurnitureShape = "rectangle" | "rounded" | "circle" | "l-shape";

// High‑level categories for the furniture library
export type FurnitureCategory =
  | "living"
  | "bedroom"
  | "kitchen"
  | "bathroom"
  | "dining"
  | "office"
  | "outdoor"
  | "storage"
  | "custom";

export type RoomCategory =
  | "living"
  | "bedroom"
  | "kitchen"
  | "bathroom"
  | "dining"
  | "hall"
  | "office"
  | "custom";

export type ElectricalVariant =
  | "ceiling-light"
  | "recessed-light"
  | "wall-sconce"
  | "single-switch"
  | "double-switch"
  | "duplex-outlet"
  | "gfci-outlet"
  | "distribution-panel"
  | "data-jack";

export interface BasePlanObject {
  id: string;
  type: ObjectType;
  name: string;
  /** World X coordinate in mm (center of object or anchor point) */
  x: number;
  /** World Y coordinate in mm (center of object or anchor point) */
  y: number;
  /** Primary X extent in mm (e.g., wall length, door width, furniture width) */
  width: number;
  /** Vertical dimension in mm retained in project data */
  height: number;
  /** 2D Y footprint in mm (e.g., wall thickness, furniture depth, room depth) */
  depth: number;
  /** Elevation from floor level in mm retained in project data */
  elevationMm: number;
  /** Clockwise rotation in degrees around (x, y) */
  rotation: number;
  layerId: string;
  visible: boolean;
  locked: boolean;
  floorId?: string;
  groupId?: string;
  flippedX?: boolean;
  flippedY?: boolean;
}

export interface WallObject extends BasePlanObject {
  type: "wall";
  material: WallMaterial;
  color?: string;
  /** Start endpoint in mm, kept in sync with x, y, width, and rotation */
  startPoint?: Point2D;
  /** End endpoint in mm, kept in sync with x, y, width, and rotation */
  endPoint?: Point2D;
}

export interface RoomObject extends BasePlanObject {
  type: "room";
  roomCategory: RoomCategory;
  floorMaterial: "wood" | "tile" | "carpet" | "concrete" | "marble";
  fillColor: string;
  showArea: boolean;
}

export interface StructureObject extends BasePlanObject {
  type: "rectangle" | "line" | "column" | "beam" | "stairs";
  material: WallMaterial | "steel";
  columnShape?: "square" | "round";
  stepCount?: number;
  stairDirection?: "up" | "down";
  strokeColor?: string;
  fillColor?: string;
}

export interface OpeningObject extends BasePlanObject {
  type: "door" | "window" | "sliding-door" | "opening";
  hostWallId: string | null;
  /** Signed distance along host wall centerline relative to host wall midpoint (mm) */
  offsetFromWallCenter: number;
  sillHeight: number;
  doorSwing: DoorSwingDirection;
}

export interface FurnitureObject extends BasePlanObject {
  type: "sofa" | "bed" | "chair" | "table" | "wardrobe" | "kitchen";
  shape: FurnitureShape;
  material: "fabric" | "leather" | "wood" | "metal" | "laminate";
  color: string;
  /** High‑level category for library grouping */
  category?: FurnitureCategory;
  /** Optional sub‑category */
  subcategory?: string;
  /** Anchor point for placement (e.g., "center", "bottom-left") */
  anchorPoint?: "center" | "bottom-left" | "bottom-right" | "top-left" | "top-right";
  /** Custom user‑defined properties */
  customProperties?: Record<string, unknown>;
  /** Timestamps for creation / last modification */
  createdAt?: string; // ISO timestamp
  modifiedAt?: string; // ISO timestamp
}

export interface MeasurementAttachmentRef {
  objectId: string;
  anchor: "start" | "end" | "center";
  pointIndex: number;
}

export interface MeasurementObject extends BasePlanObject {
  type:
    | "linear-dimension"
    | "aligned-dimension"
    | "area-measurement"
    | "perimeter-measurement";
  /** Local points relative to (x, y) in mm */
  points: Point2D[];
  offsetMm: number;
  color: string;
  customLabel?: string;
  attachedRefs?: MeasurementAttachmentRef[];
}

export interface LandscapeObject extends BasePlanObject {
  type: "tree" | "plant" | "outdoor-furniture" | "path";
  shape: "circle" | "rectangle";
  points?: Point2D[];
  color: string;
}

export interface ElectricalObject extends BasePlanObject {
  type: "light" | "switch" | "outlet" | "electrical-symbol";
  variant: ElectricalVariant;
  circuitLabel?: string;
  color: string;
}

export interface TextObject extends BasePlanObject {
  type: "text";
  text: string;
  fontSizeMm: number;
  color: string;
  backgroundColor?: string;
}

export type PlanObject =
  | WallObject
  | RoomObject
  | StructureObject
  | OpeningObject
  | FurnitureObject
  | MeasurementObject
  | LandscapeObject
  | ElectricalObject
  | TextObject;

export function isWallObject(obj: PlanObject): obj is WallObject {
  return obj.type === "wall";
}

export function isRoomObject(obj: PlanObject): obj is RoomObject {
  return obj.type === "room";
}

export function isOpeningObject(obj: PlanObject): obj is OpeningObject {
  return (
    obj.type === "door" ||
    obj.type === "window" ||
    obj.type === "sliding-door" ||
    obj.type === "opening"
  );
}

export function isFurnitureObject(obj: PlanObject): obj is FurnitureObject {
  return (
    obj.type === "sofa" ||
    obj.type === "bed" ||
    obj.type === "chair" ||
    obj.type === "table" ||
    obj.type === "wardrobe" ||
    obj.type === "kitchen"
  );
}

export function isMeasurementObject(obj: PlanObject): obj is MeasurementObject {
  return (
    obj.type === "linear-dimension" ||
    obj.type === "aligned-dimension" ||
    obj.type === "area-measurement" ||
    obj.type === "perimeter-measurement"
  );
}

export function isStructureObject(obj: PlanObject): obj is StructureObject {
  return (
    obj.type === "rectangle" ||
    obj.type === "line" ||
    obj.type === "column" ||
    obj.type === "beam" ||
    obj.type === "stairs"
  );
}

export function isLandscapeObject(obj: PlanObject): obj is LandscapeObject {
  return (
    obj.type === "tree" ||
    obj.type === "plant" ||
    obj.type === "outdoor-furniture" ||
    obj.type === "path"
  );
}

export function isElectricalObject(obj: PlanObject): obj is ElectricalObject {
  return (
    obj.type === "light" ||
    obj.type === "switch" ||
    obj.type === "outlet" ||
    obj.type === "electrical-symbol"
  );
}

export function isTextObject(obj: PlanObject): obj is TextObject {
  return obj.type === "text";
}
