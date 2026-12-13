import type { SceneModel, SceneWall } from "./sceneModel";
import { pointInPolygon, rectanglePolygon } from "@/lib/geometry/floorOpening";
import type { Point2D } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { stairWalkSurfaces } from "./walkStairs";

export const WALK_EYE_HEIGHT_MM = 1660;
const PLAYER_RADIUS_MM = 165;
const WALK_BODY_HEIGHT_MM = 1770;
export interface WalkBarrier {
  x: number;
  y: number;
  cos: number;
  sin: number;
  left: number;
  right: number;
  halfDepth: number;
}

export interface WalkLevel {
  elevationMm: number;
  barriers: WalkBarrier[];
  surfaces: Point2D[][];
  holes: Point2D[][];
  requiresSurface: boolean;
  limits: { minX: number; maxX: number; minY: number; maxY: number };
  spawn: Point2D;
}

/** Door leaves are open for the walkthrough. Windows and high/short cuts stay solid. */
export function walkWallBarriers(walls: SceneWall[], floorMm: number): WalkBarrier[] {
  return walls.flatMap((wall) => {
    const datum = wall.floorElevationMm + wall.elevationMm;
    if (datum + wall.heightMm + wall.ceilingSlabEmbedMm <= floorMm + 50 ||
      datum - wall.floorSlabEmbedMm >= floorMm + WALK_BODY_HEIGHT_MM) return [];

    const half = wall.widthMm / 2;
    const gaps = wall.openings.flatMap((opening) => {
      const sill = wall.floorElevationMm + opening.sillFromFloorMm;
      if (opening.type === "window" || sill > floorMm + 90 ||
        sill + opening.heightMm < floorMm + WALK_BODY_HEIGHT_MM) return [];
      const edge = 35;
      return [{
        left: Math.max(-half, opening.arc?.walkStartMm ?? opening.offsetFromWallCenterMm - opening.widthMm / 2 + edge),
        right: Math.min(half, opening.arc?.walkEndMm ?? opening.offsetFromWallCenterMm + opening.widthMm / 2 - edge),
      }];
    }).filter((gap) => gap.left < gap.right).sort((a, b) => a.left - b.left);

    const solidSpans = (left: number, right: number) => {
      const solids: Array<{ left: number; right: number }> = [];
      let cursor = left;
      for (const gap of gaps) {
        if (gap.left >= right) break;
        if (gap.right <= cursor) continue;
        if (gap.left > cursor) solids.push({ left: cursor, right: gap.left });
        cursor = Math.max(cursor, gap.right);
      }
      if (cursor < right) solids.push({ left: cursor, right });
      return solids;
    };
    if (wall.curved) return wall.renderSegments.flatMap(({ startCenter, endCenter, sourceStartMm, sourceEndMm }) => {
      const dx = endCenter.x - startCenter.x, dy = endCenter.y - startCenter.y;
      const span = Math.hypot(dx, dy);
      const sourceSpan = sourceEndMm - sourceStartMm;
      if (span <= 0 || sourceSpan <= 0) return [];
      const ratio = span / sourceSpan;
      return solidSpans(sourceStartMm, sourceEndMm).map(({ left, right }) => ({
        x: startCenter.x, y: startCenter.y, cos: dx / span, sin: dy / span,
        left: (left - sourceStartMm) * ratio,
        right: (right - sourceStartMm) * ratio,
        halfDepth: wall.depthMm / 2,
      }));
    });
    const base = { x: wall.xMm, y: wall.yMm, cos: Math.cos(wall.rotationRad),
      sin: Math.sin(wall.rotationRad), halfDepth: wall.depthMm / 2 };
    return solidSpans(-half, half).map((span) => ({ ...base, ...span }));
  });
}

function hitsWalkWall(barriers: WalkBarrier[], point: Point2D): boolean {
  return barriers.some((wall) => {
    const dx = point.x - wall.x, dy = point.y - wall.y;
    const along = dx * wall.cos + dy * wall.sin;
    const across = -dx * wall.sin + dy * wall.cos;
    const endDistance = Math.max(wall.left - along, along - wall.right, 0);
    const faceDistance = Math.max(Math.abs(across) - wall.halfDepth, 0);
    return Math.hypot(endDistance, faceDistance) < PLAYER_RADIUS_MM;
  });
}

