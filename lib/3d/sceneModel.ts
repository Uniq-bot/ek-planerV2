import {
  isExteriorObject,
  isFurnitureObject,
  isElectricalObject,
  type ElectricalObject,
  isFloorOpeningObject,
  isLandscapeObject,
  isOpeningObject,
  isRoomObject,
  isStructureObject,
  isWallObject,
  type RoofObject,
  type FenceObject,
  type TerraceObject,
  type FurnitureObject,
  type FloorOpeningObject,
  type LandscapeObject,
  type OpeningObject,
  type PlanObject,
  type Point2D,
  type RoomObject,
  type StructureObject,
  type StairRailingMaterial,
  type StairRailingStyle,
  type WallMaterial,
  type WallMaterialAssignment,
  type WallObject,
} from "@/types/objects";
import { usesAutomaticFloors, type Layer, type ProjectFloor } from "@/types/project";
import { assignWallLoopFootprints, followCurvedFloorEdges, recoverCurvedRoomPerimeter } from "@/lib/geometry/roomWallLoops";
import { floorFitsInside, isSmallerFinish } from "@/lib/geometry/floorFit";
import { computeWallTopology } from "@/lib/geometry/wallJoins";
import { getWallPoseAtOffset } from "@/lib/geometry/wall";
import { getWallArcLength, wallArcLengthFromOffset, wallArcOffsetFromLength } from "@/lib/geometry/wallArc";
import { degToRad } from "@/lib/geometry/math";
import {
  floorOpeningPolygon,
  isSimplePolygon,
  isPolygonContained,
  polygonsOverlap,
  rectanglePolygon,
  roomFootprint,
  signedPolygonArea,
} from "@/lib/geometry/floorOpening";
import { exteriorBaseElevation, exteriorWorldOutline, terraceHasRailing } from "@/lib/geometry/exterior";
import { fenceWorldPath } from "@/lib/fences/geometry";
import { offsetPolygon } from "@/lib/geometry/insetPolygon";
import { insetPolygon } from "@/lib/geometry/insetPolygon";
import { clipDrawnSlabs } from "./slabOverlap";

export const FLOOR_SLAB_THICKNESS_MM = 150;
export const CEILING_SLAB_THICKNESS_MM = 150;

export interface SceneOpening {
  id: string;
  type: OpeningObject["type"];
  name: string;
  widthMm: number;
  heightMm: number;
  sillFromFloorMm: number;
  sillFromWallBaseMm: number;
  offsetFromWallCenterMm: number;
  doorSwing: OpeningObject["doorSwing"];
  styleId?: string;
  frameColor?: string;
  reflectionDataUrl?: string;
  wallDepthMm: number;
  /** The cut's chord-space interval and the rigid frame's pose on an arc. */
  arc?: {
    startMm: number;
    endMm: number;
    /** Clear path around trim for the walking collision solver. */
    walkStartMm: number;
    walkEndMm: number;
    /** Angle, relative to the parent wall chord, at the opening center. */
    yawRad: number;
    /** Reflected wall-local Z of the curve at the opening center. */
    localZMm: number;
    /** The frame spans the two jambs; a straight panel lies inside the arc. */
    frameInsetMm: number;
    frameWidthMm: number;
  };
}

export interface SceneWall {
  id: string;
  floorId: string;
  name: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** Render-only wall extension that covers the lower edge of an embedded floor slab. */
  floorSlabEmbedMm: number;
  /** Render-only wall extension that covers the upper edge of an embedded ceiling slab. */
  ceilingSlabEmbedMm: number;
  rotationRad: number;
  material: WallMaterial;
  wallMaterial?: WallMaterialAssignment;
  color?: string;
  startConnected: boolean;
  endConnected: boolean;
  renderSegments: SceneWallSegment[];
  curved?: boolean;
  openings: SceneOpening[];
}

export interface SceneWallSegment {
  sourceStartMm: number;
  sourceEndMm: number;
  /** start-left, end-left, end-right, start-right in project millimetres */
  points: [Point2D, Point2D, Point2D, Point2D];
  startCenter: Point2D;
  endCenter: Point2D;
  startConnected: boolean;
  endConnected: boolean;
  startJunction: boolean;
  endJunction: boolean;
}

export interface SceneRoom {
  id: string;
  floorId: string;
  name: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  ceilingElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  rotationRad: number;
  /** Interior wall-face perimeter when the room matches a closed wall loop. */
  footprint?: Point2D[];
  floorMaterial: RoomObject["floorMaterial"];
  floorTextureId?: string;
  floorSurfaceEnabled: boolean;
  manualFloor: boolean;
  floorRegionParentId?: string;
  fillColor: string;
  slabThicknessMm: number;
  ceilingThicknessMm: number;
  slabInsetMm: number;
  hasSlabAbove: boolean;
}

export interface SceneLoopFloor {
  id: string;
  floorId: string;
  name: string;
  centerXMm: number;
  centerYMm: number;
  floorElevationMm: number;
  ceilingElevationMm: number;
  points: Point2D[];
  slabThicknessMm: number;
  ceilingThicknessMm: number;
  slabInsetMm: number;
  hasSlabAbove: boolean;
}

export interface SceneCeilingSurface {
  id: string;
  floorId: string;
  undersideMm: number;
  /** An empty upper storey currently has only a flat ceiling preview. */
  previewOnly: boolean;
  /** Without the upper slab rendered, the ceiling can be inspected from above. */
  visibleFromAbove: boolean;
  footprint: Point2D[];
  insetMm: number;
  holes: Point2D[][];
  textureId?: string;
}

export interface SceneStructuralSlab {
  id: string;
  floorId: string;
  floorElevationMm: number;
  thicknessMm: number;
  insetMm: number;
  /** Areas occupied by explicit floor finishes on top of this inherited slab. */
  finishRegions?: Point2D[][];
  xMm?: number;
  yMm?: number;
  widthMm?: number;
  depthMm?: number;
  rotationRad?: number;
  points?: Point2D[];
}

export interface SceneFloorOpening {
  id: string;
  floorId: string;
  openingType: FloorOpeningObject["openingType"];
  shape: FloorOpeningObject["shape"];
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  rotationRad: number;
  points: Point2D[];
  associatedElementId?: string;
  linkedStaircaseId?: string;
  surface: "floor" | "ceiling";
  /** Parent floor whose separate ceiling plane is crossed by this stair opening. */
  ceilingFloorId?: string;
}

export interface SceneDiagnostic {
  id: string;
  message: string;
}

export interface SceneFurniture {
  id: string;
  floorId: string;
  assetId?: string;
  name: string;
  type: FurnitureObject["type"];
  shape: FurnitureObject["shape"];
  material: FurnitureObject["material"];
  color: string;
  category?: FurnitureObject["category"];
  subcategory?: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotationRad: number;
}

export interface SceneStructure {
  id: string;
  floorId: string;
  type: StructureObject["type"];
  material: StructureObject["material"];
  fillColor?: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotationRad: number;
  columnShape?: StructureObject["columnShape"];
  columnFinish?: StructureObject["columnFinish"];
  stepCount?: number;
  stairDirection?: StructureObject["stairDirection"];
  stairShape?: StructureObject["stairShape"];
  stepDepthMm?: StructureObject["stepDepthMm"];
  landingCount?: StructureObject["landingCount"];
  fromFloorId?: StructureObject["fromFloorId"];
  toFloorId?: StructureObject["toFloorId"];
  stairFinish?: StructureObject["stairFinish"];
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
  stairOpeningShape?: StructureObject["stairOpeningShape"];
}

export interface SceneLandscape {
  id: string;
  floorId: string;
  name: string;
  type: LandscapeObject["type"];
  shape: LandscapeObject["shape"];
  color: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotationRad: number;
  points?: Point2D[];
}

export interface SceneBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface SceneExterior {
  locked: boolean;
  object: RoofObject | TerraceObject;
  floorElevationMm: number;
  baseElevationMm: number;
  /** World-space footprints removed from a drawn slab to avoid overlapping floors. */
  slabCuts?: Point2D[][];
}

export interface SceneFence {
  object: FenceObject;
  floorElevationMm: number;
  locked: boolean;
}

