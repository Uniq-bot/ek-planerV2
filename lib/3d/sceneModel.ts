import {
  isFurnitureObject,
  isLandscapeObject,
  isOpeningObject,
  isRoomObject,
  isStructureObject,
  isWallObject,
  type FurnitureObject,
  type LandscapeObject,
  type OpeningObject,
  type PlanObject,
  type Point2D,
  type RoomObject,
  type StructureObject,
  type WallMaterial,
  type WallObject,
} from "@/types/objects";
import type { Layer, ProjectFloor } from "@/types/project";
import { computeWallTopology, isPointInsidePolygon } from "@/lib/geometry/wallJoins";
import { degToRad } from "@/lib/geometry/math";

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
  wallDepthMm: number;
}

export interface SceneWall {
  id: string;
  name: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotationRad: number;
  material: WallMaterial;
  color?: string;
  startConnected: boolean;
  endConnected: boolean;
  openings: SceneOpening[];
}

export interface SceneRoom {
  id: string;
  name: string;
  xMm: number;
  yMm: number;
  floorElevationMm: number;
  elevationMm: number;
  widthMm: number;
  depthMm: number;
  rotationRad: number;
  floorMaterial: RoomObject["floorMaterial"];
  fillColor: string;
}

export interface SceneLoopFloor {
  id: string;
  floorElevationMm: number;
  points: Point2D[];
}

export interface SceneFurniture {
  id: string;
  name: string;
  type: FurnitureObject["type"];
  shape: FurnitureObject["shape"];
  material: FurnitureObject["material"];
  color: string;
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
  stepCount?: number;
  stairDirection?: StructureObject["stairDirection"];
}