export function canWalkAt(level: WalkLevel, point: Point2D): boolean {
  if (point.x < level.limits.minX || point.x > level.limits.maxX ||
      point.y < level.limits.minY || point.y > level.limits.maxY) return false;
  if (hitsWalkWall(level.barriers, point)) return false;
  return !level.requiresSurface || level.surfaces.length === 0 || onWalkSlab(level, point);
}

function onWalkSlab(level: WalkLevel, point: Point2D): boolean {
  const margin = PLAYER_RADIUS_MM * 0.65;
  return [[0, 0], [-margin, 0], [margin, 0], [0, -margin], [0, margin]].every(([dx, dy]) => {
    const sample = { x: point.x + dx, y: point.y + dy };
    return level.surfaces.some((polygon) => pointInPolygon(sample, polygon)) &&
      !level.holes.some((polygon) => pointInPolygon(sample, polygon));
  });
}

/** Substep long frames and slide along the wall instead of stopping diagonally. */
export function moveWalkPosition(level: WalkLevel, from: Point2D, dx: number, dy: number): Point2D {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 75));
  let next = from;
  for (let i = 0; i < steps; i++) {
    const x = { x: next.x + dx / steps, y: next.y };
    if (canWalkAt(level, x)) next = x;
    const y = { x: next.x, y: next.y + dy / steps };
    if (canWalkAt(level, y)) next = y;
  }
  return next;
}

export function buildWalkLevel(scene: SceneModel, floorId: string, elevationMm: number,
  groundElevationMm: number, preferred?: Point2D): WalkLevel {
  const rooms = scene.rooms.filter((room) => room.floorId === floorId);
  const roomsWithSurfaces = rooms.filter((room) => room.floorSurfaceEnabled);
  const loops = scene.loopFloors.filter((loop) => loop.floorId === floorId);
  const slabs = scene.structuralSlabs.filter((slab) => slab.floorId === floorId);
  const surfaces = [
    ...roomsWithSurfaces.map((room) => room.footprint ?? rectanglePolygon(room.xMm, room.yMm,
      room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI)),
    ...loops.map((loop) => loop.points),
    ...slabs.map((slab) => slab.points ?? rectanglePolygon(slab.xMm ?? 0, slab.yMm ?? 0,
      slab.widthMm ?? 0, slab.depthMm ?? 0, (slab.rotationRad ?? 0) * 180 / Math.PI)),
  ];
  const holes = scene.floorOpenings.filter((hole) => hole.floorId === floorId && hole.surface !== "ceiling")
    .map((hole) => hole.points);
  const firstRoom = rooms.find((room) => !room.manualFloor);
  const center = { x: (scene.bounds.minX + scene.bounds.maxX) * 500, y: -(scene.bounds.minZ + scene.bounds.maxZ) * 500 };
  const level = {
    elevationMm, barriers: walkWallBarriers(scene.walls, elevationMm), surfaces, holes,
    requiresSurface: elevationMm > groundElevationMm + 150,
    limits: { minX: scene.bounds.minX * 1000 - 6000, maxX: scene.bounds.maxX * 1000 + 6000,
      minY: -scene.bounds.maxZ * 1000 - 6000, maxY: -scene.bounds.minZ * 1000 + 6000 },
    spawn: preferred ?? (firstRoom ? { x: firstRoom.xMm, y: firstRoom.yMm } : center),
  };
  const candidates = [level.spawn, ...rooms.map((room) => ({ x: room.xMm, y: room.yMm })),
    ...surfaces.filter((polygon) => polygon.length).map((polygon) => ({
      x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
      y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length,
    })), center];
  for (const point of candidates) {
    for (const radius of [0, 350, 750, 1500, 2500]) {
      const directions = radius === 0 ? 1 : 12;
      for (let i = 0; i < directions; i++) {
        const angle = i * Math.PI * 2 / directions;
        const nearby = { x: point.x + radius * Math.cos(angle), y: point.y + radius * Math.sin(angle) };
        if (canWalkAt(level, nearby)) return { ...level, spawn: nearby };
      }
    }
  }
  return level;
}

export interface WalkPosition extends Point2D {
  floorId: string;
  elevationMm: number;
}

