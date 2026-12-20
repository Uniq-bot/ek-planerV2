import { mmRound } from "@/lib/geometry/precision";
import { nanoid } from "nanoid";
import type {
  ElectricalObject,
  LandscapeObject,
  MeasurementObject,
  OpeningObject,
  PlanObject,
  PlotObject,
  Point2D,
  RoomObject,
  StairDesignValues,
  StructureObject,
  TextObject,
  WallObject,
} from "@/types/objects";
import type { ProjectSettings } from "@/types/project";
import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import type { ToolId } from "@/types/tools";
import { distanceBetween, midpoint, polygonAreaMm2, polygonCentroid, radToDeg } from "./math";
import { getWallEndpoints, wallGeometryFromEndpoints } from "./wall";
import { plotOutlineFrame } from "./plot";
import { getLegacyWallMaterial } from "@/lib/wallTextures/assignment";
import type { OpeningStyleDefinition } from "@/lib/openings/styles";

const LAYER_BY_TYPE: Record<PlanObject["type"], string> = {
  wall: "walls",
  rectangle: "walls",
  line: "walls",
  column: "walls",
  beam: "walls",
  stairs: "walls",
  room: "room-labels",
  plot: "dimensions",
  terrace: "walls",
  roof: "walls",
  fence: "landscape",
  door: "openings",
  window: "openings",
  "sliding-door": "openings",
  opening: "openings",
  "floor-opening": "walls",
  sofa: "furniture",
  bed: "furniture",
  chair: "furniture",
  table: "furniture",
  wardrobe: "furniture",
  kitchen: "furniture",
  lamp: "furniture",
  decor: "furniture",
  "linear-dimension": "dimensions",
  "aligned-dimension": "dimensions",
  "area-measurement": "dimensions",
  "perimeter-measurement": "dimensions",
  text: "room-labels",
  tree: "landscape",
  plant: "landscape",
  "outdoor-furniture": "landscape",
  path: "landscape",
  light: "electrical",
  switch: "electrical",
  outlet: "electrical",
  "electrical-symbol": "electrical",
};

export function getDefaultLayerIdForType(type: PlanObject["type"]): string {
  return LAYER_BY_TYPE[type] ?? "walls";
}

export function createPlot(points: Point2D[], floorId: string): PlotObject | null {
  const frame = plotOutlineFrame(points);
  if (!frame) return null;
  return {
    id: nanoid(10), type: "plot", name: "Plot", floorId, ...frame,
    height: 0, elevationMm: 0, layerId: LAYER_BY_TYPE.plot, visible: true, locked: false,
  };
}

export function createWallFromEndpoints(
  start: Point2D,
  end: Point2D,
  settings: ProjectSettings,
  name = "Wall"
): WallObject {
  const geom = wallGeometryFromEndpoints(start, end);
  const wallMaterial = {
    ...(settings.defaultWallMaterial ?? DEFAULT_PROJECT_SETTINGS.defaultWallMaterial),
    materialId: nanoid(10),
  };
  const wall: WallObject = {
    id: nanoid(10),
    type: "wall",
    name,
    x: geom.x,
    y: geom.y,
    width: mmRound(geom.width),
    depth: settings.defaultWallThicknessMm,
    height: settings.defaultWallHeightMm,
    elevationMm: 0,
    rotation: geom.rotation,
    layerId: "walls",
    visible: true,
    locked: false,
    material: getLegacyWallMaterial(wallMaterial.materialType),
    wallMaterial,
  };
  const endpoints = getWallEndpoints(wall);
  wall.startPoint = endpoints.start;
  wall.endPoint = endpoints.end;
  return wall;
}

