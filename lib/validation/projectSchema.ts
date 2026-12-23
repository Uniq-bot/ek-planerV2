import { z } from "zod";
import { ELECTRICAL_VARIANTS, FENCE_STYLES } from "@/types/objects";
import { isPolygonContained, isSimplePolygon } from "@/lib/geometry/floorOpening";
import { plotReferenceWidthMm } from "@/lib/measurements/referenceScale";
import {
  DEFAULT_CEILING_THICKNESS_MM,
  DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM,
  DEFAULT_FLOOR_SLAB_THICKNESS_MM,
  DEFAULT_PROJECT_SETTINGS,
  DEFAULT_SLAB_INSET_MM,
  MAX_PLOT_CORNERS,
  MAX_REFERENCE_WIDTH_MM,
  MEASUREMENT_UNITS,
  MIN_REFERENCE_WIDTH_MM,
  PLOT_AREA_UNITS,
} from "@/types/project";

const WallMaterialAssignmentSchema = z.object({
  materialId: z.string(),
  textureAssetId: z.string().nullable(),
  scaleX: z.number().min(0.05).max(100),
  scaleY: z.number().min(0.05).max(100),
  roughness: z.number().min(0).max(1),
  materialType: z.enum([
    "paint",
    "concrete",
    "brick",
    "stone",
    "wood",
    "wallpaper",
    "tiles",
    "other",
  ]),
  colorTint: z.string().regex(/^#[\da-f]{6}$/i).optional(),
});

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
  floorToFloorHeightMm: z.number().min(100).max(10000).default(DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM),
  defaultCeilingHeightMm: z.number().default(2700),
  slabThicknessMm: z.number().min(50).max(600).default(DEFAULT_FLOOR_SLAB_THICKNESS_MM),
  ceilingThicknessMm: z.number().min(30).max(400).default(DEFAULT_CEILING_THICKNESS_MM),
  ceilingTextureId: z.string().max(128).optional(),
  slabInsetMm: z.number().min(0).max(500).default(DEFAULT_SLAB_INSET_MM),
  parentFloorId: z.string().optional(),
  slabSourceFloorId: z.string().optional(),
  autoWallLoopFloors: z.boolean().optional(),
});

const RulerGuideSchema = z.object({
  id: z.string(),
  orientation: z.enum(["horizontal", "vertical"]),
  positionMm: z.number(),
  locked: z.boolean(),
});

const PlanReferenceImageSchema = z.object({
  dataUrl: z.string().max(12_000_000).regex(/^data:image\/(?:jpeg|png|webp);base64,/),
  x: z.number(),
  y: z.number(),
  widthMm: z.number().min(MIN_REFERENCE_WIDTH_MM).max(MAX_REFERENCE_WIDTH_MM),
  aspectRatio: z.number().min(0.01).max(100),
  estimated: z.boolean().optional(),
  plot: z.object({
    area: z.object({
      ropani: z.number().nonnegative(),
      aana: z.number().nonnegative(),
      paisa: z.number().nonnegative(),
      daam: z.number().nonnegative(),
    }),
    areaUnit: z.enum(PLOT_AREA_UNITS).optional(),
    boundary: z.array(z.object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
    })).min(3).max(MAX_PLOT_CORNERS),
  }).optional(),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
}).refine(({ plot, aspectRatio, widthMm }) => {
  if (!plot) return true;
  const expected = plotReferenceWidthMm(plot, aspectRatio);
  return expected !== null && Math.abs(expected - widthMm) < 0.0001;
});

const ProjectSettingsSchema = z.object({
  designBrief: z.object({
    needs: z.string(), site: z.string(), interiors: z.string(),
    rooms: z.array(z.object({
      id: z.string(), name: z.string(), area: z.number().nonnegative(), near: z.string(),
    })),
  }).optional(),
  sunStudy: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    utcOffsetHours: z.number().min(-12).max(14),
    date: z.iso.date(),
    time: z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/),
    northRotationDeg: z.number().min(-180).max(180),
  }).optional(),
  unit: z.enum(MEASUREMENT_UNITS),
  gridSizeMm: z.number().positive(),
  showGrid: z.boolean(),
  showRulers: z.boolean(),
  showGuides: z.boolean().default(true),
  showWallDimensions: z.boolean().default(DEFAULT_PROJECT_SETTINGS.showWallDimensions),
  showFloorTextures: z.boolean().optional(),
  showRoomNames: z.boolean().optional(),
  showRoomAreas: z.boolean().optional(),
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
  defaultWallMaterial: WallMaterialAssignmentSchema.default(
    DEFAULT_PROJECT_SETTINGS.defaultWallMaterial
  ),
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
  wallMaterial: WallMaterialAssignmentSchema.optional(),
  preciseWallEnds: z.boolean().optional(),
  arcSagittaMm: z.number().finite().optional(),
  color: z.string().optional(),
  startPoint: Point2DSchema.optional(),
  endPoint: Point2DSchema.optional(),
});

