import type { Point2D, WallObject, WallMaterial } from "@/types/objects";

import { distanceBetween, polygonAreaMm2, polygonCentroid } from "./math";
import { getWallArcPoints } from "./wallArc";

export const ENDPOINT_MERGE_TOLERANCE_MM = 15;
export const EXACT_WALL_ENDPOINT_TOLERANCE_MM = 0.01;

export interface WallSubSegmentGeometry {
  subId: string;
  parentWallId: string;
  start: Point2D;
  end: Point2D;
  /** [startLeft, endLeft, endRight, startRight] in world mm */
  polyPoints: [Point2D, Point2D, Point2D, Point2D];
  /** Fill polygon including junction core vertices when degree >= 3 */
  fillPolygon: Point2D[];
  /** Exterior-only strokes when overlapping arms could not share a safe miter. */
  outlineEdges?: Array<[Point2D, Point2D]>;
  startConnected: boolean;
  endConnected: boolean;
  startJunction: boolean;
  endJunction: boolean;
  leftLengthMm: number;
  rightLengthMm: number;
}

export interface WallRenderGeometry {
  wallId: string;
  subSegments: WallSubSegmentGeometry[];
}

export interface DetectedWallLoop {
  id: string;
  wallIds: string[];
  centerlinePolygon: Point2D[];
  innerPolygon: Point2D[];
  /** Optional straight-sided reference for matching the pre-edit room to an arc. */
  chordPolygon?: Point2D[];
  areaMm2: number;
  centroid: Point2D;
  minSpanMm: number;
  /** For each sub-segment in the loop, its interior wall face and length */
  wallInteriorSides: Array<{
    wallId: string;
    subId: string;
    side: "left" | "right";
    p1: Point2D;
    p2: Point2D;
    lengthMm: number;
  }>;
}

interface SubWallSegment {
  subId: string;
  parentWall: WallObject;
  start: Point2D;
  end: Point2D;
  depth: number;
  material: WallMaterial;
  startPrecise: boolean;
  endPrecise: boolean;
}

interface VertexCluster {
  id: number;
  point: Point2D;
  precise: boolean;
  incidents: Array<{
    seg: SubWallSegment;
    endKind: "start" | "end";
    otherClusterId: number;
    angle: number;
    dx: number;
    dy: number;
    halfThick: number;
    spanLength: number;
  }>;
}

function segmentSegmentIntersection(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D,
  toleranceMm: number
): { t: number; u: number; point: Point2D } | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;

  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-6) return null;

  const rx = b1.x - a1.x;
  const ry = b1.y - a1.y;
  const t = (rx * dby - ry * dbx) / denom;
  const u = (rx * day - ry * dax) / denom;

  const lenA = Math.max(1, Math.hypot(dax, day));
  const lenB = Math.max(1, Math.hypot(dbx, dby));
  const epsA = toleranceMm / lenA;
  const epsB = toleranceMm / lenB;

  if (t >= -epsA && t <= 1 + epsA && u >= -epsB && u <= 1 + epsB) {
    const tc = Math.max(0, Math.min(1, t));
    return {
      t: tc,
      u: Math.max(0, Math.min(1, u)),
      point: { x: a1.x + tc * dax, y: a1.y + tc * day },
    };
  }
  return null;
}

interface RawWallSpan {
  wall: WallObject;
  key: string;
  arc: boolean;
  start: Point2D;
  end: Point2D;
  physicalStart: boolean;
  physicalEnd: boolean;
}