export function createRoomWithWalls(
  cornerA: Point2D,
  cornerB: Point2D,
  settings: ProjectSettings,
  roomName = "Room"
): PlanObject[] {
  const minX = Math.min(cornerA.x, cornerB.x);
  const maxX = Math.max(cornerA.x, cornerB.x);
  const minY = Math.min(cornerA.y, cornerB.y);
  const maxY = Math.max(cornerA.y, cornerB.y);

  const w = Math.max(300, mmRound(maxX - minX));
  const d = Math.max(300, mmRound(maxY - minY));

  const p1 = { x: minX, y: minY };
  const p2 = { x: minX + w, y: minY };
  const p3 = { x: minX + w, y: minY + d };
  const p4 = { x: minX, y: minY + d };

  const room: RoomObject = {
    id: nanoid(10),
    type: "room",
    name: roomName,
    x: minX + w / 2,
    y: minY + d / 2,
    width: w,
    depth: d,
    height: settings.defaultWallHeightMm,
    elevationMm: 0,
    rotation: 0,
    layerId: "room-labels",
    visible: true,
    locked: false,
    roomCategory: "custom",
    floorMaterial: "wood",
    floorSurfaceEnabled: false,
    fillColor: "#F1F5F9",
    showArea: true,
  };

  const walls = [
    createWallFromEndpoints(p1, p2, settings, `${roomName} North Wall`),
    createWallFromEndpoints(p2, p3, settings, `${roomName} East Wall`),
    createWallFromEndpoints(p3, p4, settings, `${roomName} South Wall`),
    createWallFromEndpoints(p4, p1, settings, `${roomName} West Wall`),
  ];

  return [room, ...walls];
}

export function createFloorSurface(
  points: Point2D[],
  floorId: string,
  name = "Floor Surface",
  floorRegionParentId?: string
): RoomObject {
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const width = Math.max(200, mmRound(maxX - minX));
  const depth = Math.max(200, mmRound(maxY - minY));
  const x = (minX + maxX) / 2;
  const y = (minY + maxY) / 2;
  const rectangular = points.length === 4 && Math.abs(polygonAreaMm2(points) - width * depth) < 1 &&
    points.every((point) =>
      (Math.abs(point.x - minX) < 1 || Math.abs(point.x - maxX) < 1) &&
      (Math.abs(point.y - minY) < 1 || Math.abs(point.y - maxY) < 1)
    );

  return {
    id: nanoid(10),
    type: "room",
    name,
    x,
    y,
    width,
    depth,
    height: 0,
    elevationMm: 0,
    rotation: 0,
    layerId: "room-labels",
    visible: true,
    locked: false,
    floorId,
    roomCategory: "custom",
    floorMaterial: "wood",
    floorSurfaceEnabled: true,
    manualFloor: true,
    floorRegionParentId,
    polygonPoints: rectangular ? undefined : points.map((point) => ({ x: point.x - x, y: point.y - y })),
    fillColor: "#E7E5E4",
    showArea: true,
  };
}

export function createStructureTwoPoint(
  tool: "line" | "beam",
  start: Point2D,
  end: Point2D,
  settings: ProjectSettings
): StructureObject {
  const center = midpoint(start, end);
  const length = Math.max(50, mmRound(distanceBetween(start, end)));
  const rotation = radToDeg(Math.atan2(end.y - start.y, end.x - start.x));
  return {
    id: nanoid(10),
    type: tool,
    name: tool === "beam" ? "Structural Beam" : "Line",
    x: center.x,
    y: center.y,
    width: length,
    depth: tool === "beam" ? 200 : 20,
    height: tool === "beam" ? 300 : 0,
    elevationMm: tool === "beam" ? settings.defaultWallHeightMm - 300 : 0,
    rotation,
    layerId: "walls",
    visible: true,
    locked: false,
    material: tool === "beam" ? "steel" : "concrete",
    strokeColor: "#334155",
    fillColor: "#CBD5E1",
  };
}