export function buildWalkWorld(scene: SceneModel, floors: ProjectFloor[]) {
  const groundElevation = Math.min(...floors.map((floor) => floor.elevationMm));
  const levels = floors.map((floor) => ({
    floor,
    level: buildWalkLevel(scene, floor.id, floor.elevationMm, groundElevation),
  }));
  const patches = scene.structures.flatMap(stairWalkSurfaces).map((tread) => ({
    ...tread, minX: Math.min(...tread.polygon.map((p) => p.x)), maxX: Math.max(...tread.polygon.map((p) => p.x)),
    minY: Math.min(...tread.polygon.map((p) => p.y)), maxY: Math.max(...tread.polygon.map((p) => p.y)),
  }));
  const barriers = new Map<number, WalkBarrier[]>();
  const barriersAt = (elevationMm: number) => {
    const key = Math.round(elevationMm);
    const cached = barriers.get(key);
    if (cached) return cached;
    const result = walkWallBarriers(scene.walls, key);
    barriers.set(key, result);
    return result;
  };
  return { scene, levels, patches, groundElevation, barriersAt };
}

export type WalkWorld = ReturnType<typeof buildWalkWorld>;

const MAX_STEP_MM = 335;
export function spawnInWalkWorld(world: WalkWorld, floorId: string, preferred?: Point2D): WalkPosition | null {
  const entry = world.levels.find(({ floor }) => floor.id === floorId);
  if (!entry) return null;
  const level = preferred ? buildWalkLevel(world.scene, floorId, entry.floor.elevationMm, world.groundElevation, preferred) : entry.level;
  return { ...level.spawn, floorId, elevationMm: entry.floor.elevationMm };
}

function walkWorldStep(world: WalkWorld, from: WalkPosition, point: Point2D): WalkPosition {
  const bounds = world.levels[0]?.level.limits;
  if (!bounds || point.x < bounds.minX || point.x > bounds.maxX || point.y < bounds.minY || point.y > bounds.maxY) return from;
  const reachable = (height: number) => Math.abs(height - from.elevationMm) <= MAX_STEP_MM;
  const treads = world.patches.filter((tread) =>
    point.x >= tread.minX && point.x <= tread.maxX && point.y >= tread.minY && point.y <= tread.maxY &&
    pointInPolygon(point, tread.polygon)
  );
  const supports: WalkPosition[] = [];
  for (const { floor, level } of world.levels) {
    const isSite = floor.elevationMm === world.groundElevation;
    if (reachable(floor.elevationMm) && (isSite || onWalkSlab(level, point) ||
      floor.id === from.floorId && level.surfaces.length === 0)) {
      supports.push({ ...point, elevationMm: floor.elevationMm, floorId: floor.id });
    }
  }
  for (const tread of treads) {
    if (reachable(tread.elevationMm)) supports.push({
      ...point, elevationMm: tread.elevationMm, floorId: from.floorId,
    });
  }
  supports.sort((a, b) => b.elevationMm - a.elevationMm);
  // The highest reachable support is authoritative. If a wall or tread
  // blocks that route, don't fall back to the floor underneath it.
  const next = supports[0];
  if (!next || hitsWalkWall(world.barriersAt(next.elevationMm), point) ||
      hitsWalkWall(world.barriersAt(from.elevationMm), point)) return from;
  if (treads.some((tread) => tread.elevationMm > next.elevationMm + MAX_STEP_MM &&
      tread.elevationMm - 50 < next.elevationMm + WALK_BODY_HEIGHT_MM)) return from;
  if (world.levels.some(({ floor, level }) => {
    const low = floor.elevationMm - floor.slabThicknessMm;
    return floor.elevationMm > next.elevationMm + 20 && low < next.elevationMm + WALK_BODY_HEIGHT_MM &&
      level.surfaces.some((polygon) => pointInPolygon(point, polygon)) &&
      !level.holes.some((polygon) => pointInPolygon(point, polygon));
  })) return from;
  return next;
}

export function moveWalkWorld(world: WalkWorld, from: WalkPosition, dx: number, dy: number): WalkPosition {
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 60));
  let position = from;
  for (let i = 0; i < count; i++) {
    if (dx) position = walkWorldStep(world, position, { x: position.x + dx / count, y: position.y });
    if (dy) position = walkWorldStep(world, position, { x: position.x, y: position.y + dy / count });
  }
  return position;
}