/** Join a real endpoint that touches a wall face, following its own direction. */
function extendEndpointToNearbyFace(
  endpoint: Point2D,
  otherEndpoint: Point2D,
  source: RawWallSpan,
  spans: RawWallSpan[],
): Point2D {
  const sourceLen = distanceBetween(endpoint, otherEndpoint);
  if (source.wall.preciseWallEnds || sourceLen <= EXACT_WALL_ENDPOINT_TOLERANCE_MM) return endpoint;
  const dx = (endpoint.x - otherEndpoint.x) / sourceLen;
  const dy = (endpoint.y - otherEndpoint.y) / sourceLen;
  let best: { point: Point2D; distance: number } | null = null;
  for (const target of spans) {
    if (source.wall.id === target.wall.id || target.wall.preciseWallEnds) continue;
    // The intersection is at most one wall depth plus the join tolerance
    // away, and must lie on the finite target span (within endpoint epsilon).
    const reach = target.wall.depth + ENDPOINT_MERGE_TOLERANCE_MM + EXACT_WALL_ENDPOINT_TOLERANCE_MM;
    if (endpoint.x < Math.min(target.start.x, target.end.x) - reach ||
        endpoint.x > Math.max(target.start.x, target.end.x) + reach ||
        endpoint.y < Math.min(target.start.y, target.end.y) - reach ||
        endpoint.y > Math.max(target.start.y, target.end.y) + reach) continue;
    const targetLen = distanceBetween(target.start, target.end);
    if (targetLen <= EXACT_WALL_ENDPOINT_TOLERANCE_MM) continue;
    const tx = (target.end.x - target.start.x) / targetLen;
    const ty = (target.end.y - target.start.y) / targetLen;
    const approaching = dy * tx - dx * ty;
    // Nearly parallel walls are not a face join: don't pull one onto the other.
    if (Math.abs(approaching) < 0.125) continue;
    const offset = (endpoint.y - target.start.y) * tx - (endpoint.x - target.start.x) * ty;
    if (Math.abs(offset) <= EXACT_WALL_ENDPOINT_TOLERANCE_MM ||
        Math.abs(offset) > target.wall.depth / 2 + ENDPOINT_MERGE_TOLERANCE_MM) continue;
    const travel = -offset / approaching;
    if (travel < -Math.min(sourceLen * 0.4, target.wall.depth / 2) ||
        travel > Math.min(target.wall.depth + ENDPOINT_MERGE_TOLERANCE_MM, sourceLen * 0.8 + ENDPOINT_MERGE_TOLERANCE_MM)) continue;
    const point = { x: endpoint.x + dx * travel, y: endpoint.y + dy * travel };
    const along = (point.x - target.start.x) * tx + (point.y - target.start.y) * ty;
    // A branch can meet the end of the face, including a split host wall.
    if (along < -EXACT_WALL_ENDPOINT_TOLERANCE_MM || along > targetLen + EXACT_WALL_ENDPOINT_TOLERANCE_MM) continue;
    const join = target.physicalStart && along <= ENDPOINT_MERGE_TOLERANCE_MM ? target.start
      : target.physicalEnd && targetLen - along <= ENDPOINT_MERGE_TOLERANCE_MM ? target.end
      : point;
    const distance = distanceBetween(endpoint, join);
    if (!best || distance < best.distance) best = { point: join, distance };
  }
  return best?.point ?? endpoint;
}

/**
 * Splits intersecting or T-junction walls virtually at their planar crossing points
 * without mutating the underlying WallObjects in the project store.
 */