export function createStructureBox(
  tool: "rectangle" | "stairs",
  cornerA: Point2D,
  cornerB: Point2D,
  stairConfig?: StairDesignValues
): StructureObject {
  const minX = Math.min(cornerA.x, cornerB.x);
  const minY = Math.min(cornerA.y, cornerB.y);
  const width = Math.max(200, mmRound(Math.abs(cornerB.x - cornerA.x)));
  const depth = Math.max(200, mmRound(Math.abs(cornerB.y - cornerA.y)));

  return {
    id: nanoid(10),
    type: tool,
    name: tool === "stairs" ? "Staircase" : "Rectangle",
    x: minX + width / 2,
    y: minY + depth / 2,
    width,
    depth,
    height: tool === "stairs" ? 2700 : 100,
    elevationMm: 0,
    rotation: tool === "stairs" ? stairConfig?.rotationDeg ?? 0 : 0,
    layerId: "walls",
    visible: true,
    locked: false,
    material: "concrete",
    stepCount: tool === "stairs" ? stairConfig?.stepCount ?? Math.max(4, Math.round(width / 260)) : undefined,
    stairDirection: tool === "stairs" ? "up" : undefined,
    stairShape: tool === "stairs" ? stairConfig?.stairShape ?? "straight" : undefined,
    stepDepthMm: tool === "stairs" ? stairConfig?.stepDepthMm ?? 240 : undefined,
    fromFloorId: tool === "stairs" ? stairConfig?.fromFloorId : undefined,
    toFloorId: tool === "stairs" ? stairConfig?.toFloorId : undefined,
    landingCount: tool === "stairs" ? stairConfig?.landingCount ?? 0 : undefined,
    spiralOuterRadiusMm: tool === "stairs" ? stairConfig?.spiralOuterRadiusMm : undefined,
    spiralInnerRadiusMm: tool === "stairs" ? stairConfig?.spiralInnerRadiusMm : undefined,
    spiralTurns: tool === "stairs" ? stairConfig?.spiralTurns : undefined,
    clockwise: tool === "stairs" ? stairConfig?.clockwise : undefined,
    treadThicknessMm: tool === "stairs" ? stairConfig?.treadThicknessMm : undefined,
    centralPoleEnabled: tool === "stairs" ? stairConfig?.centralPoleEnabled : undefined,
    centralPoleRadiusMm: tool === "stairs" ? stairConfig?.centralPoleRadiusMm : undefined,
    centralPoleMaterial: tool === "stairs" ? stairConfig?.centralPoleMaterial : undefined,
    outerRailingEnabled: tool === "stairs" ? stairConfig?.outerRailingEnabled : undefined,
    leftRailingEnabled: tool === "stairs" ? stairConfig?.leftRailingEnabled : undefined,
    rightRailingEnabled: tool === "stairs" ? stairConfig?.rightRailingEnabled : undefined,
    innerRailingEnabled: tool === "stairs" ? stairConfig?.innerRailingEnabled : undefined,
    railingStyle: tool === "stairs" ? stairConfig?.railingStyle : undefined,
    railingMaterial: tool === "stairs" ? stairConfig?.railingMaterial : undefined,
    railingColor: tool === "stairs" ? stairConfig?.railingColor : undefined,
    glassOpacity: tool === "stairs" ? stairConfig?.glassOpacity : undefined,
    railingHeightMm: tool === "stairs" ? stairConfig?.railingHeightMm : undefined,
    balusterSpacingMm: tool === "stairs" ? stairConfig?.balusterSpacingMm : undefined,
    handrailThicknessMm: tool === "stairs" ? stairConfig?.handrailThicknessMm : undefined,
    openingAuto: tool === "stairs" ? stairConfig?.openingAuto : undefined,
    openingClearanceMm: tool === "stairs" ? stairConfig?.openingClearanceMm : undefined,
    stairOpeningShape: tool === "stairs" ? stairConfig?.stairOpeningShape : undefined,
    wallAlignmentAuto: tool === "stairs" ? stairConfig?.wallAlignmentAuto : undefined,
    manualPositionOverride: tool === "stairs" ? stairConfig?.manualPositionOverride : undefined,
    wallAlignmentMode: tool === "stairs" ? stairConfig?.wallAlignmentMode : undefined,
    wallSnapDistanceMm: tool === "stairs" ? stairConfig?.wallSnapDistanceMm : undefined,
    wallClearanceMm: tool === "stairs" ? stairConfig?.wallClearanceMm : undefined,
    headroomClearanceMm: tool === "stairs" ? stairConfig?.headroomClearanceMm : undefined,
    openingOffsetXmm: tool === "stairs" ? stairConfig?.openingOffsetXmm : undefined,
    openingOffsetYmm: tool === "stairs" ? stairConfig?.openingOffsetYmm : undefined,
    openingRotationDeg: tool === "stairs" ? stairConfig?.openingRotationDeg : undefined,
    strokeColor: "#475569",
    fillColor: tool === "stairs" ? "#F8FAFC" : "#E2E8F0",
  };
}