export interface SceneElectricalPoint {
  object: ElectricalObject;
  floorElevationMm: number;
}

export interface SceneModel {
  electrical: SceneElectricalPoint[];
  fences: SceneFence[];
  exteriors: SceneExterior[];
  floorId: string;
  floorName: string;
  floorElevationMm: number;
  walls: SceneWall[];
  rooms: SceneRoom[];
  loopFloors: SceneLoopFloor[];
  structuralSlabs: SceneStructuralSlab[];
  ceilingSurfaces: SceneCeilingSurface[];
  floorOpenings: SceneFloorOpening[];
  furniture: SceneFurniture[];
  structures: SceneStructure[];
  landscape: SceneLandscape[];
  diagnostics: SceneDiagnostic[];
  bounds: SceneBounds;
}

function getObjectFloorId(
  obj: PlanObject,
  floorIds: Set<string>,
  activeFloorId: string,
  wallFloorById: Map<string, string>
): string {
  if (isOpeningObject(obj) && obj.hostWallId) {
    const hostFloorId = wallFloorById.get(obj.hostWallId);
    if (hostFloorId) return hostFloorId;
  }
  return obj.floorId && floorIds.has(obj.floorId) ? obj.floorId : activeFloorId;
}

function objectLayerIsVisible(obj: PlanObject, layerById: Map<string, Layer>): boolean {
  return layerById.get(obj.layerId)?.visible ?? true;
}

function openingRange(opening: OpeningObject, wall: WallObject) {
  const length = getWallArcLength(wall);
  const curved = length > wall.width + 1e-6;
  const center = curved ? wallArcLengthFromOffset(wall, opening.offsetFromWallCenter) : opening.offsetFromWallCenter;
  return { half: length / 2, center, curved };
}

function openingForWall(opening: OpeningObject, wall: WallObject): SceneOpening | null {
  if (
    ![opening.width, opening.height, opening.offsetFromWallCenter, opening.sillHeight].every(Number.isFinite) ||
    opening.width <= 0 || opening.height <= 0
  ) return null;
  const { half, center, curved } = openingRange(opening, wall);
  const left = Math.max(-half, center - opening.width / 2);
  const right = Math.min(half, center + opening.width / 2);
  const sillFromFloorMm = Math.max(0, opening.sillHeight);
  const sillFromWallBaseMm = Math.max(0, sillFromFloorMm - wall.elevationMm);
  const availableHeight = Math.max(0, wall.height - sillFromWallBaseMm);
  const heightMm = Math.min(opening.height, availableHeight);
  if (right <= left || heightMm <= 0) return null;
  const midpoint = (left + right) / 2;
  const offsetFromWallCenterMm = curved ? wallArcOffsetFromLength(wall, midpoint) : midpoint;
  let arc: SceneOpening["arc"];
  if (curved) {
    const startMm = wallArcOffsetFromLength(wall, left);
    const endMm = wallArcOffsetFromLength(wall, right);
    const a = getWallPoseAtOffset(wall, startMm);
    const b = getWallPoseAtOffset(wall, endMm);
    const c = getWallPoseAtOffset(wall, offsetFromWallCenterMm);
    const tangent = degToRad(c.rotation);
    const direction = degToRad(wall.rotation);
    arc = {
      startMm,
      endMm,
      walkStartMm: wallArcOffsetFromLength(wall, left + 35),
      walkEndMm: wallArcOffsetFromLength(wall, right - 35),
      yawRad: tangent - direction,
      localZMm: (c.x - wall.x) * Math.sin(direction) - (c.y - wall.y) * Math.cos(direction),
      frameInsetMm: ((a.x + b.x) / 2 - c.x) * Math.sin(tangent) -
        ((a.y + b.y) / 2 - c.y) * Math.cos(tangent),
      frameWidthMm: Math.hypot(b.x - a.x, b.y - a.y),
    };
  }

  return {
    id: opening.id,
    type: opening.type,
    name: opening.name,
    widthMm: right - left,
    heightMm,
    sillFromFloorMm,
    sillFromWallBaseMm,
    offsetFromWallCenterMm,
    ...(arc ? { arc } : {}),
    doorSwing: opening.doorSwing,
    styleId: opening.styleId,
    frameColor: opening.frameColor,
    reflectionDataUrl: opening.reflectionDataUrl,
    wallDepthMm: wall.depth,
  };
}

function isValidWall(wall: WallObject): boolean {
  return [wall.x, wall.y, wall.width, wall.depth, wall.height, wall.elevationMm, wall.rotation].every(Number.isFinite) &&
    wall.width > 0 && wall.depth > 0 && wall.height > 0;
}

function isValidRoom(room: RoomObject): boolean {
  return [room.x, room.y, room.width, room.depth, room.elevationMm, room.rotation].every(Number.isFinite) &&
    room.width > 0 && room.depth > 0 &&
    (!room.polygonPoints || isSimplePolygon(room.polygonPoints));
}

function pointInsideRoom(point: Point2D, room: RoomObject): boolean {
  const polygon = roomCorners(room);
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[index];
    const b = polygon[previous];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const projection = lengthSquared > 0
      ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared))
      : 0;
    if (Math.hypot(point.x - (a.x + projection * dx), point.y - (a.y + projection * dy)) <= 1) return true;
    const intersects = (a.y > point.y) !== (b.y > point.y) &&
      point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function roomCorners(room: RoomObject): Point2D[] {
  return roomFootprint(room);
}

function sameRoomFootprint(a: RoomObject, b: RoomObject): boolean {
  if (Math.abs(a.elevationMm - b.elevationMm) > 1) return false;
  return roomCorners(a).every((point) => pointInsideRoom(point, b)) &&
    roomCorners(b).every((point) => pointInsideRoom(point, a));
}

function roomCoversLoop(room: RoomObject, polygon: Point2D[]): boolean {
  if (Math.abs(room.elevationMm) > 1 || polygon.length < 3) return false;
  return polygon.every((point) => pointInsideRoom(point, room));
}

function addRotatedRectBounds(
  bounds: SceneBounds,
  xMm: number,
  yMm: number,
  floorElevationMm: number,
  elevationMm: number,
  widthMm: number,
  depthMm: number,
  heightMm: number,
  rotationRad: number
) {
  const cos = Math.cos(rotationRad);
  const sin = Math.sin(rotationRad);
  const centerX = xMm / 1000;
  const centerZ = -yMm / 1000;
  const halfWidth = widthMm / 2000;
  const halfDepth = depthMm / 2000;

  for (const x of [-halfWidth, halfWidth]) {
    for (const z of [-halfDepth, halfDepth]) {
      bounds.minX = Math.min(bounds.minX, centerX + x * cos + z * sin);
      bounds.maxX = Math.max(bounds.maxX, centerX + x * cos + z * sin);
      bounds.minZ = Math.min(bounds.minZ, centerZ - x * sin + z * cos);
      bounds.maxZ = Math.max(bounds.maxZ, centerZ - x * sin + z * cos);
    }
  }

  const bottom = (floorElevationMm + elevationMm) / 1000;
  bounds.minY = Math.min(bounds.minY, bottom);
  bounds.maxY = Math.max(bounds.maxY, bottom + Math.max(0, heightMm) / 1000);
}

function addPointBounds(bounds: SceneBounds, point: Point2D, elevationMm: number) {
  const x = point.x / 1000;
  const z = -point.y / 1000;
  const y = elevationMm / 1000;
  bounds.minX = Math.min(bounds.minX, x);
  bounds.maxX = Math.max(bounds.maxX, x);
  bounds.minY = Math.min(bounds.minY, y);
  bounds.maxY = Math.max(bounds.maxY, y);
  bounds.minZ = Math.min(bounds.minZ, z);
  bounds.maxZ = Math.max(bounds.maxZ, z);
}

function createBounds(): SceneBounds {
  return {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  };
}

function finalizeBounds(bounds: SceneBounds, floorElevationMm: number): SceneBounds {
  if (!Number.isFinite(bounds.minX)) {
    return {
      minX: -2,
      maxX: 2,
      minY: floorElevationMm / 1000,
      maxY: floorElevationMm / 1000 + 2.7,
      minZ: -2,
      maxZ: 2,
    };
  }
  if (bounds.maxX - bounds.minX < 1) {
    bounds.minX -= 0.5;
    bounds.maxX += 0.5;
  }
  if (bounds.maxZ - bounds.minZ < 1) {
    bounds.minZ -= 0.5;
    bounds.maxZ += 0.5;
  }
  if (bounds.maxY - bounds.minY < 1) bounds.maxY = bounds.minY + 1;
  return bounds;
}