function splitWallsAtIntersections(walls: WallObject[]): SubWallSegment[] {
  const spans: RawWallSpan[] = walls.flatMap((wall) => {
    const points = getWallArcPoints(wall);
    return points.slice(1).map((end, index) => ({
      wall, key: `${wall.id}#${index}`, arc: points.length > 2, start: points[index], end,
      physicalStart: index === 0, physicalEnd: index === points.length - 2,
    }));
  });
  const rawEndpoints = spans.map((span) => ({
    ...span,
    start: span.physicalStart ? extendEndpointToNearbyFace(span.start, span.end, span, spans) : span.start,
    end: span.physicalEnd ? extendEndpointToNearbyFace(span.end, span.start, span, spans) : span.end,
  }));

  const splitParams = new Map(rawEndpoints.map(({ key }) => [key, [0, 1]]));
  // Both segments may extend by the intersection tolerance at their ends.
  const bounds = rawEndpoints.map(({ start, end }) => ({
    minX: Math.min(start.x, end.x) - EXACT_WALL_ENDPOINT_TOLERANCE_MM,
    maxX: Math.max(start.x, end.x) + EXACT_WALL_ENDPOINT_TOLERANCE_MM,
    minY: Math.min(start.y, end.y) - EXACT_WALL_ENDPOINT_TOLERANCE_MM,
    maxY: Math.max(start.y, end.y) + EXACT_WALL_ENDPOINT_TOLERANCE_MM,
  }));

  for (let i = 0; i < rawEndpoints.length; i++) {
    const wi = rawEndpoints[i];
    const lenI = Math.max(1, distanceBetween(wi.start, wi.end));
    for (let j = i + 1; j < rawEndpoints.length; j++) {
      const a = bounds[i], b = bounds[j];
      if (a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY) continue;
      const wj = rawEndpoints[j];
      if (wi.wall.id === wj.wall.id) continue;
      const lenJ = Math.max(1, distanceBetween(wj.start, wj.end));

      // Intersect the actual spans. A virtual arc tessellation point must not
      // create a second intersection merely because it passes near another wall.
      const hit = segmentSegmentIntersection(
        wi.start,
        wi.end,
        wj.start,
        wj.end,
        EXACT_WALL_ENDPOINT_TOLERANCE_MM
      );
      if (hit) {
        if (hit.t * lenI > EXACT_WALL_ENDPOINT_TOLERANCE_MM && (1 - hit.t) * lenI > EXACT_WALL_ENDPOINT_TOLERANCE_MM) {
          splitParams.get(wi.key)!.push(hit.t);
        }
        if (hit.u * lenJ > EXACT_WALL_ENDPOINT_TOLERANCE_MM && (1 - hit.u) * lenJ > EXACT_WALL_ENDPOINT_TOLERANCE_MM) {
          splitParams.get(wj.key)!.push(hit.u);
        }
      }


    }
  }

  const subSegments: SubWallSegment[] = [];
  for (const { wall, key, arc, start, end, physicalStart, physicalEnd } of rawEndpoints) {
    const len = distanceBetween(start, end);
    const sorted = [...splitParams.get(key)!].sort((a, b) => a - b);

    const splitToleranceMm = EXACT_WALL_ENDPOINT_TOLERANCE_MM;
    // Merge numeric duplicates, not two distinct crossings near an arc vertex.
    const mergedT: number[] = [];
    for (const t of sorted) {
      if (
        mergedT.length === 0 ||
        (t - mergedT[mergedT.length - 1]) * len > splitToleranceMm
      ) {
        mergedT.push(t);
      }
    }
    if (mergedT[mergedT.length - 1] < 1) {
      if ((1 - mergedT[mergedT.length - 1]) * len <= splitToleranceMm) {
        mergedT[mergedT.length - 1] = 1;
      } else {
        mergedT.push(1);
      }
    }

    for (let k = 0; k < mergedT.length - 1; k++) {
      const t0 = mergedT[k];
      const t1 = mergedT[k + 1];
      const p0 = {
        x: start.x + (end.x - start.x) * t0,
        y: start.y + (end.y - start.y) * t0,
      };
      const p1 = {
        x: start.x + (end.x - start.x) * t1,
        y: start.y + (end.y - start.y) * t1,
      };
      if (distanceBetween(p0, p1) <= EXACT_WALL_ENDPOINT_TOLERANCE_MM) continue;
      subSegments.push({
        subId: arc ? `${key}:${k}` : `${wall.id}#${k}`,
        parentWall: wall,
        start: p0,
        end: p1,
        depth: wall.depth,
        material: wall.material,
        startPrecise: Boolean(wall.preciseWallEnds || !physicalStart || t0 > 0),
        endPrecise: Boolean(wall.preciseWallEnds || !physicalEnd || t1 < 1),
      });
    }
  }

  return subSegments;
}

type Incident = VertexCluster["incidents"][number];