const OPENING_STAMP_DEFAULTS: Record<OpeningObject["type"], { name: string; width: number; height: number; sill: number }> = {
  door: { name: "Door", width: 900, height: 2100, sill: 0 },
  window: { name: "Window", width: 1200, height: 1200, sill: 900 },
  "sliding-door": { name: "Sliding Door", width: 1800, height: 2100, sill: 0 },
  opening: { name: "Pass-through Opening", width: 1000, height: 2100, sill: 0 },
};

export function getOpeningStampWidth(tool: ToolId, style?: OpeningStyleDefinition): number | undefined {
  if (tool === "door" || tool === "window" || tool === "sliding-door" || tool === "opening") {
    return style?.widthMm ?? OPENING_STAMP_DEFAULTS[tool].width;
  }
  return undefined;
}

export function createStampObject(
  tool: ToolId,
  point: Point2D,
  settings: ProjectSettings,
  host?: { wallId: string; offsetFromWallCenter: number; rotation: number; depth: number },
  openingStyle?: OpeningStyleDefinition
): PlanObject | null {
  switch (tool) {
    case "column": {
      const obj: StructureObject = {
        id: nanoid(10),
        type: "column",
        name: "Column",
        x: point.x,
        y: point.y,
        width: 350,
        depth: 350,
        height: settings.defaultWallHeightMm,
        elevationMm: 0,
        rotation: 0,
        layerId: "walls",
        visible: true,
        locked: false,
        material: "concrete",
        columnShape: "square",
        strokeColor: "#1E293B",
        fillColor: "#94A3B8",
      };
      return obj;
    }

    case "door":
    case "window":
    case "sliding-door":
    case "opening": {
      const cfg = openingStyle
        ? {
            name: openingStyle.name,
            width: openingStyle.widthMm,
            height: openingStyle.heightMm,
            sill: openingStyle.sillMm,
          }
        : OPENING_STAMP_DEFAULTS[tool];
      const obj: OpeningObject = {
        id: nanoid(10),
        type: openingStyle?.objectType ?? tool,
        name: cfg.name,
        x: point.x,
        y: point.y,
        width: cfg.width,
        depth: host?.depth ?? settings.defaultWallThicknessMm,
        height: cfg.height,
        elevationMm: cfg.sill,
        rotation: host?.rotation ?? 0,
        layerId: "openings",
        visible: true,
        locked: false,
        hostWallId: host?.wallId ?? null,
        offsetFromWallCenter: host?.offsetFromWallCenter ?? 0,
        sillHeight: cfg.sill,
        doorSwing: "left-in",
        styleId: openingStyle?.id,
      };
      return obj;
    }

    case "tree":
    case "plant":
    case "outdoor-furniture": {
      const presets: Record<
        "tree" | "plant" | "outdoor-furniture",
        { name: string; width: number; depth: number; height: number; shape: "circle" | "rectangle"; color: string }
      > = {
        tree: { name: "Tree", width: 1800, depth: 1800, height: 4200, shape: "circle", color: "#BBF7D0" },
        plant: { name: "Plant", width: 500, depth: 500, height: 900, shape: "circle", color: "#DCFCE7" },
        "outdoor-furniture": {
          name: "Patio Table Set",
          width: 1600,
          depth: 1200,
          height: 750,
          shape: "rectangle",
          color: "#E7E5E4",
        },
      };
      const p = presets[tool];
      const obj: LandscapeObject = {
        id: nanoid(10),
        type: tool,
        name: p.name,
        x: point.x,
        y: point.y,
        width: p.width,
        depth: p.depth,
        height: p.height,
        elevationMm: 0,
        rotation: 0,
        layerId: "landscape",
        visible: true,
        locked: false,
        shape: p.shape,
        color: p.color,
      };
      return obj;
    }

    case "light":
    case "switch":
    case "outlet":
    case "electrical-symbol": {
      const presets: Record<
        ElectricalObject["type"],
        { name: string; variant: ElectricalObject["variant"]; elevationMm: number; color: string }
      > = {
        light: { name: "Ceiling Light", variant: "ceiling-light", elevationMm: settings.defaultWallHeightMm, color: "#D97706" },
        switch: { name: "Light Switch", variant: "single-switch", elevationMm: 1100, color: "#2563EB" },
        outlet: { name: "Power Outlet", variant: "duplex-outlet", elevationMm: 300, color: "#0F766E" },
        "electrical-symbol": { name: "Electrical Panel", variant: "distribution-panel", elevationMm: 1500, color: "#DC2626" },
      };
      const p = presets[tool];
      const obj: ElectricalObject = {
        id: nanoid(10),
        type: tool,
        name: p.name,
        x: point.x,
        y: point.y,
        width: 320,
        depth: 320,
        height: 120,
        elevationMm: p.elevationMm,
        rotation: 0,
        layerId: "electrical",
        visible: true,
        locked: false,
        variant: p.variant,
        color: p.color,
      };
      return obj;
    }

    case "text": {
      const obj: TextObject = {
        id: nanoid(10),
        type: "text",
        name: "Label",
        x: point.x,
        y: point.y,
        width: 1400,
        depth: 420,
        height: 0,
        elevationMm: 0,
        rotation: 0,
        layerId: "room-labels",
        visible: true,
        locked: false,
        text: "Note / Label",
        fontSizeMm: 180,
        color: "#0F172A",
        backgroundColor: "#FFFFFF",
      };
      return obj;
    }

    default:
      return null;
  }
}