export function deriveSceneModel({
  objects,
  layers,
  floors,
  activeFloorId,
  visibleFloorIds,
}: {
  objects: PlanObject[];
  layers: Layer[];
  floors: ProjectFloor[];
  activeFloorId: string;
  visibleFloorIds?: string[];
}): SceneModel {
  const activeFloor = floors.find((candidate) => candidate.id === activeFloorId) ?? floors[0];
  const visibleFloorSet = visibleFloorIds ? new Set(visibleFloorIds) : null;
  const includedFloors = visibleFloorSet
    ? floors.filter((floor) => visibleFloorSet.has(floor.id))
    : floors;
  const includedFloorIds = new Set(includedFloors.map((floor) => floor.id));
  const layerById = new Map(layers.map((layer) => [layer.id, layer] as const));
  const floorIds = new Set(floors.map((floor) => floor.id));
  const wallFloorById = new Map(
    objects.filter(isWallObject).map((wall) => [
      wall.id,
      wall.floorId && floorIds.has(wall.floorId) ? wall.floorId : activeFloor.id,
    ] as const)
  );
  const visibleObjects = objects.filter(
    (obj) => obj.visible && objectLayerIsVisible(obj, layerById)
  );
  const objectById = new Map(objects.map((object) => [object.id, object]));
  const electrical = visibleObjects.filter(isElectricalObject).flatMap((object) => {
    const id = getObjectFloorId(object, floorIds, activeFloor.id, wallFloorById);
    const floor = includedFloors.find((candidate) => candidate.id === id);
    return floor ? [{ object, floorElevationMm: floor.elevationMm }] : [];
  });
  const sceneFloorOpenings: SceneFloorOpening[] = visibleObjects
    .filter(isFloorOpeningObject)
    .filter((opening) =>
      [opening.x, opening.y, opening.width, opening.depth, opening.rotation].every(Number.isFinite) &&
      opening.width > 0 && opening.depth > 0 &&
      (opening.shape !== "polygon" || (opening.polygonPoints?.length ?? 0) >= 3)
    )
    .map((opening) => {
      const floorId = opening.floorId && floorIds.has(opening.floorId)
        ? opening.floorId
        : activeFloor.id;
      const targetFloor = floors.find((floor) => floor.id === floorId);
      const parentFloor = targetFloor?.parentFloorId
        ? floors.find((floor) => floor.id === targetFloor.parentFloorId)
        : undefined;
      const linkedStair = opening.linkedStaircaseId
        ? objectById.get(opening.linkedStaircaseId)
        : undefined;
      const linkedStairStructure = linkedStair && isStructureObject(linkedStair) && linkedStair.type === "stairs"
        ? linkedStair
        : undefined;
      const stairFloorId = linkedStair
        ? getObjectFloorId(linkedStair, floorIds, activeFloor.id, wallFloorById)
        : undefined;
      const stairFloor = stairFloorId
        ? floors.find((floor) => floor.id === stairFloorId)
        : undefined;
      const linkedStairFromFloor = linkedStairStructure?.fromFloorId
        ? floors.find((floor) => floor.id === linkedStairStructure.fromFloorId)
        : undefined;
      const linkedStairToFloor = linkedStairStructure?.toFloorId
        ? floors.find((floor) => floor.id === linkedStairStructure.toFloorId)
        : undefined;
      const linkedStairBottomMm = linkedStairFromFloor && linkedStairToFloor && linkedStairStructure
        ? Math.min(linkedStairFromFloor.elevationMm, linkedStairToFloor.elevationMm) + linkedStairStructure.elevationMm
        : stairFloor && linkedStairStructure
          ? stairFloor.elevationMm + linkedStairStructure.elevationMm
          : undefined;
      const linkedStairTopMm = linkedStairFromFloor && linkedStairToFloor
        ? Math.max(linkedStairFromFloor.elevationMm, linkedStairToFloor.elevationMm) + (linkedStairStructure?.elevationMm ?? 0)
        : linkedStairBottomMm !== undefined && linkedStairStructure
          ? linkedStairBottomMm + (linkedStairFromFloor?.floorToFloorHeightMm ?? stairFloor?.floorToFloorHeightMm ?? linkedStairStructure.height)
          : undefined;
      const parentCeilingMm = parentFloor
        ? parentFloor.elevationMm + parentFloor.defaultCeilingHeightMm
        : undefined;
      const crossesParentCeiling = opening.openingType === "staircase" && parentFloor &&
        linkedStairBottomMm !== undefined && linkedStairTopMm !== undefined &&
        linkedStairStructure &&
        parentCeilingMm! > linkedStairBottomMm && parentCeilingMm! < linkedStairTopMm;
      const points = floorOpeningPolygon(opening);
      return {
        id: opening.id,
        floorId,
        openingType: opening.openingType,
        shape: opening.shape,
        xMm: opening.x,
        yMm: opening.y,
        widthMm: opening.width,
        depthMm: opening.depth,
        rotationRad: degToRad(opening.rotation),
        points,
        associatedElementId: opening.associatedElementId,
        linkedStaircaseId: opening.linkedStaircaseId,
        surface: opening.surface ?? "floor",
        ceilingFloorId: opening.surface === "ceiling"
          ? floorId
          : crossesParentCeiling ? parentFloor.id : undefined,
      };
    });
  const showAutomaticFloors = (floor: ProjectFloor | undefined) =>
    usesAutomaticFloors(floor) && layerById.get("room-labels")?.visible !== false;
  const objectsByFloor = new Map<string, PlanObject[]>();
  for (const object of visibleObjects) {
    const id = getObjectFloorId(object, floorIds, activeFloor.id, wallFloorById);
    const group = objectsByFloor.get(id);
    if (group) group.push(object);
    else objectsByFloor.set(id, [object]);
  }
  const topologyByFloor = new Map<string, ReturnType<typeof computeWallTopology>>();
  const topologyFor = (id: string, walls: WallObject[]) => {
    let topology = topologyByFloor.get(id);
    if (!topology) {
      topology = computeWallTopology(walls);
      topologyByFloor.set(id, topology);
    }
    return topology;
  };
  const hasLayoutFootprint = (
    floorId: string,
    visited = new Set<string>(),
    includeRoomOutlines = false
  ): boolean => {
    if (visited.has(floorId)) return false;
    visited.add(floorId);
    const floorObjects = objectsByFloor.get(floorId) ?? [];
    const floor = floors.find((candidate) => candidate.id === floorId);
    if (floor?.slabSourceFloorId) {
      return hasLayoutFootprint(floor.slabSourceFloorId, visited, true);
    }
    const roomsOnFloor = floorObjects.filter(isRoomObject);
    if (roomsOnFloor.some((room) => room.floorSurfaceEnabled === true || includeRoomOutlines)) {
      return true;
    }
    if (!showAutomaticFloors(floor)) return false;
    const walls = floorObjects.filter(isWallObject).filter(isValidWall);
    const topology = topologyFor(floorId, walls);
    const assignments = assignWallLoopFootprints(roomsOnFloor, topology.loops);
    const matchedLoopIndexes = new Set([...assignments.values()].map((assignment) => assignment.loopIndex));
    return topology.loops.some((loop, loopIndex) =>
      !matchedLoopIndexes.has(loopIndex) && !roomsOnFloor.some((room) =>
        roomCoversLoop(room, loop.innerPolygon) || polygonsOverlap(roomCorners(room), loop.innerPolygon)
      )
    );
  };
  const floorSlabAboveBottomMm = new Map<string, number>();
  for (const upperFloor of floors) {
    if (!upperFloor.parentFloorId || !hasLayoutFootprint(upperFloor.id)) {
      continue;
    }
    const slabBottomMm = upperFloor.elevationMm - upperFloor.slabThicknessMm;
    const currentBottomMm = floorSlabAboveBottomMm.get(upperFloor.parentFloorId);
    if (currentBottomMm === undefined || slabBottomMm < currentBottomMm) {
      floorSlabAboveBottomMm.set(upperFloor.parentFloorId, slabBottomMm);
    }
  }
  const floorsWithVisibleSlabAbove = new Set(floorSlabAboveBottomMm.keys());
  const sceneWalls: SceneWall[] = [];
  const sceneRooms: SceneRoom[] = [];
  const loopFloors: SceneLoopFloor[] = [];
  const structuralSlabs: SceneStructuralSlab[] = [];
  const sceneFurniture: SceneFurniture[] = [];
  const sceneStructures: SceneStructure[] = [];
  const sceneLandscape: SceneLandscape[] = [];
  const diagnostics: SceneDiagnostic[] = [];

  for (const floor of floors) {
    const floorDiagnosticStart = diagnostics.length;
    const floorElevationMm = floor.elevationMm;
    const ceilingHeightMm = Number.isFinite(floor.defaultCeilingHeightMm) && floor.defaultCeilingHeightMm > 0
      ? floor.defaultCeilingHeightMm
      : 0;
    if (ceilingHeightMm === 0) {
      diagnostics.push({
        id: `floor-ceiling:${floor.id}`,
        message: `Floor “${floor.name}” has an invalid default ceiling height; no ceiling surface was generated.`,
      });
    }
    const floorObjects = objectsByFloor.get(floor.id) ?? [];
    const sourceWalls = floorObjects.filter(isWallObject);
    const walls = sourceWalls.filter((wall) => {
      if (isValidWall(wall)) return true;
      diagnostics.push({
        id: `wall-dimensions:${wall.id}`,
        message: `Wall “${wall.name}” has invalid thickness, height, length, position, or rotation and was skipped in the 3D view.`,
      });
      return false;
    });
    const sourceRooms = floorObjects.filter(isRoomObject);
    const validRooms = sourceRooms.filter(isValidRoom);
    const wallTopology = topologyFor(floor.id, walls);
    const automaticFloorLoops = showAutomaticFloors(floor) ? wallTopology.loops : [];
    const wallAssignments = assignWallLoopFootprints(
      validRooms, wallTopology.loops,
    );
    const hasArcs = walls.some((wall) => wall.arcSagittaMm);
    const wallFootprints = new Map(validRooms.flatMap((room) => {
      const points = wallAssignments.get(room.id)?.points ?? (hasArcs ? recoverCurvedRoomPerimeter(room, walls) ?? followCurvedFloorEdges(room, walls) : undefined);
      return points ? [[room.id, points] as const] : [];
    }));
    const footprintFor = (room: RoomObject) => wallFootprints.get(room.id) ?? roomCorners(room);
    const rooms: RoomObject[] = [];
    for (const room of sourceRooms) {
      if (!isValidRoom(room)) {
        diagnostics.push({
          id: `room-dimensions:${room.id}`,
          message: `Room “${room.name}” has invalid dimensions and was skipped in the 3D view.`,
        });
      } else if (room.manualFloor && room.floorSurfaceEnabled && rooms.some((existing) =>
        !existing.manualFloor && existing.floorSurfaceEnabled && sameRoomFootprint(existing, room)
      )) {
        diagnostics.push({
          id: `duplicate-room-floor:${room.id}`,
          message: `Floor “${room.name}” exactly overlaps a room floor surface; the duplicate surface was skipped.`,
        });
      } else if (room.manualFloor && room.floorSurfaceEnabled && rooms.some((existing) => {
        if (!existing.manualFloor || !existing.floorSurfaceEnabled) return false;
        if (sameRoomFootprint(existing, room)) return true;
        const currentFootprint = footprintFor(room);
        const existingFootprint = footprintFor(existing);
        return polygonsOverlap(currentFootprint, existingFootprint) &&
          !floorFitsInside(currentFootprint, existingFootprint) &&
          !floorFitsInside(existingFootprint, currentFootprint);
      })) {
        const duplicateIndex = rooms.findIndex((existing) =>
          existing.manualFloor && existing.floorSurfaceEnabled && sameRoomFootprint(existing, room)
        );
        if (duplicateIndex >= 0) {
          rooms.splice(duplicateIndex, 1);
          rooms.push(room);
          diagnostics.push({
            id: `duplicate-manual-floor:${room.id}`,
            message: `Overlapping floor surfaces were deduplicated so their textures do not flicker.`,
          });
          continue;
        }
        diagnostics.push({
          id: `overlapping-manual-floor:${room.id}`,
          message: `Floor “${room.name}” partially overlaps another floor surface and was skipped to prevent 3D flicker. Draw a contained finish region instead.`,
        });
      } else if (!room.manualFloor && rooms.some((existing) =>
        !existing.manualFloor && (sameRoomFootprint(existing, room) || polygonsOverlap(footprintFor(existing), footprintFor(room)))
      )) {
        diagnostics.push({
          id: `duplicate-room-floor:${room.id}`,
          message: `Room “${room.name}” overlaps another explicit room; its duplicate floor and ceiling surfaces were skipped.`,
        });
      } else {
        rooms.push(room);
      }
    }
    const openings = floorObjects.filter(isOpeningObject);
    const furnitureObjects = floorObjects.filter(isFurnitureObject);
    const structureObjects = floorObjects.filter(isStructureObject);
    const landscapeObjects = floorObjects.filter(isLandscapeObject);

    const wallById = new Map(walls.map((wall) => [wall.id, wall]));
    const openingsByWall = new Map<string, SceneOpening[]>();
    for (const opening of openings) {
      if (!opening.hostWallId) {
        diagnostics.push({
          id: `opening-detached:${opening.id}`,
          message: `${opening.type} “${opening.name}” is detached from a wall and was not cut into the 3D wall geometry.`,
        });
        continue;
      }
      const host = wallById.get(opening.hostWallId);
      if (!host) {
        diagnostics.push({
          id: `opening-host:${opening.id}`,
          message: `${opening.type} “${opening.name}” references an unavailable or invalid host wall and was omitted from the 3D view.`,
        });
        continue;
      }
      const { half, center } = openingRange(opening, host);
      const openingStart = center - opening.width / 2;
      const openingEnd = center + opening.width / 2;
      if (
        ![opening.width, opening.height, opening.offsetFromWallCenter, opening.sillHeight].every(Number.isFinite) ||
        Math.abs(opening.offsetFromWallCenter) > host.width / 2 + 0.001 ||
        openingStart < -half - 0.001 || openingEnd > half + 0.001 ||
        opening.sillHeight + opening.height > host.elevationMm + host.height
      ) {
        diagnostics.push({
          id: `opening-bounds:${opening.id}`,
          message: `${opening.type} “${opening.name}” exceeds the valid bounds of its host wall; the rendered opening was clipped safely.`,
        });
      }
      const sceneOpening = openingForWall(opening, host);
      if (!sceneOpening) {
        diagnostics.push({
          id: `opening-invalid:${opening.id}`,
          message: `${opening.type} “${opening.name}” has invalid dimensions and was omitted from the 3D view.`,
        });
        continue;
      }
      const group = openingsByWall.get(host.id) ?? [];
      group.push(sceneOpening);
      openingsByWall.set(host.id, group);
    }

    for (let index = rooms.length - 1; index >= 0; index -= 1) {
      const room = rooms[index];
      if (!room.manualFloor || !room.floorSurfaceEnabled) continue;
      const roomFootprint = footprintFor(room);
      const partiallyOverlapsRoomSurface = rooms.some((candidate) =>
        candidate.id !== room.id && candidate.floorSurfaceEnabled === true &&
        polygonsOverlap(roomFootprint, footprintFor(candidate)) &&
        !floorFitsInside(roomFootprint, footprintFor(candidate)) &&
        !floorFitsInside(footprintFor(candidate), roomFootprint)
      );
      const partiallyOverlapsLoop = automaticFloorLoops.some((loop) =>
        polygonsOverlap(roomFootprint, loop.innerPolygon) &&
        !floorFitsInside(roomFootprint, loop.innerPolygon) &&
        !floorFitsInside(loop.innerPolygon, roomFootprint)
      );
      if (partiallyOverlapsRoomSurface || partiallyOverlapsLoop) {
        rooms.splice(index, 1);
        diagnostics.push({
          id: `overlapping-floor-surface:${room.id}`,
          message: `Floor “${room.name}” partially overlaps another floor surface and was skipped to prevent 3D flicker. Draw a contained finish region instead.`,
        });
      }
    }
    const floorRegionParentByRoomId = new Map<string, string>();
    const floorSurfaceRooms = rooms.filter((room) => room.floorSurfaceEnabled === true);
    for (const region of floorSurfaceRooms) {
      const regionFootprint = footprintFor(region);
      // A structural room touching a wall may be a mezzanine with an open void.
      // Only drawn finishes may share a boundary with their parent slab.
      const fitsParent = (parent: Point2D[]) => region.manualFloor
        ? isSmallerFinish(regionFootprint, parent)
        : isPolygonContained(regionFootprint, parent);
      const roomParents = floorSurfaceRooms
        .filter((candidate) => candidate.id !== region.id &&
          Math.abs(candidate.elevationMm - region.elevationMm) <= 1 &&
          fitsParent(footprintFor(candidate)))
        .sort((a, b) => Math.abs(signedPolygonArea(roomCorners(a))) - Math.abs(signedPolygonArea(roomCorners(b))));
      const explicitRoomParent = roomParents.find((candidate) => candidate.id === region.floorRegionParentId);
      const roomParent = explicitRoomParent ?? roomParents[0];
      if (roomParent) {
        floorRegionParentByRoomId.set(region.id, roomParent.id);
        continue;
      }

      const loopParents = automaticFloorLoops
        .map((loop) => ({ id: `${floor.id}:${loop.id}`, points: loop.innerPolygon }))
        .filter((loop) => Math.abs(region.elevationMm) <= 1 &&
          fitsParent(loop.points))
        .sort((a, b) => Math.abs(signedPolygonArea(a.points)) - Math.abs(signedPolygonArea(b.points)));
      const explicitLoopParent = loopParents.find((candidate) => candidate.id === region.floorRegionParentId);
      const loopParent = explicitLoopParent ?? loopParents[0];
      if (loopParent) floorRegionParentByRoomId.set(region.id, loopParent.id);
    }
    const matchedWallLoopIndexes = new Set(rooms.map((room) => wallAssignments.get(room.id)?.loopIndex));
    const hasUnclaimedLoopSurface = automaticFloorLoops.some((loop, loopIndex) =>
      !matchedWallLoopIndexes.has(loopIndex) && !rooms.some((room) =>
        polygonsOverlap(footprintFor(room), loop.innerPolygon)
      )
    );
    const hasFloorSurface = rooms.some((room) => room.floorSurfaceEnabled === true) || hasUnclaimedLoopSurface;
    const allTopologySegments = [...wallTopology.renderByWallId.values()].flatMap((render) => render.subSegments);
    const endpointKey = (point: Point2D) => `${point.x}:${point.y}`;
    const segmentsByEndpoint = new Map<string, typeof allTopologySegments>();
    for (const segment of allTopologySegments) {
      for (const point of [segment.start, segment.end]) {
        const key = endpointKey(point);
        const matches = segmentsByEndpoint.get(key) ?? [];
        matches.push(segment);
        segmentsByEndpoint.set(key, matches);
      }
    }
    const endpointIsFullyJoined = (
      wall: WallObject,
      segmentId: string,
      endpoint: Point2D,
      connected: boolean
    ) => {
      if (!connected) return false;
      const base = floorElevationMm + wall.elevationMm;
      const top = base + wall.height;
      return (segmentsByEndpoint.get(endpointKey(endpoint)) ?? []).some((candidate) => {
        if (candidate.subId === segmentId) return false;
        const candidateWall = wallById.get(candidate.parentWallId);
        if (!candidateWall) return false;
        const candidateBase = floorElevationMm + candidateWall.elevationMm;
        const candidateTop = candidateBase + candidateWall.height;
        return candidateBase <= base + 1 && candidateTop >= top - 1;
      });
    };
    sceneWalls.push(...walls.map((wall) => {
      const topologySegments = wallTopology.renderByWallId.get(wall.id)?.subSegments ?? [];
      const curved = getWallArcLength(wall) > wall.width + 1e-6;
      const minEdgeMm = curved ? 0.01 : 8;
      const segmentIsValid = (segment: typeof topologySegments[number]) => {
        const points = segment.polyPoints;
        const coordinatesValid = points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
        const startThickness = Math.hypot(points[0].x - points[3].x, points[0].y - points[3].y);
        const endThickness = Math.hypot(points[1].x - points[2].x, points[1].y - points[2].y);
        return coordinatesValid && segment.leftLengthMm >= minEdgeMm && segment.rightLengthMm >= minEdgeMm &&
          startThickness >= 1 && endThickness >= 1;
      };
      const segmentsAreValid = topologySegments.every(segmentIsValid);
      // A tiny bevel at a junction must not replace an entire curved wall
      // with a straight panel while its openings remain attached to the arc.
      const connectedSegments = segmentsAreValid ? topologySegments : curved
        ? (computeWallTopology([wall]).renderByWallId.get(wall.id)?.subSegments ?? []).filter(segmentIsValid)
        : [];
      const firstSegment = connectedSegments[0];
      const lastSegment = connectedSegments[connectedSegments.length - 1];
      if (connectedSegments.length === 0) {
        diagnostics.push({
          id: `wall-topology:${wall.id}`,
          message: `Wall “${wall.name}” has a degenerate or invalid wall intersection; a straight panel fallback was used.`,
        });
      }
      if (rooms.length > 0 && wall.height < ceilingHeightMm) {
        diagnostics.push({
          id: `wall-below-ceiling:${wall.id}`,
          message: `Wall “${wall.name}” is ${Math.round(ceilingHeightMm - wall.height)} mm shorter than the floor ceiling height. Wall and ceiling heights remain independent.`,
        });
      }
      const direction = degToRad(wall.rotation);
      const floorSlabEmbedMm = hasFloorSurface && Math.abs(wall.elevationMm) <= 1
        ? floor.slabThicknessMm
        : 0;
      const wallTopMm = wall.elevationMm + wall.height;
      const wallReachesRoomCeiling = Math.abs(wallTopMm - ceilingHeightMm) <= 1;
      const upperSlabBottomMm = floorSlabAboveBottomMm.get(floor.id);
      const ceilingSlabEmbedMm = hasFloorSurface && wallReachesRoomCeiling
        ? upperSlabBottomMm === undefined
          ? 0
          : Math.max(0, upperSlabBottomMm - floorElevationMm - wallTopMm)
        : 0;
      return {
        id: wall.id,
        floorId: floor.id,
        name: wall.name,
        xMm: wall.x,
        yMm: wall.y,
        floorElevationMm,
        elevationMm: wall.elevationMm,
        widthMm: wall.width,
        depthMm: wall.depth,
        heightMm: wall.height,
        floorSlabEmbedMm,
        ceilingSlabEmbedMm,
        rotationRad: degToRad(wall.rotation),
        material: wall.material,
        wallMaterial: wall.wallMaterial ? { ...wall.wallMaterial } : undefined,
        color: wall.color,
        startConnected: firstSegment
          ? endpointIsFullyJoined(wall, firstSegment.subId, firstSegment.start, firstSegment.startConnected)
          : false,
        endConnected: lastSegment
          ? endpointIsFullyJoined(wall, lastSegment.subId, lastSegment.end, lastSegment.endConnected)
          : false,
        curved: curved && connectedSegments.length > 1,
        renderSegments: connectedSegments.map((segment) => ({
          sourceStartMm:
            (segment.start.x - wall.x) * Math.cos(direction) +
            (segment.start.y - wall.y) * Math.sin(direction),
          sourceEndMm:
            (segment.end.x - wall.x) * Math.cos(direction) +
            (segment.end.y - wall.y) * Math.sin(direction),
          points: segment.polyPoints.map((point) => ({ ...point })) as SceneWallSegment["points"],
          startCenter: { ...segment.start },
          endCenter: { ...segment.end },
          startConnected: endpointIsFullyJoined(wall, segment.subId, segment.start, segment.startConnected),
          endConnected: endpointIsFullyJoined(wall, segment.subId, segment.end, segment.endConnected),
          startJunction: segment.startJunction,
          endJunction: segment.endJunction,
        })),
        openings: openingsByWall.get(wall.id) ?? [],
      };
    }));

    sceneRooms.push(...rooms.map((room) => ({
      id: room.id,
      floorId: floor.id,
      name: room.name,
      xMm: room.x,
      yMm: room.y,
      floorElevationMm,
      ceilingElevationMm: floorElevationMm + ceilingHeightMm,
      elevationMm: room.elevationMm,
      widthMm: room.width,
      depthMm: room.depth,
      rotationRad: degToRad(room.rotation),
      footprint: wallFootprints.get(room.id) ??
        (room.polygonPoints ? roomCorners(room) : undefined),
      floorMaterial: room.floorMaterial,
      floorTextureId: room.floorTextureId,
      floorSurfaceEnabled: room.floorSurfaceEnabled === true,
      manualFloor: room.manualFloor === true,
      floorRegionParentId: floorRegionParentByRoomId.get(room.id),
      fillColor: room.fillColor,
      slabThicknessMm: floor.slabThicknessMm,
      ceilingThicknessMm: floor.ceilingThicknessMm,
      slabInsetMm: floor.slabInsetMm,
      hasSlabAbove: floorsWithVisibleSlabAbove.has(floor.id),
    })));

    loopFloors.push(...automaticFloorLoops
      .filter((loop, loopIndex) => {
        if (matchedWallLoopIndexes.has(loopIndex)) return false;
        const loopFloorId = `${floor.id}:${loop.id}`;
        const overlappingRoom = rooms.find((room) =>
          floorRegionParentByRoomId.get(room.id) !== loopFloorId &&
          (polygonsOverlap(footprintFor(room), loop.innerPolygon) || floorFitsInside(loop.innerPolygon, footprintFor(room)))
        );
        if (overlappingRoom) {
          diagnostics.push({
            id: `duplicate-loop-floor:${floor.id}:${loop.id}`,
            message: `An enclosed wall loop on “${floor.name}” overlaps room “${overlappingRoom.name}”; its duplicate floor and ceiling surfaces were skipped.`,
          });
        }
        return !overlappingRoom;
      })
      .map((loop) => ({
        id: `${floor.id}:${loop.id}`,
        floorId: floor.id,
        name: "",
        centerXMm: loop.centroid.x,
        centerYMm: loop.centroid.y,
        floorElevationMm,
        ceilingElevationMm: floorElevationMm + ceilingHeightMm,
        points: loop.innerPolygon.map((point) => ({ ...point })),
        slabThicknessMm: floor.slabThicknessMm,
        ceilingThicknessMm: floor.ceilingThicknessMm,
        slabInsetMm: floor.slabInsetMm,
        hasSlabAbove: floorsWithVisibleSlabAbove.has(floor.id),
      })));

    sceneFurniture.push(...furnitureObjects.map((obj) => ({
      id: obj.id,
      floorId: floor.id,
      assetId: obj.assetId,
      name: obj.name,
      type: obj.type,
      shape: obj.shape,
      material: obj.material,
      color: obj.color,
      category: obj.category,
      subcategory: obj.subcategory,
      xMm: obj.x,
      yMm: obj.y,
      floorElevationMm,
      elevationMm: obj.elevationMm,
      widthMm: obj.width,
      depthMm: obj.depth,
      heightMm: obj.height,
      rotationRad: degToRad(obj.rotation),
    })));

    sceneStructures.push(...structureObjects
      .filter((obj) => obj.type !== "line")
      .map((obj) => {
        const fromFloor = obj.type === "stairs" && obj.fromFloorId
          ? floors.find((candidate) => candidate.id === obj.fromFloorId)
          : undefined;
        const toFloor = obj.type === "stairs" && obj.toFloorId
          ? floors.find((candidate) => candidate.id === obj.toFloorId)
          : undefined;
        const stairSourceFloor = fromFloor ?? floor;
        const stairHeightMm = obj.type === "stairs"
          ? (toFloor
            ? Math.abs(toFloor.elevationMm - stairSourceFloor.elevationMm)
            : stairSourceFloor.floorToFloorHeightMm ?? obj.height)
          : obj.height;
        return ({
        id: obj.id,
        floorId: floor.id,
        type: obj.type,
        material: obj.material,
        fillColor: obj.fillColor,
        xMm: obj.x,
        yMm: obj.y,
        floorElevationMm,
        elevationMm: obj.elevationMm,
        widthMm: obj.width,
        depthMm: obj.depth,
        heightMm: stairHeightMm,
        rotationRad: degToRad(obj.rotation),
        columnShape: obj.columnShape,
        columnFinish: obj.type === "column" && obj.columnFinish ? { ...obj.columnFinish } : undefined,
        stepCount: obj.stepCount,
        stairDirection: obj.stairDirection,
        stairShape: obj.stairShape,
        stepDepthMm: obj.stepDepthMm,
        landingCount: obj.landingCount,
        fromFloorId: obj.fromFloorId,
        toFloorId: obj.toFloorId,
        stairFinish: obj.type === "stairs" ? obj.stairFinish : undefined,
        spiralOuterRadiusMm: obj.type === "stairs" ? obj.spiralOuterRadiusMm : undefined,
        spiralInnerRadiusMm: obj.type === "stairs" ? obj.spiralInnerRadiusMm : undefined,
        spiralTurns: obj.type === "stairs" ? obj.spiralTurns : undefined,
        clockwise: obj.type === "stairs" ? obj.clockwise : undefined,
        treadThicknessMm: obj.type === "stairs" ? obj.treadThicknessMm : undefined,
        centralPoleEnabled: obj.type === "stairs" ? obj.centralPoleEnabled : undefined,
        centralPoleRadiusMm: obj.type === "stairs" ? obj.centralPoleRadiusMm : undefined,
        centralPoleMaterial: obj.type === "stairs" ? obj.centralPoleMaterial : undefined,
        outerRailingEnabled: obj.type === "stairs" ? obj.outerRailingEnabled : undefined,
        leftRailingEnabled: obj.type === "stairs" ? obj.leftRailingEnabled : undefined,
        rightRailingEnabled: obj.type === "stairs" ? obj.rightRailingEnabled : undefined,
        innerRailingEnabled: obj.type === "stairs" ? obj.innerRailingEnabled : undefined,
        railingStyle: obj.type === "stairs" ? obj.railingStyle : undefined,
        railingMaterial: obj.type === "stairs" ? obj.railingMaterial : undefined,
        railingColor: obj.type === "stairs" ? obj.railingColor : undefined,
        glassOpacity: obj.type === "stairs" ? obj.glassOpacity : undefined,
        railingHeightMm: obj.type === "stairs" ? obj.railingHeightMm : undefined,
        balusterSpacingMm: obj.type === "stairs" ? obj.balusterSpacingMm : undefined,
        handrailThicknessMm: obj.type === "stairs" ? obj.handrailThicknessMm : undefined,
        openingAuto: obj.type === "stairs" ? obj.openingAuto : undefined,
        openingClearanceMm: obj.type === "stairs" ? obj.openingClearanceMm : undefined,
        stairOpeningShape: obj.type === "stairs" ? obj.stairOpeningShape : undefined,
      });
      }));

    sceneLandscape.push(...landscapeObjects.map((obj) => ({
      id: obj.id,
      floorId: floor.id,
      name: obj.name,
      type: obj.type,
      shape: obj.shape,
      color: obj.color,
      xMm: obj.x,
      yMm: obj.y,
      floorElevationMm,
      elevationMm: obj.elevationMm,
      widthMm: obj.width,
      depthMm: obj.depth,
      heightMm: obj.height,
      rotationRad: degToRad(obj.rotation),
      points: obj.points?.map((point) => ({ ...point })),
    })));
    if (!includedFloorIds.has(floor.id)) diagnostics.length = floorDiagnosticStart;
  }

  // Hidden upper storeys still define the underside visible from the floor below.
  for (const targetFloor of floors) {
    if (!targetFloor.slabSourceFloorId) continue;
    let sourceFloorId = targetFloor.slabSourceFloorId;
    const visited = new Set<string>([targetFloor.id]);
    while (!visited.has(sourceFloorId)) {
      visited.add(sourceFloorId);
      const sourceFloor = floors.find((floor) => floor.id === sourceFloorId);
      if (!sourceFloor?.slabSourceFloorId) break;
      sourceFloorId = sourceFloor.slabSourceFloorId;
    }
    const sourceRooms = sceneRooms.filter((room) => room.floorId === sourceFloorId && !room.floorRegionParentId);
    const sourceLoops = loopFloors.filter((loop) => loop.floorId === sourceFloorId);
    const finishFootprints = sceneRooms
      .filter((room) => room.floorId === targetFloor.id && room.floorSurfaceEnabled && room.manualFloor && !room.floorRegionParentId)
      .map((room) => room.footprint ?? rectanglePolygon(
        room.xMm,
        room.yMm,
        room.widthMm,
        room.depthMm,
        room.rotationRad * 180 / Math.PI
      ));
    const appendStructuralSlab = (slab: SceneStructuralSlab, footprint: Point2D[]) => {
      const insetFootprint = slab.insetMm > 0 ? insetPolygon(footprint, slab.insetMm) : footprint;
      const usableFootprint = insetFootprint.length >= 3 && insetFootprint.every((point) =>
        Number.isFinite(point.x) && Number.isFinite(point.y)
      ) ? insetFootprint : footprint;
      // A manual floor fully covering an inherited slab replaces it. A
      // contained manual floor becomes a finish region, so its mesh fills a
      // matching cutout instead of z-fighting with the structural slab.
      if (finishFootprints.some((finish) => floorFitsInside(usableFootprint, finish))) return;
      structuralSlabs.push({
        ...slab,
        finishRegions: finishFootprints.filter((finish) => floorFitsInside(finish, usableFootprint)),
      });
    };
    for (const room of sourceRooms) {
      const footprint = room.footprint ?? rectanglePolygon(
        room.xMm,
        room.yMm,
        room.widthMm,
        room.depthMm,
        room.rotationRad * 180 / Math.PI
      );
      appendStructuralSlab({
        id: `${targetFloor.id}:slab:${room.id}`,
        floorId: targetFloor.id,
        floorElevationMm: targetFloor.elevationMm,
        thicknessMm: targetFloor.slabThicknessMm,
        insetMm: targetFloor.slabInsetMm,
        ...(room.footprint
          ? { points: room.footprint.map((point) => ({ ...point })) }
          : {
              xMm: room.xMm,
              yMm: room.yMm,
              widthMm: room.widthMm,
              depthMm: room.depthMm,
              rotationRad: room.rotationRad,
            }),
      }, footprint);
    }
    for (const loop of sourceLoops) {
      appendStructuralSlab({
        id: `${targetFloor.id}:slab:${loop.id}`,
        floorId: targetFloor.id,
        floorElevationMm: targetFloor.elevationMm,
        thicknessMm: targetFloor.slabThicknessMm,
        insetMm: targetFloor.slabInsetMm,
        points: loop.points.map((point) => ({ ...point })),
      }, loop.points);
    }
  }

  const slabFootprintsByFloor = new Map<string, Point2D[][]>();
  const addSlabFootprint = (floorId: string, points: Point2D[], insetMm: number) => {
    const perimeter = insetMm > 0 ? insetPolygon(points, insetMm) : points;
    if (perimeter.length < 3 || !perimeter.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) {
      return;
    }
    const footprints = slabFootprintsByFloor.get(floorId) ?? [];
    footprints.push(perimeter);
    slabFootprintsByFloor.set(floorId, footprints);
  };
  for (const room of sceneRooms.filter((candidate) => candidate.floorSurfaceEnabled)) {
    addSlabFootprint(
      room.floorId,
      room.footprint ?? rectanglePolygon(room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI),
      room.slabInsetMm
    );
  }
  for (const loop of loopFloors) addSlabFootprint(loop.floorId, loop.points, loop.slabInsetMm);
  for (const slab of structuralSlabs) {
    const points = slab.xMm !== undefined && slab.yMm !== undefined &&
      slab.widthMm !== undefined && slab.depthMm !== undefined
      ? rectanglePolygon(slab.xMm, slab.yMm, slab.widthMm, slab.depthMm, (slab.rotationRad ?? 0) * 180 / Math.PI)
      : slab.points ?? [];
    addSlabFootprint(slab.floorId, points, slab.insetMm);
  }
  for (const opening of sceneFloorOpenings) {
    if (!includedFloorIds.has(opening.floorId)) continue;
    const candidateFootprints = slabFootprintsByFloor.get(opening.floorId) ?? [];
    if (!candidateFootprints.some((footprint) => isPolygonContained(opening.points, footprint))) {
      diagnostics.push({
        id: `floor-opening-footprint:${opening.id}`,
        message: `Floor opening “${opening.id}” is not fully inside a slab perimeter on its floor; it remains saved, and no slab area was removed.`,
      });
    }
  }

  // A ceiling is a finish on the underside of a floor slab, not another
  // extrusion. Use the same outline and cuts as the floor above, including
  // inherited slabs; leave setbacks and the storey under the roof open.
  const ceilingSurfaces: SceneCeilingSurface[] = [];
  const roomOutline = (room: SceneRoom) => room.footprint ?? rectanglePolygon(
    room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI
  );
  for (const upper of floors) {
    const below = floors.find((floor) => floor.id === upper.parentFloorId);
    if (!below || !includedFloorIds.has(below.id) || upper.elevationMm <= below.elevationMm) continue;
    const addCeiling = (id: string, footprint: Point2D[], insetMm: number, undersideMm: number, regions: Point2D[][] = [], fallback = false) => {
      if (footprint.length < 3 || undersideMm <= below.elevationMm) return;
      const inset = insetMm > 0 ? insetPolygon(footprint, insetMm) : footprint;
      const perimeter = inset.length >= 3 && inset.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)) ? inset : footprint;
      const holes = [...regions];
      for (const opening of sceneFloorOpenings) {
        const matches = opening.surface !== "ceiling" && opening.floorId === upper.id ||
          fallback && opening.surface === "ceiling" && opening.floorId === below.id;
        if (matches && isPolygonContained(opening.points, perimeter) &&
          !holes.some((hole) => isPolygonContained(opening.points, hole))) {
          holes.push(opening.points);
        }
      }
      ceilingSurfaces.push({
        id: `${below.id}:ceiling:${id}`,
        floorId: below.id,
        undersideMm,
        footprint,
        insetMm,
        holes,
        previewOnly: fallback,
        visibleFromAbove: fallback || !includedFloorIds.has(upper.id),
        textureId: below.ceilingTextureId,
      });
    };
    const before = ceilingSurfaces.length;
    const bottom = upper.elevationMm - upper.slabThicknessMm;
    const upperRooms = sceneRooms.filter((room) => room.floorId === upper.id && room.floorSurfaceEnabled);
    const regionsFor = (id: string) => upperRooms.filter((room) => room.floorRegionParentId === id).map(roomOutline);
    for (const room of upperRooms) {
      addCeiling(room.id, roomOutline(room), room.slabInsetMm, bottom + room.elevationMm, regionsFor(room.id));
    }
    for (const loop of loopFloors.filter((loop) => loop.floorId === upper.id)) {
      addCeiling(loop.id, loop.points, loop.slabInsetMm, bottom, regionsFor(loop.id));
    }
    for (const slab of structuralSlabs.filter((slab) => slab.floorId === upper.id)) {
      const points = slab.points ?? rectanglePolygon(
        slab.xMm ?? 0, slab.yMm ?? 0, slab.widthMm ?? 0, slab.depthMm ?? 0, (slab.rotationRad ?? 0) * 180 / Math.PI
      );
      addCeiling(slab.id, points, slab.insetMm, slab.floorElevationMm - slab.thicknessMm, slab.finishRegions);
    }
    if (ceilingSurfaces.length === before && showAutomaticFloors(upper)) {
      // A deliberately blank upper level has no structural footprint yet.
      // Preview only the finish over the enclosed spaces beneath it.
      for (const room of sceneRooms.filter((room) => room.floorId === below.id && !room.manualFloor)) {
        addCeiling(room.id, roomOutline(room), room.slabInsetMm, bottom, [], true);
      }
      for (const loop of loopFloors.filter((loop) => loop.floorId === below.id)) {
        addCeiling(loop.id, loop.points, loop.slabInsetMm, bottom, [], true);
      }
    }
  }

  const visibleWalls = sceneWalls.filter((wall) => includedFloorIds.has(wall.floorId));
  const visibleRooms = sceneRooms.filter((room) => includedFloorIds.has(room.floorId));
  const visibleLoopFloors = loopFloors.filter((loop) => includedFloorIds.has(loop.floorId));
  const visibleStructuralSlabs = structuralSlabs.filter((slab) => includedFloorIds.has(slab.floorId));
  const visibleFurniture = sceneFurniture.filter((item) => includedFloorIds.has(item.floorId));
  const visibleStructures = sceneStructures.filter((item) => includedFloorIds.has(item.floorId));
  const visibleLandscape = sceneLandscape.filter((item) => includedFloorIds.has(item.floorId));

  const namedRooms = visibleRooms.map((room, index) => ({
    ...room,
    name: /^Room(?:\s+\d+)?$/i.test(room.name.trim()) ? `Room ${index + 1}` : room.name,
  }));
  const namedLoopFloors = visibleLoopFloors.map((loop, index) => ({
    ...loop,
    name: `Room ${namedRooms.length + index + 1}`,
  }));

  const bounds = createBounds();
  // Also frame an electrical-only plan, even if all its points sit outside the current room outlines.
  for (const { object, floorElevationMm } of electrical) {
    addPointBounds(bounds, object, floorElevationMm);
    addPointBounds(bounds, object, floorElevationMm + object.elevationMm);
  }
  for (const wall of visibleWalls) {
    const base = wall.floorElevationMm + wall.elevationMm;
    if (wall.curved) {
      for (const segment of wall.renderSegments) for (const point of segment.points) {
        addPointBounds(bounds, point, base);
        addPointBounds(bounds, point, base + wall.heightMm);
      }
    } else {
      addRotatedRectBounds(bounds, wall.xMm, wall.yMm, base, 0, wall.widthMm, wall.depthMm, wall.heightMm, wall.rotationRad);
    }
  }
  for (const room of namedRooms) {
    if (room.footprint?.length) {
      const floorBottom = room.floorElevationMm + room.elevationMm - room.slabThicknessMm;
      for (const point of room.footprint) {
        addPointBounds(bounds, point, floorBottom);
        addPointBounds(bounds, point, room.floorElevationMm + room.elevationMm);
      }
    } else {
      addRotatedRectBounds(
        bounds,
        room.xMm,
        room.yMm,
        room.floorElevationMm,
        room.elevationMm,
        room.widthMm,
        room.depthMm,
        Math.max(0, room.ceilingElevationMm - room.floorElevationMm - room.elevationMm),
        room.rotationRad
      );
      bounds.minY = Math.min(
        bounds.minY,
        (room.floorElevationMm + room.elevationMm - room.slabThicknessMm) / 1000
      );
    }
  }
  for (const item of visibleFurniture) {
    addRotatedRectBounds(bounds, item.xMm, item.yMm, item.floorElevationMm, item.elevationMm, item.widthMm, item.depthMm, item.heightMm, item.rotationRad);
  }
  for (const item of visibleStructures) {
    addRotatedRectBounds(bounds, item.xMm, item.yMm, item.floorElevationMm, item.elevationMm, item.widthMm, item.depthMm, item.heightMm, item.rotationRad);
  }
  for (const item of visibleLandscape) {
    addRotatedRectBounds(bounds, item.xMm, item.yMm, item.floorElevationMm, item.elevationMm, item.widthMm, item.depthMm, item.heightMm, item.rotationRad);
  }
  for (const loop of namedLoopFloors) {
    for (const point of loop.points) {
      addPointBounds(bounds, point, loop.floorElevationMm - loop.slabThicknessMm);
    }
  }
  for (const ceiling of ceilingSurfaces) {
    for (const point of ceiling.footprint) addPointBounds(bounds, point, ceiling.undersideMm);
  }
  for (const slab of visibleStructuralSlabs) {
    if (
      slab.xMm !== undefined && slab.yMm !== undefined && slab.widthMm !== undefined &&
      slab.depthMm !== undefined
    ) {
      addRotatedRectBounds(
        bounds,
        slab.xMm,
        slab.yMm,
        slab.floorElevationMm - slab.thicknessMm,
        0,
        slab.widthMm,
        slab.depthMm,
        slab.thicknessMm,
        slab.rotationRad ?? 0
      );
    } else {
      for (const point of slab.points ?? []) {
        addPointBounds(bounds, point, slab.floorElevationMm - slab.thicknessMm);
        addPointBounds(bounds, point, slab.floorElevationMm);
      }
    }
  }

  const fences: SceneFence[] = visibleObjects.filter((object): object is FenceObject => object.type === "fence")
    .filter((object) => includedFloorIds.has(object.floorId ?? activeFloor.id))
    .map((object) => ({ object,
      floorElevationMm: floors.find((floor) => floor.id === (object.floorId ?? activeFloor.id))?.elevationMm ?? 0,
      locked: object.locked || Boolean(layerById.get(object.layerId)?.locked) }));
  for (const { object, floorElevationMm } of fences) for (const point of fenceWorldPath(object)) {
    const pad = object.thicknessMm / 2;
    addPointBounds(bounds, { x: point.x - pad, y: point.y - pad }, floorElevationMm + object.elevationMm);
    addPointBounds(bounds, { x: point.x + pad, y: point.y + pad }, floorElevationMm + object.elevationMm + object.height + 40);
  }

  const exteriors: SceneExterior[] = visibleObjects.filter(isExteriorObject)
    .filter((object) => includedFloorIds.has(object.floorId ?? activeFloor.id))
    .map((object) => {
      const floorElevationMm = floors.find((floor) => floor.id === (object.floorId ?? activeFloor.id))?.elevationMm ?? 0;
      return { object, locked: object.locked || Boolean(layerById.get(object.layerId)?.locked), floorElevationMm, baseElevationMm: exteriorBaseElevation(object, objects, floors, activeFloorId) };
    });
  for (const { object, floorElevationMm, baseElevationMm } of exteriors) {
    const overhang = object.type === "roof" ? object.overhangMm : 0;
    const outline = offsetPolygon(exteriorWorldOutline(object), -overhang);
    const rise = object.type === "roof"
      ? (["flat-concrete", "timber-deck", "pergola"].includes(object.roofStyle) ? 0 :
        (object.roofStyle === "shed" || object.roofStyle === "metal-sheet" ? object.depth + overhang*2 : (object.roofStyle === "gable" && object.ridgeAxis ? (object.ridgeAxis === "x" ? object.depth : object.width) : Math.min(object.width,object.depth))/2 + overhang) * Math.tan(object.pitchDeg*Math.PI/180))
      : terraceHasRailing(object, floorElevationMm) ? object.railingHeightMm : 0;
    for (const point of outline) {
      addPointBounds(bounds,point,baseElevationMm-object.height);
      addPointBounds(bounds,point,baseElevationMm+rise);
    }
  }

  return {
    fences,
    exteriors: clipDrawnSlabs(exteriors, namedRooms, namedLoopFloors, visibleStructuralSlabs, sceneFloorOpenings, floors, visibleObjects, activeFloor.id),
    floorId: activeFloor.id,
    floorName: includedFloors.length === 0
      ? "No floors"
      : includedFloors.length === floors.length
        ? (floors.length > 1 ? "All floors" : activeFloor.name)
        : includedFloors.length === 1
          ? includedFloors[0].name
          : `${includedFloors.length} floors`,
    floorElevationMm: activeFloor.elevationMm,
    walls: visibleWalls,
    rooms: namedRooms,
    loopFloors: namedLoopFloors,
    structuralSlabs: visibleStructuralSlabs,
    ceilingSurfaces,
    floorOpenings: sceneFloorOpenings,
    furniture: visibleFurniture,
    electrical,
    structures: visibleStructures,
    landscape: visibleLandscape,
    diagnostics,
    bounds: finalizeBounds(bounds, includedFloors[0]?.elevationMm ?? activeFloor.elevationMm),
  };
}