function boundedJoinPoint(v: Point2D, current: Incident, next: Incident, degree: number): Point2D | null {
  const n1 = { x: -current.dy, y: current.dx };
  const n2 = { x: next.dy, y: -next.dx };
  const p1 = { x: n1.x * current.halfThick, y: n1.y * current.halfThick };
  const p2 = { x: n2.x * next.halfThick, y: n2.y * next.halfThick };
  const det = current.dx * next.dy - current.dy * next.dx;
  const dot = (a: Point2D, b: Point2D) => a.x * b.x + a.y * b.y;
  const radiusLimit = (degree === 2 ? 5 : 3) * Math.max(current.halfThick, next.halfThick);
  // Both ends of one short strip can be joined. Keep the two end cuts
  // disjoint instead of allowing them to cross and invert the wall quad.
  const lengthLimit = (arm: Incident) => 0.45 * arm.spanLength;
  const dir1 = { x: current.dx, y: current.dy };
  const dir2 = { x: next.dx, y: next.dy };
  if (Math.abs(det) >= 0.001) {
    const t = ((p2.x - p1.x) * next.dy - (p2.y - p1.y) * next.dx) / det;
    const miter = { x: p1.x + t * current.dx, y: p1.y + t * current.dy };
    if (Math.hypot(miter.x, miter.y) <= radiusLimit &&
        Math.abs(dot(miter, dir1)) <= lengthLimit(current) &&
        Math.abs(dot(miter, dir2)) <= lengthLimit(next)) {
      return { x: v.x + miter.x, y: v.y + miter.y };
    }
  }

  // A single replacement point pinches the entire wall like a triangle.
  // Keep independent full-width strips and hide the lines inside their union.
  if (Math.abs(det) < 0.001 && current.dx * next.dx + current.dy * next.dy < 0) {
    // A change of gauge is a step. Sharing an averaged vertex would taper
    // both wall faces over their entire lengths.
    if (Math.abs(current.halfThick - next.halfThick) > 0.001) return null;
    return { x: v.x + (p1.x + p2.x) / 2, y: v.y + (p1.y + p2.y) / 2 };
  }
  return null;
}

type OutlineEdge = [Point2D, Point2D];

function removeCoveredEdge(edge: OutlineEdge, polygon: Point2D[], owner: Point2D): OutlineEdge[] {
  const [a, b] = edge;
  const length = distanceBetween(a, b);
  if (length <= 0.01) return [];
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length;
  const signOut = (owner.x - a.x) * nx + (owner.y - a.y) * ny > 0 ? -1 : 1;
  // Probe just outside our outline. This removes coincident internal seams
  // while keeping a shared edge that is also the exterior of both walls.
  const probe = (point: Point2D) => ({ x: point.x + signOut * nx * 0.2, y: point.y + signOut * ny * 0.2 });
  const qa = probe(a), qb = probe(b);
  let winding = 0;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    winding += p.x * q.y - p.y * q.x;
  }
  const sign = Math.sign(winding);
  if (!sign) return [edge];
  let low = 0, high = 1;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    const dx = q.x - p.x, dy = q.y - p.y;
    const distance = (pt: Point2D) => sign * (dx * (pt.y - p.y) - dy * (pt.x - p.x)) - 0.01 * Math.hypot(dx, dy);
    const d0 = distance(qa), d1 = distance(qb);
    if (d0 < 0 && d1 < 0) return [edge];
    if (d0 < 0) low = Math.max(low, d0 / (d0 - d1));
    else if (d1 < 0) high = Math.min(high, d0 / (d0 - d1));
    if (low >= high) return [edge];
  }
  const point = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  return [
    ...(low > 1e-5 ? [[a, point(low)] as OutlineEdge] : []),
    ...(high < 1 - 1e-5 ? [[point(high), b] as OutlineEdge] : []),
  ];
}

