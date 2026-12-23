export interface Point2D {
  x: number;
  y: number;
}

export type ObjectType =
  | "wall"
  | "room"
  | "plot"
  | "terrace"
  | "roof"
  | "fence"
  | "rectangle"
  | "line"
  | "column"
  | "beam"
  | "stairs"
  | "door"
  | "window"
  | "sliding-door"
  | "opening"
  | "floor-opening"
  | "sofa"
  | "bed"
  | "chair"
  | "table"
  | "wardrobe"
  | "kitchen"
  | "lamp"
  | "decor"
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

export type WallMaterialType =
  | "paint"
  | "concrete"
  | "brick"
  | "stone"
  | "wood"
  | "wallpaper"
  | "tiles"
  | "other";

export interface WallMaterialAssignment {
  /** Identifies this material assignment independently from the wall geometry. */
  materialId: string;
  /** Stable texture asset ID from the generated wall texture manifest, or null for no texture. */
  textureAssetId: string | null;
  /** Physical width and height, in metres, represented by one texture repeat. */
  scaleX: number;
  scaleY: number;
  roughness: number;
  materialType: WallMaterialType;
  colorTint?: string;
}

export type DoorSwingDirection =
  | "left-in"
  | "left-out"
  | "right-in"
  | "right-out";

export type StairShape =
  | "straight"
  | "open-riser"
  | "l-shaped"
  | "u-shaped"
  | "spiral"
  | "helical"
  | "floating"
  | "ladder"
  | "straight-landings"
  | "elevator";

export type StairRailingStyle = "glass" | "vertical-metal" | "horizontal-bars" | "cable" | "solid" | "wood-balusters";
export type StairRailingMaterial = "stainless" | "black-steel" | "wood" | "glass" | "concrete";
export type StairWallAlignmentMode = "auto" | "left" | "right" | "center";
export type StairOpeningShape = "circle" | "square";

export interface StairDesignValues {
  stairShape: StairShape;
  stepCount: number;
  stepDepthMm: number;
  landingCount: number;
  widthMm: number;
  depthMm: number;
  fromFloorId: string;
  toFloorId: string;
  spiralOuterRadiusMm?: number;
  spiralInnerRadiusMm?: number;
  spiralTurns?: number;
  clockwise?: boolean;
  treadThicknessMm?: number;
  centralPoleEnabled?: boolean;
  centralPoleRadiusMm?: number;
  centralPoleMaterial?: "steel" | "concrete" | "wood";
  outerRailingEnabled?: boolean;
  leftRailingEnabled?: boolean;
  rightRailingEnabled?: boolean;
  innerRailingEnabled?: boolean;
  railingStyle?: StairRailingStyle;
  railingMaterial?: StairRailingMaterial;
  railingColor?: string;
  glassOpacity?: number;
  railingHeightMm?: number;
  balusterSpacingMm?: number;
  handrailThicknessMm?: number;
  openingAuto?: boolean;
  openingClearanceMm?: number;
  /** Plan shape for the spiral stair opening. */
  stairOpeningShape?: StairOpeningShape;
  /** Apply wall snapping while placing this stair. */
  wallAlignmentAuto?: boolean;
  manualPositionOverride?: boolean;
  /** Side of the stair's travel direction used for the wall offset. */
  wallAlignmentMode?: StairWallAlignmentMode;
  wallAlignmentWallId?: string;
  wallAlignmentWallName?: string;
  wallAlignmentSide?: "left" | "right";
  wallSnapDistanceMm?: number;
  wallClearanceMm?: number;
  /** Extra vertical clearance used when checking stairs against ceiling slabs. */
  headroomClearanceMm?: number;
  /** Manual plan adjustment applied to the linked opening, in stair-local mm. */
  openingOffsetXmm?: number;
  openingOffsetYmm?: number;
  openingRotationDeg?: number;
  rotationDeg?: number;
}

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
  | "lighting"
  | "other"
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

