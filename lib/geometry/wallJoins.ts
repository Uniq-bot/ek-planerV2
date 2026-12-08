import type { Point2D, WallObject, WallMaterial } from "@/types/objects";

import { distanceBetween, polygonAreaMm2, polygonCentroid } from "./math";
import { getWallEndpoints } from "./wall";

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

function projectEndpointOntoSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { t: number; dist: number; point: Point2D } | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return null;
  const rawT = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  if (rawT <= 0.005 || rawT >= 0.995) return null;
  const proj = { x: a.x + rawT * dx, y: a.y + rawT * dy };
  const dist = distanceBetween(p, proj);
  if (dist <= ENDPOINT_MERGE_TOLERANCE_MM) {
    return { t: rawT, dist, point: proj };
  }
  return null;
}

/**
 * Splits intersecting or T-junction walls virtually at their planar crossing points
 * without mutating the underlying WallObjects in the project store.
 */
function splitWallsAtIntersections(walls: WallObject[]): SubWallSegment[] {
  const rawEndpoints = walls.map((w) => ({
    wall: w,
    ...getWallEndpoints(w),
  }));

  const splitParams = new Map<string, number[]>();
  for (const w of walls) {
    splitParams.set(w.id, [0, 1]);
  }

  for (let i = 0; i < rawEndpoints.length; i++) {
    const wi = rawEndpoints[i];
    const lenI = Math.max(1, distanceBetween(wi.start, wi.end));
    for (let j = i + 1; j < rawEndpoints.length; j++) {
      const wj = rawEndpoints[j];
      const lenJ = Math.max(1, distanceBetween(wj.start, wj.end));

      const precise = wi.wall.preciseWallEnds || wj.wall.preciseWallEnds;
      const toleranceMm = precise ? EXACT_WALL_ENDPOINT_TOLERANCE_MM : ENDPOINT_MERGE_TOLERANCE_MM;
      // Crossing / near-endpoint intersection
      const hit = segmentSegmentIntersection(
        wi.start,
        wi.end,
        wj.start,
        wj.end,
        toleranceMm
      );
      if (hit) {
        if (hit.t * lenI > toleranceMm && (1 - hit.t) * lenI > toleranceMm) {
          splitParams.get(wi.wall.id)!.push(hit.t);
        }
        if (hit.u * lenJ > toleranceMm && (1 - hit.u) * lenJ > toleranceMm) {
          splitParams.get(wj.wall.id)!.push(hit.u);
        }
      }

      if (precise) continue;
      // Explicit T-junction snaps if endpoint lies slightly within tolerance of the other wall
      for (const ep of [wi.start, wi.end]) {
        const proj = projectEndpointOntoSegment(ep, wj.start, wj.end);
        if (proj) splitParams.get(wj.wall.id)!.push(proj.t);
      }
      for (const ep of [wj.start, wj.end]) {
        const proj = projectEndpointOntoSegment(ep, wi.start, wi.end);
        if (proj) splitParams.get(wi.wall.id)!.push(proj.t);
      }
    }
  }

  const subSegments: SubWallSegment[] = [];
  for (const { wall, start, end } of rawEndpoints) {
    const len = Math.max(1, distanceBetween(start, end));
    const sorted = [...splitParams.get(wall.id)!].sort((a, b) => a - b);

    const splitToleranceMm = wall.preciseWallEnds ? EXACT_WALL_ENDPOINT_TOLERANCE_MM : 12;
    // Deduplicate nearly coincident split points.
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
      if (distanceBetween(p0, p1) < 8) continue;
      subSegments.push({
        subId: `${wall.id}#${k}`,
        parentWall: wall,
        start: p0,
        end: p1,
        depth: wall.depth,
        material: wall.material,
      });
    }
  }

  return subSegments;
}

function intersectOffsetLines(
  v: Point2D,
  n1: Point2D,
  d1: Point2D,
  h1: number,
  n2: Point2D,
  d2: Point2D,
  h2: number
): Point2D {
  const p1 = { x: v.x + n1.x * h1, y: v.y + n1.y * h1 };
  const p2 = { x: v.x + n2.x * h2, y: v.y + n2.y * h2 };

  const det = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(det) < 1e-3) {
    return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  }

  const rx = p2.x - p1.x;
  const ry = p2.y - p1.y;
  const t = (rx * d2.y - ry * d2.x) / det;
  const candidate = { x: p1.x + t * d1.x, y: p1.y + t * d1.y };

  const maxMiter = 4.5 * Math.max(h1, h2);
  const dist = distanceBetween(v, candidate);
  if (dist > maxMiter && dist > 1e-3) {
    const scale = maxMiter / dist;
    return {
      x: v.x + (candidate.x - v.x) * scale,
      y: v.y + (candidate.y - v.y) * scale,
    };
  }
  return candidate;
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

  const findOrAddCluster = (pt: Point2D, precise: boolean): number => {
    for (const c of clusters) {
      const toleranceMm = precise || c.precise ? EXACT_WALL_ENDPOINT_TOLERANCE_MM : ENDPOINT_MERGE_TOLERANCE_MM;
      if (distanceBetween(c.point, pt) <= toleranceMm) {
        c.precise ||= precise;
        return c.id;
      }
    }
    const id = clusters.length;
    clusters.push({ id, point: { ...pt }, precise, incidents: [] });
    return id;
  };

  for (const seg of segments) {
    const precise = seg.parentWall.preciseWallEnds === true;
    const startCluster = findOrAddCluster(seg.start, precise);
    const endCluster = findOrAddCluster(seg.end, precise);
    segEndpoints.set(seg.subId, {
      startCluster,
      endCluster,
      start: clusters[startCluster].point,
      end: clusters[endCluster].point,
    });

    if (startCluster === endCluster) continue;

    const pStart = clusters[startCluster].point;
    const pEnd = clusters[endCluster].point;
    const len = Math.max(1, distanceBetween(pStart, pEnd));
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
    });

    clusters[endCluster].incidents.push({
      seg,
      endKind: "end",
      otherClusterId: startCluster,
      angle: Math.atan2(-uy, -ux),
      dx: -ux,
      dy: -uy,
      halfThick: seg.depth / 2,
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
    const len = Math.max(1, distanceBetween(ep.start, ep.end));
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

  for (const cluster of clusters) {
    const n = cluster.incidents.length;
    if (n < 2) continue;

    for (let i = 0; i < n; i++) {
      const curr = cluster.incidents[i];
      const next = cluster.incidents[(i + 1) % n];

      const nCurrPlus = { x: -curr.dy, y: curr.dx };
      const nNextMinus = { x: next.dy, y: -next.dx };
      const miterPt = intersectOffsetLines(
        cluster.point,
        nCurrPlus,
        { x: curr.dx, y: curr.dy },
        curr.halfThick,
        nNextMinus,
        { x: next.dx, y: next.dy },
        next.halfThick
      );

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
    const wallInteriorSides: DetectedWallLoop["wallInteriorSides"] = [];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const edge of cycle) {
      const join = subGeomMap.get(edge.seg.subId)!;
      const isFwd = edge.key.endsWith(":fwd");
      const p1 = isFwd ? join.polyPoints[3] : join.polyPoints[1];
      const p2 = isFwd ? join.polyPoints[2] : join.polyPoints[0];
      const side = isFwd ? "right" : "left";

      innerPolygon.push(p1);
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
    const sortedSubs = [...uniqueSubIds].sort().join("|");
    loops.push({
      id: `loop-${sortedSubs}`,
      wallIds: parentIds,
      centerlinePolygon,
      innerPolygon,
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