function buildSubSegmentGraph(segments: SubWallSegment[]): {
  clusters: VertexCluster[];
  segEndpoints: Map<
    string,
    { startCluster: number; endCluster: number; start: Point2D; end: Point2D }
  >;
} {
  const clusters: VertexCluster[] = [];
  const segEndpoints = new Map<
    string,
    { startCluster: number; endCluster: number; start: Point2D; end: Point2D }
  >();

  const findOrAddCluster = (pt: Point2D, precise: boolean, opposite: Point2D): number => {
    const dx = opposite.x - pt.x;
    const dy = opposite.y - pt.y;
    const maxAdvance = 0.45 * (dx * dx + dy * dy);
    let closest: VertexCluster | null = null;
    let closestDistance = Infinity;
    for (const c of clusters) {
      const toleranceMm = precise || c.precise ? EXACT_WALL_ENDPOINT_TOLERANCE_MM : ENDPOINT_MERGE_TOLERANCE_MM;
      if (Math.abs(c.point.x - pt.x) > toleranceMm || Math.abs(c.point.y - pt.y) > toleranceMm) continue;
      const distance = distanceBetween(c.point, pt);
      const advance = (c.point.x - pt.x) * dx + (c.point.y - pt.y) * dy;
      if (distance <= toleranceMm && distance < closestDistance && advance <= maxAdvance) {
        closest = c;
        closestDistance = distance;
      }
    }
    if (closest) {
      closest.precise ||= precise;
      return closest.id;
    }
    const id = clusters.length;
    clusters.push({ id, point: { ...pt }, precise, incidents: [] });
    return id;
  };

  for (const seg of segments) {
    const startCluster = findOrAddCluster(seg.start, seg.startPrecise, seg.end);
    const endCluster = findOrAddCluster(seg.end, seg.endPrecise, seg.start);
    segEndpoints.set(seg.subId, {
      startCluster,
      endCluster,
      start: clusters[startCluster].point,
      end: clusters[endCluster].point,
    });

    if (startCluster === endCluster) continue;

    const pStart = clusters[startCluster].point;
    const pEnd = clusters[endCluster].point;
    const len = distanceBetween(pStart, pEnd);
    const ux = (pEnd.x - pStart.x) / len;
    const uy = (pEnd.y - pStart.y) / len;

    clusters[startCluster].incidents.push({
      seg,
      endKind: "start",
      otherClusterId: endCluster,
      angle: Math.atan2(uy, ux),
      dx: ux,
      dy: uy,
      halfThick: seg.depth / 2,
      spanLength: len,
    });

    clusters[endCluster].incidents.push({
      seg,
      endKind: "end",
      otherClusterId: startCluster,
      angle: Math.atan2(-uy, -ux),
      dx: -ux,
      dy: -uy,
      halfThick: seg.depth / 2,
      spanLength: len,
    });
  }

  for (const c of clusters) {
    c.incidents.sort((a, b) => a.angle - b.angle);
  }

  return { clusters, segEndpoints };
}

export interface ComputedWallTopology {
  renderByWallId: Map<string, WallRenderGeometry>;
  loops: DetectedWallLoop[];
}