export const ELECTRICAL_VARIANTS = ["ceiling-light","recessed-light","pendant-light","linear-light","wall-sconce","ceiling-fan","exhaust-fan","split-ac","single-switch","double-switch","dimmer-switch","smart-switch","duplex-outlet","gfci-outlet","usb-outlet","weatherproof-outlet","smoke-alarm","co-alarm","doorbell","security-camera","distribution-panel","data-jack"] as const;
export type ElectricalVariant = typeof ELECTRICAL_VARIANTS[number];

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
  /** Optional for compatibility with projects saved before wall textures were added. */
  wallMaterial?: WallMaterialAssignment;
  color?: string;
  /** Preserve intentionally offset ends instead of virtually joining nearby walls. */
  preciseWallEnds?: boolean;
  /** Midpoint offset perpendicular to the wall chord (positive local Y). */
  arcSagittaMm?: number;
  /** Start endpoint in mm, kept in sync with x, y, width, and rotation */
  startPoint?: Point2D;
  /** End endpoint in mm, kept in sync with x, y, width, and rotation */
  endPoint?: Point2D;
}

export interface RoomObject extends BasePlanObject {
  briefRoomId?: string;
  type: "room";
  roomCategory: RoomCategory;
  floorMaterial: "wood" | "tile" | "carpet" | "concrete" | "marble";
  /** Adds an explicit 3D floor surface for this room; room outlines do not create slabs by default. */
  floorSurfaceEnabled?: boolean;
  /** Marks a standalone floor surface drawn with the floor tools. */
  manualFloor?: boolean;
  /** Parent floor or wall-loop id. This surface is a finish region cut from that floor. */
  floorRegionParentId?: string;
  /** Polygon vertices relative to the room center, in millimetres. */
  polygonPoints?: Point2D[];
  /** Editable floor corners and arc offsets; polygonPoints stores the sampled surface. */
  floorCurve?: { vertices: Point2D[]; edgeSagittasMm: number[] };
  /** Selected texture from the floor texture catalog. */
  floorTextureId?: string;
  fillColor: string;
  showArea: boolean;
}

export type RoofStyle = "hip" | "gable" | "shed" | "flat-concrete" | "timber-deck" | "metal-sheet" | "pergola";
export type RoofFinish = "tiles" | "metal" | "concrete" | "timber";

export interface ExteriorOutlineObject extends BasePlanObject {
  /** Local outline as fractions of width/depth, centered around (0, 0). Resizing preserves the outline. */
  outline: Point2D[];
}

/** A closed 2D boundary. All sides share a single proportional resize. */
export interface PlotObject extends ExteriorOutlineObject {
  type: "plot";
}

export const FENCE_STYLES = ["wire-mesh", "ranch", "chain-link", "gabion", "wood-privacy", "picket", "horizontal-slats", "wpc", "security", "pedestrian-gate", "driveway-gate", "glass-railing"] as const;
export type FenceStyle = typeof FENCE_STYLES[number];

export interface FenceObject extends BasePlanObject {
  type: "fence";
  fenceStyle: FenceStyle;
  /** Normalized path coordinates, scaled by width/depth before rotation. */
  path: Point2D[];
  closed: boolean;
  postSpacingMm: number;
  thicknessMm: number;
  color: string;
  gateOpenAngle: number;
}

export interface TerraceObject extends ExteriorOutlineObject {
  type: "terrace";
  surfaceType: "auto" | "terrace" | "balcony" | "slab";
  floorTextureId?: string;
  color: string;
  railingStyle: "none" | "glass" | "vertical-metal" | "horizontal-bars" | "wood" | "solid";
  railingHeightMm: number;
  railingColor: string;
  /** One toggle per outline edge, in drawing order. */
  railingEdges: boolean[];
}

export interface RoofObject extends ExteriorOutlineObject {
  type: "roof";
  roofStyle: RoofStyle;
  /** Local ridge direction for gables; omitted preserves the automatic longer-axis choice. */
  ridgeAxis?: "x" | "y";
  /** Optional dormer opening, stored in the same normalized frame as the roof outline. */
  cutout?: Point2D[];
  pitchDeg: number;
  overhangMm: number;
  /** Uses supporting walls along the roof outline, or the host level's ceiling height. */
  autoElevation: boolean;
  color: string;
  edgeColor: string;
  undersideColor?: string;
  finish: RoofFinish;
}

export function isSlabObject(obj: PlanObject): obj is TerraceObject & { surfaceType: "slab" } {
  return obj.type === "terrace" && obj.surfaceType === "slab";
}

export function isExteriorObject(obj: PlanObject): obj is TerraceObject | RoofObject {
  return obj.type === "terrace" || obj.type === "roof";
}