const RoomSchema = z.object({
  ...BaseObjectFields,
  type: z.literal("room"),
  briefRoomId: z.string().optional(),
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
  floorSurfaceEnabled: z.boolean().optional(),
  manualFloor: z.boolean().optional(),
  floorRegionParentId: z.string().optional(),
  polygonPoints: z.array(Point2DSchema).min(3).optional(),
  floorCurve: z.object({
    vertices: z.array(Point2DSchema).min(3),
    edgeSagittasMm: z.array(z.number().finite()),
  }).refine((curve) => curve.vertices.length === curve.edgeSagittasMm.length).optional(),
  floorTextureId: z.string().optional(),
  fillColor: z.string(),
  showArea: z.boolean(),
});

const PlotSchema = z.object({
  ...BaseObjectFields,
  type: z.literal("plot"),
  width: z.number().min(1),
  depth: z.number().min(1),
  outline: z.array(Point2DSchema).min(3).max(MAX_PLOT_CORNERS)
    .refine(isSimplePolygon, "Plot must be a simple polygon"),
});

const ExteriorFields = {
  ...BaseObjectFields,
  outline: z.array(Point2DSchema).min(3).max(128).refine(isSimplePolygon, "Outline must be a simple polygon"),
  width: z.number().positive(), depth: z.number().positive(), height: z.number().min(20).max(600),
  color: z.string().regex(/^#[\da-f]{6}$/i),
};
const TerraceSchema = z.object({
  ...ExteriorFields, type: z.literal("terrace"), surfaceType: z.enum(["auto", "terrace", "balcony", "slab"]),
  floorTextureId: z.string().optional(),
  railingStyle: z.enum(["none", "glass", "vertical-metal", "horizontal-bars", "wood", "solid"]),
  railingHeightMm: z.number().min(300).max(2000), railingColor: z.string().regex(/^#[\da-f]{6}$/i),
  railingEdges: z.array(z.boolean()),
}).refine((object) => object.railingEdges.length === object.outline.length, "Each outline edge needs a railing toggle");
const RoofSchema = z.object({
  ...ExteriorFields, type: z.literal("roof"),
  roofStyle: z.enum(["hip", "gable", "shed", "flat-concrete", "timber-deck", "metal-sheet", "pergola"]),
  ridgeAxis: z.enum(["x", "y"]).optional(),
  cutout: z.array(Point2DSchema).min(3).max(24).optional(),
  pitchDeg: z.number().min(0).max(70), overhangMm: z.number().min(0).max(2000),
  autoElevation: z.boolean(), edgeColor: z.string().regex(/^#[\da-f]{6}$/i),
  undersideColor: z.string().regex(/^#[\da-f]{6}$/i).optional(),
  finish: z.enum(["tiles", "metal", "concrete", "timber"]),
}).refine((obj) => !obj.cutout || isPolygonContained(obj.cutout, obj.outline), {
  message: "Roof opening must sit inside the roof outline", path: ["cutout"],
});

const FenceSchema = z.object({
  ...BaseObjectFields, type: z.literal("fence"), fenceStyle: z.enum(FENCE_STYLES),
  path: z.array(Point2DSchema).min(2).max(128), closed: z.boolean(),
  width: z.number().positive(), depth: z.number().positive(), height: z.number().min(300).max(4000),
  postSpacingMm: z.number().min(400).max(4000), thicknessMm: z.number().min(40).max(600),
  color: z.string().regex(/^#[\da-f]{6}$/i), gateOpenAngle: z.number().min(0).max(110),
}).refine((object) => {
  if (object.closed && object.path.length < 3) return false;
  if (object.fenceStyle.endsWith("-gate") && (object.closed || object.path.length !== 2)) return false;
  return object.path.every((p, i) => {
    if (!object.closed && i === object.path.length - 1) return true;
    const next = object.path[(i + 1) % object.path.length];
    const length = Math.hypot((p.x - next.x) * object.width, (p.y - next.y) * object.depth);
    return length >= 99.999 && length <= 200000;
  });
}, "Fence paths need distinct endpoints; gates have a single open segment");

const StructureSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["rectangle", "line", "column", "beam", "stairs"]),
  siteContext: z.boolean().optional(),
  material: z.enum(["concrete", "brick", "drywall", "wood", "stone", "glass", "steel"]),
  columnShape: z.enum(["square", "round"]).optional(),
  columnFinish: WallMaterialAssignmentSchema.optional(),
  stepCount: z.number().optional(),
  stairDirection: z.enum(["up", "down"]).optional(),
  stairShape: z.enum([
    "straight", "open-riser", "l-shaped", "u-shaped", "spiral", "helical", "floating", "ladder", "straight-landings", "elevator",
  ]).optional(),
  stepDepthMm: z.number().min(50).max(1000).optional(),
  fromFloorId: z.string().optional(),
  toFloorId: z.string().optional(),
  landingCount: z.number().int().min(0).max(8).optional(),
  stairFinish: WallMaterialAssignmentSchema.optional(),
  spiralOuterRadiusMm: z.number().min(300).max(5000).optional(),
  spiralInnerRadiusMm: z.number().min(20).max(1000).optional(),
  spiralTurns: z.number().min(0.25).max(2).optional(),
  clockwise: z.boolean().optional(),
  treadThicknessMm: z.number().min(20).max(120).optional(),
  centralPoleEnabled: z.boolean().optional(),
  centralPoleRadiusMm: z.number().min(20).max(250).optional(),
  centralPoleMaterial: z.enum(["steel", "concrete", "wood"]).optional(),
  outerRailingEnabled: z.boolean().optional(),
  leftRailingEnabled: z.boolean().optional(),
  rightRailingEnabled: z.boolean().optional(),
  innerRailingEnabled: z.boolean().optional(),
  railingStyle: z.enum(["glass", "vertical-metal", "horizontal-bars", "cable", "solid", "wood-balusters"]).optional(),
  railingMaterial: z.enum(["stainless", "black-steel", "wood", "glass", "concrete"]).optional(),
  railingColor: z.string().optional(),
  glassOpacity: z.number().min(0.1).max(0.8).optional(),
  railingHeightMm: z.number().min(700).max(1200).optional(),
  balusterSpacingMm: z.number().min(40).max(300).optional(),
  handrailThicknessMm: z.number().min(25).max(100).optional(),
  openingAuto: z.boolean().optional(),
  openingClearanceMm: z.number().min(0).max(500).optional(),
  stairOpeningShape: z.enum(["circle", "square"]).optional(),
  wallAlignmentAuto: z.boolean().optional(),
  manualPositionOverride: z.boolean().optional(),
  wallAlignmentMode: z.enum(["auto", "left", "right", "center"]).optional(),
  wallAlignmentWallId: z.string().optional(),
  wallAlignmentWallName: z.string().optional(),
  wallAlignmentSide: z.enum(["left", "right"]).optional(),
  wallSnapDistanceMm: z.number().min(0).max(5000).optional(),
  wallClearanceMm: z.number().min(0).max(1000).optional(),
  headroomClearanceMm: z.number().min(0).max(5000).optional(),
  openingOffsetXmm: z.number().min(-5000).max(5000).optional(),
  openingOffsetYmm: z.number().min(-5000).max(5000).optional(),
  openingRotationDeg: z.number().min(-360).max(360).optional(),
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
  styleId: z.string().optional(),
  frameColor: z.string().regex(/^#[\da-f]{6}$/i).optional(),
  reflectionDataUrl: z.string().max(256_000).regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/).optional(),
});

const FloorOpeningSchema = z.object({
  ...BaseObjectFields,
  type: z.literal("floor-opening"),
  openingType: z.enum(["staircase", "elevator-shaft", "general", "service-ventilation"]),
  shape: z.enum(["rectangle", "polygon"]),
  polygonPoints: z.array(Point2DSchema).min(3).optional(),
  associatedElementId: z.string().optional(),
  linkedStaircaseId: z.string().optional(),
  clearanceMm: z.number().min(0).max(2000).optional(),
  surface: z.enum(["floor", "ceiling"]).optional(),
}).superRefine((opening, context) => {
  if (opening.shape === "polygon" && (!opening.polygonPoints || opening.polygonPoints.length < 3)) {
    context.addIssue({
      code: "custom",
      path: ["polygonPoints"],
      message: "Polygon floor openings need at least three local points.",
    });
  }
});

const FurnitureSchema = z.object({
  ...BaseObjectFields,
  type: z.enum(["sofa", "bed", "chair", "table", "wardrobe", "kitchen", "lamp", "decor"]),
  assetId: z.string().optional(),
  category: z.enum([
    "living",
    "bedroom",
    "kitchen",
    "bathroom",
    "dining",
    "office",
    "outdoor",
    "storage",
    "lighting",
    "other",
    "custom",
  ]).optional(),
  subcategory: z.string().optional(),
  anchorPoint: z.enum(["center", "bottom-left", "bottom-right", "top-left", "top-right"]).optional(),
  customProperties: z.record(z.string(), z.unknown()).optional(),
  createdAt: z.string().optional(),
  modifiedAt: z.string().optional(),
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
  variant: z.enum(ELECTRICAL_VARIANTS),
  circuitLabel: z.string().optional(),
  linkedLightIds: z.array(z.string().min(1)).optional(),
  boardCircuits: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    pointIds: z.array(z.string().min(1)),
  })).optional(),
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
  PlotSchema,
  FenceSchema,
  WallSchema,
  RoomSchema,
  TerraceSchema,
  RoofSchema,
  StructureSchema,
  OpeningSchema,
  FloorOpeningSchema,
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
  referenceImage: PlanReferenceImageSchema.optional(),
  settings: ProjectSettingsSchema,
});