export function computeWallTopology(walls: WallObject[]): ComputedWallTopology {
  const subSegments = splitWallsAtIntersections(walls);
  const { clusters, segEndpoints } = buildSubSegmentGraph(subSegments);
  const subGeomMap = new Map<string, WallSubSegmentGeometry>();

  for (const seg of subSegments) {
    const ep = segEndpoints.get(seg.subId)!;
    const len = distanceBetween(ep.start, ep.end);
    const ux = (ep.end.x - ep.start.x) / len;
    const uy = (ep.end.y - ep.start.y) / len;
    const lx = uy * (seg.depth / 2);
    const ly = -ux * (seg.depth / 2);

    const polyPoints: [Point2D, Point2D, Point2D, Point2D] = [
      { x: ep.start.x + lx, y: ep.start.y + ly },
      { x: ep.end.x + lx, y: ep.end.y + ly },
      { x: ep.end.x - lx, y: ep.end.y - ly },
      { x: ep.start.x - lx, y: ep.start.y - ly },
    ];

    subGeomMap.set(seg.subId, {
      subId: seg.subId,
      parentWallId: seg.parentWall.id,
      start: ep.start,
      end: ep.end,
      polyPoints,
      fillPolygon: [...polyPoints],
      startConnected: false,
      endConnected: false,
      startJunction: false,
      endJunction: false,
      leftLengthMm: len,
      rightLengthMm: len,
    });
  }

  const untrimmedJunctions = new Map<number, string[]>();
  for (const cluster of clusters) {
    const n = cluster.incidents.length;
    if (n < 2) continue;

    const miters = cluster.incidents.map((curr, i) =>
      boundedJoinPoint(cluster.point, curr, cluster.incidents[(i + 1) % n], n));
    if (miters.some((point) => !point)) {
      untrimmedJunctions.set(cluster.id, cluster.incidents.map(({ seg }) => seg.subId));
      // Clipping just one side of a two-wall corner creates a visibly tapering arm.
      if (n === 2) miters.fill(null);
    }
    for (let i = 0; i < n; i++) {
      const curr = cluster.incidents[i];
      const next = cluster.incidents[(i + 1) % n];
      const miterPt = miters[i];
      if (!miterPt) continue;

      const currGeom = subGeomMap.get(curr.seg.subId)!;
      if (curr.endKind === "start") {
        currGeom.polyPoints[3] = miterPt;
        currGeom.startConnected = true;
      } else {
        currGeom.polyPoints[1] = miterPt;
        currGeom.endConnected = true;
      }

      const nextGeom = subGeomMap.get(next.seg.subId)!;
      if (next.endKind === "start") {
        nextGeom.polyPoints[0] = miterPt;
        nextGeom.startConnected = true;
      } else {
        nextGeom.polyPoints[2] = miterPt;
        nextGeom.endConnected = true;
      }
    }
  }

  for (const seg of subSegments) {
    const geom = subGeomMap.get(seg.subId)!;
    const ep = segEndpoints.get(seg.subId)!;
    const startDegree = clusters[ep.startCluster].incidents.length;
    const endDegree = clusters[ep.endCluster].incidents.length;
    geom.startJunction = startDegree >= 3;
    geom.endJunction = endDegree >= 3;

    geom.leftLengthMm = distanceBetween(geom.polyPoints[0], geom.polyPoints[1]);
    geom.rightLengthMm = distanceBetween(geom.polyPoints[3], geom.polyPoints[2]);

    // When 3+ sub-segments meet at a T or X intersection, include the junction center vertex
    // in the fill polygon so every arm fills its wedge cleanly with no central hole.
    const fillPoly: Point2D[] = [geom.polyPoints[0], geom.polyPoints[1]];
    if (endDegree >= 3) fillPoly.push(ep.end);
    fillPoly.push(geom.polyPoints[2], geom.polyPoints[3]);
    if (startDegree >= 3) fillPoly.push(ep.start);
    geom.fillPolygon = fillPoly;
  }

  const strokeJunctions = new Map(untrimmedJunctions);
  for (const cluster of clusters) {
    if (cluster.incidents.length >= 3 && !strokeJunctions.has(cluster.id)) {
      strokeJunctions.set(cluster.id, cluster.incidents.map(({ seg }) => seg.subId));
    }
  }
  if (strokeJunctions.size) {
    for (const seg of subSegments) {
      const geom = subGeomMap.get(seg.subId)!;
      const endpoints = segEndpoints.get(seg.subId)!;
      const startNeighbors = strokeJunctions.get(endpoints.startCluster);
      const endNeighbors = strokeJunctions.get(endpoints.endCluster);
      if (!startNeighbors && !endNeighbors) continue;
      const neighborIds = new Set([...(startNeighbors ?? []), ...(endNeighbors ?? [])]);
      // An interior edge can cross several short facets of the other curve.
      const peerWalls = new Set([...neighborIds].map((id) => subGeomMap.get(id)?.parentWallId));
      for (const other of subSegments) {
        if (other.parentWall.id !== geom.parentWallId && peerWalls.has(other.parentWall.id)) {
          neighborIds.add(other.subId);
        }
      }
      neighborIds.delete(geom.subId);
      const [sl, el, er, sr] = geom.polyPoints;
      let strokes: OutlineEdge[] = [[sl, el], [sr, er]];
      const openStart = untrimmedJunctions.has(endpoints.startCluster);
      const openEnd = untrimmedJunctions.has(endpoints.endCluster);
      if (!geom.startConnected || openStart) strokes.push([sl, sr]);
      if (!geom.endConnected || openEnd) strokes.push([el, er]);
      const owner = { x: (geom.start.x + geom.end.x) / 2, y: (geom.start.y + geom.end.y) / 2 };
      for (const id of neighborIds) {
        const other = subGeomMap.get(id);
        if (other) strokes = strokes.flatMap((stroke) => removeCoveredEdge(stroke, other.polyPoints, owner));
      }
      geom.outlineEdges = strokes.filter(([a, b]) => distanceBetween(a, b) > 0.1);
      // The two strips don't share an end plane in this fallback. Close their
      // individual meshes instead of dropping an exposed end face in 3D.
      if (openStart) geom.startConnected = false;
      if (openEnd) geom.endConnected = false;
    }
  }

  const renderByWallId = new Map<string, WallRenderGeometry>();
  for (const wall of walls) {
    renderByWallId.set(wall.id, { wallId: wall.id, subSegments: [] });
  }
  for (const seg of subSegments) {
    renderByWallId
      .get(seg.parentWall.id)!
      .subSegments.push(subGeomMap.get(seg.subId)!);
  }

  const loops = extractClosedLoopsFromSegments(
    subSegments,
    clusters,
    segEndpoints,
    subGeomMap
  );

  return { renderByWallId, loops };
}