export interface StructureObject extends BasePlanObject {
  /** A surrounding building volume used for site and shadow context. */
  siteContext?: boolean;
  type: "rectangle" | "line" | "column" | "beam" | "stairs";
  material: WallMaterial | "steel";
  columnShape?: "square" | "round";
  columnFinish?: WallMaterialAssignment;
  stepCount?: number;
  stairDirection?: "up" | "down";
  stairShape?: StairShape;
  stepDepthMm?: number;
  fromFloorId?: string;
  toFloorId?: string;
  landingCount?: number;
  stairFinish?: WallMaterialAssignment;
  spiralOuterRadiusMm?: number;
  spiralInnerRadiusMm?: number;
  spiralTurns?: number;
  clockwise?: boolean;
  treadThicknessMm?: number;
  centralPoleEnabled?: boolean;
  centralPoleRadiusMm?: number;
  centralPoleMaterial?: "steel" | "concrete" | "wood";
  outerRailingEnabled?: boolean;
  leftRailingEnabled?: boolean;
  rightRailingEnabled?: boolean;
  innerRailingEnabled?: boolean;
  railingStyle?: StairRailingStyle;
  railingMaterial?: StairRailingMaterial;
  railingColor?: string;
  glassOpacity?: number;
  railingHeightMm?: number;
  balusterSpacingMm?: number;
  handrailThicknessMm?: number;
  openingAuto?: boolean;
  openingClearanceMm?: number;
  stairOpeningShape?: StairOpeningShape;
  wallAlignmentAuto?: boolean;
  manualPositionOverride?: boolean;
  wallAlignmentMode?: StairWallAlignmentMode;
  wallAlignmentWallId?: string;
  wallAlignmentWallName?: string;
  wallAlignmentSide?: "left" | "right";
  wallSnapDistanceMm?: number;
  wallClearanceMm?: number;
  headroomClearanceMm?: number;
  openingOffsetXmm?: number;
  openingOffsetYmm?: number;
  openingRotationDeg?: number;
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
  styleId?: string;
  frameColor?: string;
  /** Baked reflection on the local +Z side of rectangular glazing. */
  reflectionDataUrl?: string;
}

export type FloorOpeningType =
  | "staircase"
  | "elevator-shaft"
  | "general"
  | "service-ventilation";

export interface FloorOpeningObject extends BasePlanObject {
  type: "floor-opening";
  openingType: FloorOpeningType;
  shape: "rectangle" | "polygon";
  /** Polygon vertices relative to the opening center, in millimetres. */
  polygonPoints?: Point2D[];
  associatedElementId?: string;
  linkedStaircaseId?: string;
  clearanceMm?: number;
  /** Generated stair clearance that cuts a room ceiling rather than a floor slab. */
  surface?: "floor" | "ceiling";
}

export interface FurnitureObject extends BasePlanObject {
  type: "sofa" | "bed" | "chair" | "table" | "wardrobe" | "kitchen" | "lamp" | "decor";
  /** Stable key linking this instance to its GLTF/GLB library asset. */
  assetId?: string;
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

export interface BoardCircuit {
  name: string;
  pointIds: string[];
}

export interface ElectricalObject extends BasePlanObject {
  type: "light" | "switch" | "outlet" | "electrical-symbol";
  variant: ElectricalVariant;
  circuitLabel?: string;
  /** Same-floor fixture IDs controlled by a switch (not wire routes). */
  linkedLightIds?: string[];
  /** Logical circuit groups for distribution boards, not physical wiring. */
  boardCircuits?: BoardCircuit[];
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
  | PlotObject
  | FenceObject
  | WallObject
  | RoomObject
  | TerraceObject
  | RoofObject
  | StructureObject
  | OpeningObject
  | FloorOpeningObject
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

export function isFloorOpeningObject(obj: PlanObject): obj is FloorOpeningObject {
  return obj.type === "floor-opening";
}

export function isFurnitureObject(obj: PlanObject): obj is FurnitureObject {
  return (
    obj.type === "sofa" ||
    obj.type === "bed" ||
    obj.type === "chair" ||
    obj.type === "table" ||
    obj.type === "wardrobe" ||
    obj.type === "kitchen" ||
    obj.type === "lamp" ||
    obj.type === "decor"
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