export function createMeasurementDimension(
  tool: "linear-dimension" | "aligned-dimension",
  start: Point2D,
  end: Point2D
): MeasurementObject {
  let finalEnd = end;
  if (tool === "linear-dimension") {
    const dx = Math.abs(end.x - start.x);
    const dy = Math.abs(end.y - start.y);
    finalEnd = dx >= dy ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
  }

  const center = midpoint(start, finalEnd);
  const length = Math.max(10, mmRound(distanceBetween(start, finalEnd)));

  return {
    id: nanoid(10),
    type: tool,
    name: tool === "linear-dimension" ? "Linear Dimension" : "Aligned Dimension",
    x: center.x,
    y: center.y,
    width: length,
    depth: 300,
    height: 0,
    elevationMm: 0,
    rotation: 0,
    layerId: "dimensions",
    visible: true,
    locked: false,
    points: [
      { x: start.x - center.x, y: start.y - center.y },
      { x: finalEnd.x - center.x, y: finalEnd.y - center.y },
    ],
    offsetMm: 320,
    color: "#2563EB",
  };
}

export function createPolylineMeasurement(
  tool: "area-measurement" | "perimeter-measurement",
  worldPoints: Point2D[]
): MeasurementObject {
  const center = polygonCentroid(worldPoints);
  const localPoints = worldPoints.map((p) => ({ x: p.x - center.x, y: p.y - center.y }));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of localPoints) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return {
    id: nanoid(10),
    type: tool,
    name: tool === "area-measurement" ? "Area Measurement" : "Perimeter Measurement",
    x: center.x,
    y: center.y,
    width: Math.max(100, mmRound(maxX - minX)),
    depth: Math.max(100, mmRound(maxY - minY)),
    height: 0,
    elevationMm: 0,
    rotation: 0,
    layerId: "dimensions",
    visible: true,
    locked: false,
    points: localPoints,
    offsetMm: 0,
    color: tool === "area-measurement" ? "#0284C7" : "#0D9488",
  };
}

export function createLandscapePath(worldPoints: Point2D[]): LandscapeObject {
  const center = polygonCentroid(worldPoints);
  const localPoints = worldPoints.map((p) => ({ x: p.x - center.x, y: p.y - center.y }));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of localPoints) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return {
    id: nanoid(10),
    type: "path",
    name: "Garden Path",
    x: center.x,
    y: center.y,
    width: Math.max(400, mmRound(maxX - minX)),
    depth: Math.max(400, mmRound(maxY - minY)),
    height: 30,
    elevationMm: 0,
    rotation: 0,
    layerId: "landscape",
    visible: true,
    locked: false,
    shape: "rectangle",
    points: localPoints,
    color: "#D6D3D1",
  };
}