function signedAreaYDown(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return sum / 2;
}

function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInsidePolygon(pt: Point2D, poly: Point2D[]): boolean {
  return pointInPolygon(pt, poly);
}

function extractClosedLoopsFromSegments(
  subSegments: SubWallSegment[],
  clusters: VertexCluster[],
  segEndpoints: Map<
    string,
    { startCluster: number; endCluster: number; start: Point2D; end: Point2D }
  >,
  subGeomMap: Map<string, WallSubSegmentGeometry>
): DetectedWallLoop[] {
  if (subSegments.length < 3) return [];

  const degree = new Map<number, number>();
  for (const c of clusters) {
    degree.set(c.id, c.incidents.length);
  }

  const activeSubIds = new Set<string>(subSegments.map((s) => s.subId));
  let changed = true;
  while (changed) {
    changed = false;
    for (const seg of subSegments) {
      if (!activeSubIds.has(seg.subId)) continue;
      const ep = segEndpoints.get(seg.subId)!;
      if (
        ep.startCluster === ep.endCluster ||
        (degree.get(ep.startCluster) ?? 0) < 2 ||
        (degree.get(ep.endCluster) ?? 0) < 2
      ) {
        activeSubIds.delete(seg.subId);
        degree.set(
          ep.startCluster,
          Math.max(0, (degree.get(ep.startCluster) ?? 0) - 1)
        );
        degree.set(
          ep.endCluster,
          Math.max(0, (degree.get(ep.endCluster) ?? 0) - 1)
        );
        changed = true;
      }
    }
  }

  if (activeSubIds.size < 3) return [];

  interface HalfEdge {
    key: string;
    seg: SubWallSegment;
    from: number;
    to: number;
    angle: number;
    twinKey: string;
  }

  const outgoingByCluster = new Map<number, HalfEdge[]>();
  const halfEdgeByKey = new Map<string, HalfEdge>();

  for (const seg of subSegments) {
    if (!activeSubIds.has(seg.subId)) continue;
    const ep = segEndpoints.get(seg.subId)!;
    const pA = clusters[ep.startCluster].point;
    const pB = clusters[ep.endCluster].point;

    const fwdKey = `${seg.subId}:fwd`;
    const revKey = `${seg.subId}:rev`;

    const fwd: HalfEdge = {
      key: fwdKey,
      seg,
      from: ep.startCluster,
      to: ep.endCluster,
      angle: Math.atan2(pB.y - pA.y, pB.x - pA.x),
      twinKey: revKey,
    };
    const rev: HalfEdge = {
      key: revKey,
      seg,
      from: ep.endCluster,
      to: ep.startCluster,
      angle: Math.atan2(pA.y - pB.y, pA.x - pB.x),
      twinKey: fwdKey,
    };

    halfEdgeByKey.set(fwdKey, fwd);
    halfEdgeByKey.set(revKey, rev);

    if (!outgoingByCluster.has(fwd.from)) outgoingByCluster.set(fwd.from, []);
    if (!outgoingByCluster.has(rev.from)) outgoingByCluster.set(rev.from, []);
    outgoingByCluster.get(fwd.from)!.push(fwd);
    outgoingByCluster.get(rev.from)!.push(rev);
  }

  for (const list of outgoingByCluster.values()) {
    list.sort((a, b) => a.angle - b.angle);
  }

  const visited = new Set<string>();
  const loops: DetectedWallLoop[] = [];

  for (const startEdge of halfEdgeByKey.values()) {
    if (visited.has(startEdge.key)) continue;

    const cycle: HalfEdge[] = [];
    let curr: HalfEdge | undefined = startEdge;
    let safety = 0;

    while (curr && !visited.has(curr.key) && safety < halfEdgeByKey.size + 2) {
      visited.add(curr.key);
      cycle.push(curr);
      safety++;

      const outgoing = outgoingByCluster.get(curr.to);
      if (!outgoing || outgoing.length === 0) {
        curr = undefined;
        break;
      }
      const twinIdx = outgoing.findIndex((e) => e.key === curr!.twinKey);
      if (twinIdx === -1) {
        curr = undefined;
        break;
      }
      const nextIdx = (twinIdx - 1 + outgoing.length) % outgoing.length;
      curr = outgoing[nextIdx];
      if (curr.key === startEdge.key) break;
    }

    if (!curr || curr.key !== startEdge.key || cycle.length < 3) continue;

    const uniqueSubIds = new Set(cycle.map((e) => e.seg.subId));
    if (uniqueSubIds.size < 3) continue;

    const centerlinePolygon = cycle.map((e) => clusters[e.from].point);
    const signedArea = signedAreaYDown(centerlinePolygon);
    if (signedArea <= 5000) continue;

    const innerPolygon: Point2D[] = [];
    const faceStarts: Point2D[] = [];
    const wallInteriorSides: DetectedWallLoop["wallInteriorSides"] = [];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const [index, edge] of cycle.entries()) {
      const join = subGeomMap.get(edge.seg.subId)!;
      const isFwd = edge.key.endsWith(":fwd");
      const p1 = isFwd ? join.polyPoints[3] : join.polyPoints[1];
      const p2 = isFwd ? join.polyPoints[2] : join.polyPoints[0];
      const side = isFwd ? "right" : "left";

      faceStarts.push(p1);
      innerPolygon.push(p1);
      const next = cycle[(index + 1) % cycle.length];
      if (edge.seg.depth !== next.seg.depth) {
        const nextJoin = subGeomMap.get(next.seg.subId)!;
        const nextStart = nextJoin.polyPoints[next.key.endsWith(":fwd") ? 3 : 1];
        const axis = clusters[edge.to].point;
        const a = clusters[edge.from].point, b = clusters[next.to].point;
        const cross = (axis.x - a.x) * (b.y - axis.y) - (axis.y - a.y) * (b.x - axis.x);
        if (distanceBetween(p2, nextStart) > 0.001 &&
            Math.abs(cross) < 0.001 * distanceBetween(a, axis) * distanceBetween(axis, b)) {
          innerPolygon.push(p2);
        }
      }
      minX = Math.min(minX, p1.x);
      maxX = Math.max(maxX, p1.x);
      minY = Math.min(minY, p1.y);
      maxY = Math.max(maxY, p1.y);

      wallInteriorSides.push({
        wallId: edge.seg.parentWall.id,
        subId: edge.seg.subId,
        side,
        p1,
        p2,
        lengthMm: distanceBetween(p1, p2),
      });
    }

    const innerArea = polygonAreaMm2(innerPolygon);
    if (innerArea < 10_000) continue;

    const parentIds = [...new Set(cycle.map((e) => e.seg.parentWall.id))];
    // Keep identifiers for an unbranched curved side stable as sampling changes.
    const logicalSubs = new Set(cycle.map(({ seg }) =>
      /#\d+:\d+$/.test(seg.subId) ? `${seg.parentWall.id}#0` : seg.subId,
    ));
    const compactId = `loop-${[...logicalSubs].sort().join("|")}`;
    const isArcPart = (seg: SubWallSegment) => /#\d+:\d+$/.test(seg.subId);
    const chordPolygon = cycle.some(({ seg }) => isArcPart(seg))
      ? faceStarts.filter((_, index) => {
          const seg = cycle[index].seg;
          return !isArcPart(seg) || cycle[(index + cycle.length - 1) % cycle.length].seg.parentWall.id !== seg.parentWall.id;
        })
      : undefined;
    const loopId = loops.some((loop) => loop.id === compactId)
      ? `loop-${[...uniqueSubIds].sort().join("|")}`
      : compactId;
    loops.push({
      id: loopId,
      wallIds: parentIds,
      centerlinePolygon,
      innerPolygon,
      chordPolygon,
      areaMm2: innerArea,
      centroid: polygonCentroid(innerPolygon),
      minSpanMm: Math.min(maxX - minX, maxY - minY),
      wallInteriorSides,
    });
  }

  return loops;
}

/** Backwards-compatible wrapper for testing & single-topology inspection */
export function computeWallJoinGeometries(
  walls: WallObject[]
): Map<string, WallRenderGeometry> {
  return computeWallTopology(walls).renderByWallId;
}

export function detectClosedWallLoops(walls: WallObject[]): DetectedWallLoop[] {
  return computeWallTopology(walls).loops;
}
