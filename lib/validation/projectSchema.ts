import { z } from "zod";

const Point2DSchema = z.object({
  x: z.number(),
  y: z.number(),
});

const LayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  visible: z.boolean(),
  locked: z.boolean(),
  order: z.number(),
  isDefault: z.boolean().optional(),
});

const ProjectFloorSchema = z.object({
  id: z.string(),
  name: z.string(),
  elevationMm: z.number(),
  defaultCeilingHeightMm: z.number(),
});

const RulerGuideSchema = z.object({
  id: z.string(),
  orientation: z.enum(["horizontal", "vertical"]),
  positionMm: z.number(),
  locked: z.boolean(),
});

const ProjectSettingsSchema = z.object({
  unit: z.enum(["mm", "cm", "m"]),
  gridSizeMm: z.number().positive(),
  showGrid: z.boolean(),
  showRulers: z.boolean(),
  showGuides: z.boolean().default(true),
  showWallDimensions: z.boolean().default(true),
  snapEnabled: z.boolean(),
  snapGrid: z.boolean(),
  snapEndpoint: z.boolean(),
  snapMidpoint: z.boolean().default(true),
  snapWall: z.boolean(),
  snapIntersection: z.boolean().default(true),
  snapAlignment: z.boolean(),
  snapPerpendicular: z.boolean().default(true),
  snapParallel: z.boolean().default(true),
  snapGuides: z.boolean().default(true),
  defaultWallThicknessMm: z.number().positive(),
  defaultWallHeightMm: z.number().positive(),
  canvasBackground: z.string(),
});

const BaseObjectFields = {
  id: z.string(),
  name: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  depth: z.number(),
  elevationMm: z.number(),
  rotation: z.number(),
  layerId: z.string(),
  visible: z.boolean(),
  locked: z.boolean(),
  floorId: z.string().optional(),
  groupId: z.string().optional(),
  flippedX: z.boolean().optional(),
  flippedY: z.boolean().optional(),
};

const WallSchema = z.object({
  ...BaseObjectFields,
  type: z.literal("wall"),
  material: z.enum(["concrete", "brick", "drywall", "wood", "stone", "glass"]),
  color: z.string().optional(),
  startPoint: Point2DSchema.optional(),
  endPoint: Point2DSchema.optional(),
});

const RoomSchema = z.object({
  ...BaseObjectFields,
  type: z.literal("room"),
  roomCategory: z.enum([
    "living",
    "bedroom",
    "kitchen",
    "bathroom",
    "dining",
    "hall",
    "office",
    "custom",
  ]),
  floorMaterial: z.enum(["wood", "tile", "carpet", "concrete", "marble"]),
  fillColor: z.string(),
  showArea: z.boolean(),
});

const StructureSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["rectangle", "line", "column", "beam", "stairs"]),
  material: z.enum(["concrete", "brick", "drywall", "wood", "stone", "glass", "steel"]),
  columnShape: z.enum(["square", "round"]).optional(),
  stepCount: z.number().optional(),
  stairDirection: z.enum(["up", "down"]).optional(),
  strokeColor: z.string().optional(),
  fillColor: z.string().optional(),
});

const OpeningSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["door", "window", "sliding-door", "opening"]),
  hostWallId: z.string().nullable(),
  offsetFromWallCenter: z.number(),
  sillHeight: z.number(),
  doorSwing: z.enum(["left-in", "left-out", "right-in", "right-out"]),
});

const FurnitureSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["sofa", "bed", "chair", "table", "wardrobe", "kitchen"]),
  shape: z.enum(["rectangle", "rounded", "circle", "l-shape"]),
  material: z.enum(["fabric", "leather", "wood", "metal", "laminate"]),
  color: z.string(),
});

const MeasurementAttachmentRefSchema = z.object({
  objectId: z.string(),
  anchor: z.enum(["start", "end", "center"]),
  pointIndex: z.number(),
});

const MeasurementSchema = z.object({
  ...BaseObjectFields,
  type: z.enum([
    "linear-dimension",
    "aligned-dimension",
    "area-measurement",
    "perimeter-measurement",
  ]),
  points: z.array(Point2DSchema),
  offsetMm: z.number(),
  color: z.string(),
  customLabel: z.string().optional(),
  attachedRefs: z.array(MeasurementAttachmentRefSchema).optional(),
});

const LandscapeSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["tree", "plant", "outdoor-furniture", "path"]),
  shape: z.enum(["circle", "rectangle"]),
  points: z.array(Point2DSchema).optional(),
  color: z.string(),
});

const ElectricalSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["light", "switch", "outlet", "electrical-symbol"]),
  variant: z.enum([
    "ceiling-light",
    "recessed-light",
    "wall-sconce",
    "single-switch",
    "double-switch",
    "duplex-outlet",
    "gfci-outlet",
    "distribution-panel",
    "data-jack",
  ]),
  circuitLabel: z.string().optional(),
  color: z.string(),
});

const TextSchema = z.object({
  ...BaseObjectFields,
  type: z.literal("text"),
  text: z.string(),
  fontSizeMm: z.number().positive(),
  color: z.string(),
  backgroundColor: z.string().optional(),
});

export const PlanObjectSchema = z.union([
  WallSchema,
  RoomSchema,
  StructureSchema,
  OpeningSchema,
  FurnitureSchema,
  MeasurementSchema,
  LandscapeSchema,
  ElectricalSchema,
  TextSchema,
]);

export const ProjectDataSchema = z.object({
  id: z.string(),
  schemaVersion: z.number(),
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  activeFloorId: z.string(),
  floors: z.array(ProjectFloorSchema).min(1),
  layers: z.array(LayerSchema).min(1),
  objects: z.array(PlanObjectSchema),
  guides: z.array(RulerGuideSchema).optional(),
  settings: ProjectSettingsSchema,
});