export interface SceneLandscape {
  id: string;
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

export interface SceneModel {
  floorId: string;
  floorName: string;
  floorElevationMm: number;
  walls: SceneWall[];
  rooms: SceneRoom[];
  loopFloors: SceneLoopFloor[];
  furniture: SceneFurniture[];
  structures: SceneStructure[];
  landscape: SceneLandscape[];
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

function openingForWall(opening: OpeningObject, wall: WallObject): SceneOpening | null {
  const left = Math.max(-wall.width / 2, opening.offsetFromWallCenter - opening.width / 2);
  const right = Math.min(wall.width / 2, opening.offsetFromWallCenter + opening.width / 2);
  const sillFromFloorMm = Math.max(0, opening.sillHeight);
  const sillFromWallBaseMm = Math.max(0, sillFromFloorMm - wall.elevationMm);
  const availableHeight = Math.max(0, wall.height - sillFromWallBaseMm);
  const heightMm = Math.min(opening.height, availableHeight);
  if (right <= left || heightMm <= 0) return null;

  return {
    id: opening.id,
    type: opening.type,
    name: opening.name,
    widthMm: right - left,
    heightMm,
    sillFromFloorMm,
    sillFromWallBaseMm,
    offsetFromWallCenterMm: (left + right) / 2,
    doorSwing: opening.doorSwing,
    wallDepthMm: wall.depth,
  };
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
}: {
  objects: PlanObject[];
  layers: Layer[];
  floors: ProjectFloor[];
  activeFloorId: string;
}): SceneModel {
  const activeFloor = floors.find((candidate) => candidate.id === activeFloorId) ?? floors[0];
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
  const sceneWalls: SceneWall[] = [];
  const sceneRooms: SceneRoom[] = [];
  const loopFloors: SceneLoopFloor[] = [];
  const sceneFurniture: SceneFurniture[] = [];
  const sceneStructures: SceneStructure[] = [];
  const sceneLandscape: SceneLandscape[] = [];

  for (const floor of floors) {
    const floorElevationMm = floor.elevationMm;
    const floorObjects = visibleObjects.filter(
      (obj) => getObjectFloorId(obj, floorIds, activeFloor.id, wallFloorById) === floor.id
    );
    const walls = floorObjects.filter(isWallObject);
    const rooms = floorObjects.filter(isRoomObject);
    const openings = floorObjects.filter(isOpeningObject);
    const furnitureObjects = floorObjects.filter(isFurnitureObject);
    const structureObjects = floorObjects.filter(isStructureObject);
    const landscapeObjects = floorObjects.filter(isLandscapeObject);

    const wallById = new Map(walls.map((wall) => [wall.id, wall]));
    const openingsByWall = new Map<string, SceneOpening[]>();
    for (const opening of openings) {
      if (!opening.hostWallId) continue;
      const host = wallById.get(opening.hostWallId);
      if (!host) continue;
      const sceneOpening = openingForWall(opening, host);
      if (!sceneOpening) continue;
      const group = openingsByWall.get(host.id) ?? [];
      group.push(sceneOpening);
      openingsByWall.set(host.id, group);
    }

    const wallTopology = computeWallTopology(walls);
    sceneWalls.push(...walls.map((wall) => {
      const connectedSegments = wallTopology.renderByWallId.get(wall.id)?.subSegments ?? [];
      const firstSegment = connectedSegments[0];
      const lastSegment = connectedSegments[connectedSegments.length - 1];
      return {
        id: wall.id,
        name: wall.name,
        xMm: wall.x,
        yMm: wall.y,
        floorElevationMm,
        elevationMm: wall.elevationMm,
        widthMm: wall.width,
        depthMm: wall.depth,
        heightMm: wall.height,
        rotationRad: degToRad(wall.rotation),
        material: wall.material,
        color: wall.color,
        startConnected: firstSegment?.startConnected ?? false,
        endConnected: lastSegment?.endConnected ?? false,
        openings: openingsByWall.get(wall.id) ?? [],
      };
    }));

    sceneRooms.push(...rooms.map((room) => ({
      id: room.id,
      name: room.name,
      xMm: room.x,
      yMm: room.y,
      floorElevationMm,
      elevationMm: room.elevationMm,
      widthMm: room.width,
      depthMm: room.depth,
      rotationRad: degToRad(room.rotation),
      floorMaterial: room.floorMaterial,
      fillColor: room.fillColor,
    })));

    loopFloors.push(...wallTopology.loops
      .filter((loop) => !rooms.some((room) => isPointInsidePolygon({ x: room.x, y: room.y }, loop.innerPolygon)))
      .map((loop) => ({
        id: `${floor.id}:${loop.id}`,
        floorElevationMm,
        points: loop.innerPolygon.map((point) => ({ ...point })),
      })));

    sceneFurniture.push(...furnitureObjects.map((obj) => ({
      id: obj.id,
      name: obj.name,
      type: obj.type,
      shape: obj.shape,
      material: obj.material,
      color: obj.color,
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
      .map((obj) => ({
        id: obj.id,
        type: obj.type,
        material: obj.material,
        fillColor: obj.fillColor,
        xMm: obj.x,
        yMm: obj.y,
        floorElevationMm,
        elevationMm: obj.elevationMm,
        widthMm: obj.width,
        depthMm: obj.depth,
        heightMm: obj.height,
        rotationRad: degToRad(obj.rotation),
        columnShape: obj.columnShape,
        stepCount: obj.stepCount,
        stairDirection: obj.stairDirection,
      })));

    sceneLandscape.push(...landscapeObjects.map((obj) => ({
      id: obj.id,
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
  }

  const bounds = createBounds();
  for (const wall of sceneWalls) {
    addRotatedRectBounds(bounds, wall.xMm, wall.yMm, wall.floorElevationMm + wall.elevationMm, 0, wall.widthMm, wall.depthMm, wall.heightMm, wall.rotationRad);
  }
  for (const room of sceneRooms) {
    addRotatedRectBounds(bounds, room.xMm, room.yMm, room.floorElevationMm, room.elevationMm, room.widthMm, room.depthMm, 0, room.rotationRad);
  }
  for (const item of sceneFurniture) {
    addRotatedRectBounds(bounds, item.xMm, item.yMm, item.floorElevationMm, item.elevationMm, item.widthMm, item.depthMm, item.heightMm, item.rotationRad);
  }
  for (const item of sceneStructures) {
    addRotatedRectBounds(bounds, item.xMm, item.yMm, item.floorElevationMm, item.elevationMm, item.widthMm, item.depthMm, item.heightMm, item.rotationRad);
  }
  for (const item of sceneLandscape) {
    addRotatedRectBounds(bounds, item.xMm, item.yMm, item.floorElevationMm, item.elevationMm, item.widthMm, item.depthMm, item.heightMm, item.rotationRad);
  }
  for (const loop of loopFloors) {
    for (const point of loop.points) addPointBounds(bounds, point, loop.floorElevationMm);
  }

  return {
    floorId: activeFloor.id,
    floorName: floors.length > 1 ? "All floors" : activeFloor.name,
    floorElevationMm: activeFloor.elevationMm,
    walls: sceneWalls,
    rooms: sceneRooms,
    loopFloors,
    furniture: sceneFurniture,
    structures: sceneStructures,
    landscape: sceneLandscape,
    bounds: finalizeBounds(bounds, activeFloor.elevationMm),
  };
}
