import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from "three";
import type { Point2D, RoofObject } from "@/types/objects";
import { exteriorLocalOutline, roofLocalCutout } from "@/lib/geometry/exterior";
import { offsetPolygon } from "@/lib/geometry/insetPolygon";
import { isPolygonContained, signedPolygonArea } from "@/lib/geometry/floorOpening";

interface Plane { x: number; y: number; c: number }
export interface RoofVertex extends Point2D { height: number }
const evaluate = (p: Point2D, plane: Plane) => p.x * plane.x + p.y * plane.y + plane.c;

function clip(points: Point2D[], plane: Plane): Point2D[] {
  const output: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const da = evaluate(a, plane), db = evaluate(b, plane);
    if (da <= 1e-6) output.push(a);
    if ((da < -1e-6 && db > 1e-6) || (da > 1e-6 && db < -1e-6)) {
      const t = da / (da - db);
      output.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return output;
}

function boundaryDistance(point: Point2D, points: Point2D[]): number {
  return Math.min(...points.map((a, i) => {
    const b = points[(i + 1) % points.length], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(point.x-a.x-t*dx, point.y-a.y-t*dy);
  }));
}

export function roofProfile(object: RoofObject) {
  const perimeter = offsetPolygon(exteriorLocalOutline(object), -object.overhangMm);
  const minX = Math.min(...perimeter.map((p) => p.x)), maxX = Math.max(...perimeter.map((p) => p.x));
  const minY = Math.min(...perimeter.map((p) => p.y)), maxY = Math.max(...perimeter.map((p) => p.y));
  const slope = Math.tan(object.pitchDeg * Math.PI / 180);
  const orientation = signedPolygonArea(perimeter) > 0 ? 1 : -1;
  const hipPlanes = perimeter.map((a, i) => {
    const b = perimeter[(i + 1) % perimeter.length], length = Math.hypot(b.x-a.x, b.y-a.y);
    const x = -(b.y-a.y)/length*orientation, y = (b.x-a.x)/length*orientation;
    return { x, y, c: -a.x*x-a.y*y };
  }).filter((plane, index, all) => all.findIndex((other) => Math.abs(plane.x-other.x)<1e-8 && Math.abs(plane.y-other.y)<1e-8 && Math.abs(plane.c-other.c)<1e-5) === index);
  const convex = hipPlanes.every((_, i) => perimeter.every((p) => evaluate(p, hipPlanes[i]) >= -1e-5));
  const alongY = object.ridgeAxis ? object.ridgeAxis === "x" : object.width >= object.depth;
  let planes: Plane[];
  if (object.roofStyle === "hip") planes = hipPlanes;
  else if (object.roofStyle === "gable") planes = alongY
    ? [{ x: 0, y: 1, c: -minY }, { x: 0, y: -1, c: maxY }]
    : [{ x: 1, y: 0, c: -minX }, { x: -1, y: 0, c: maxX }];
  else if (object.roofStyle === "shed" || object.roofStyle === "metal-sheet") planes = [{ x: 0, y: 1, c: -minY }];
  else planes = [{ x: 0, y: 0, c: 0 }];
  const approximateHip = object.roofStyle === "hip" && (!convex || perimeter.length > 24);
  const heightAt = (point: Point2D) => Math.max(0, approximateHip ? boundaryDistance(point, perimeter) : Math.min(...planes.map((p) => evaluate(point, p)))) * slope;
  return { perimeter, planes, heightAt, approximateHip };
}

/** Convex hip/gable roofs are split at their exact ridges; concave hip outlines use a refined boundary-distance surface. */
export function roofSurfaceFacets(object: RoofObject): RoofVertex[][] {
  const { perimeter, planes, heightAt, approximateHip } = roofProfile(object);
  const cutout = roofLocalCutout(object);
  const hole = isPolygonContained(cutout, perimeter) ? cutout : [];
  const indices = ShapeUtils.triangulateShape(
    perimeter.map(p => new Vector2(p.x, p.y)), hole.length ? [hole.map(p => new Vector2(p.x,p.y))] : [],
  );
  const vertices = [...perimeter, ...hole];
  const triangles = indices.map((face) => face.map((i) => vertices[i]));
  const polygons: Point2D[][] = [];
  if (approximateHip) {
    const refine = (triangle: Point2D[], depth: number) => {
      if (!depth) { polygons.push(triangle); return; }
      const [a,b,c] = triangle;
      const ab = { x:(a.x+b.x)/2, y:(a.y+b.y)/2 }, bc = { x:(b.x+c.x)/2, y:(b.y+c.y)/2 }, ca = { x:(c.x+a.x)/2, y:(c.y+a.y)/2 };
      [ [a,ab,ca], [ab,b,bc], [ca,bc,c], [ab,bc,ca] ].forEach((part) => refine(part, depth-1));
    };
    triangles.forEach((triangle) => refine(triangle, 4));
  } else {
    for (const triangle of triangles) for (let i = 0; i < planes.length; i++) {
      let polygon = triangle;
      for (let j = 0; j < planes.length && polygon.length >= 3; j++) {
        if (i === j) continue;
        const a = planes[i], b = planes[j];
        polygon = clip(polygon, { x:a.x-b.x, y:a.y-b.y, c:a.c-b.c });
      }
      if (polygon.length >= 3) polygons.push(polygon);
    }
  }
  return polygons.flatMap((polygon) => polygon.slice(1,-1).map((p,i) => [polygon[0],p,polygon[i+2]].map((p) => ({ ...p, height: heightAt(p) }))));
}

function geometryFromTriangles(triangles: RoofVertex[][]): BufferGeometry {
  const positions: number[] = [], uv: number[] = [];
  for (const triangle of triangles) for (const p of triangle) {
    positions.push(p.x/1000,p.height/1000,-p.y/1000); uv.push(p.x/1000,p.y/1000);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv,2)); geometry.computeVertexNormals();
  return geometry;
}

export function createRoofSurfaceGeometry(object: RoofObject): BufferGeometry {
  const top = roofSurfaceFacets(object);
  const geometry = geometryFromTriangles([...top, ...top.map((face) =>
    [...face].reverse().map((p) => ({ ...p, height: p.height - object.height })))]);
  if (object.undersideColor) {
    const topVertexCount = top.length * 3;
    geometry.addGroup(0, topVertexCount, 0);
    geometry.addGroup(topVertexCount, topVertexCount, 1);
  }
  return geometry;
}

export function createRoofEdgeGeometry(object: RoofObject, infill = false): BufferGeometry {
  const profile = roofProfile(object);
  const { heightAt } = profile;
  const planes = profile.approximateHip ? [] : profile.planes;
  const perimeter = infill ? exteriorLocalOutline(object) : profile.perimeter;
  const triangles: RoofVertex[][] = [];
  for (let i=0; i<perimeter.length; i++) {
    const a = perimeter[i], b = perimeter[(i+1)%perimeter.length];
    // Split fascia at all profile break points, including gable ridge crossings.
    const cuts = new Set([0,1]);
    for (let j=0;j<planes.length;j++) for (let k=j+1;k<planes.length;k++) {
      const plane = { x:planes[j].x-planes[k].x, y:planes[j].y-planes[k].y, c:planes[j].c-planes[k].c };
      const da=evaluate(a,plane), db=evaluate(b,plane), t=da/(da-db);
      if (t>0 && t<1 && Number.isFinite(t)) cuts.add(t);
    }
    const values = [...cuts].sort((a,b)=>a-b);
    for (let j=0;j<values.length-1;j++) {
      const p={ x:a.x+(b.x-a.x)*values[j], y:a.y+(b.y-a.y)*values[j] }, q={ x:a.x+(b.x-a.x)*values[j+1], y:a.y+(b.y-a.y)*values[j+1] };
      const pt={...p,height:Math.max(0,heightAt(p)-(infill?object.height:0))}, qt={...q,height:Math.max(0,heightAt(q)-(infill?object.height:0))};
      const pb={...p,height:infill?0:pt.height-object.height}, qb={...q,height:infill?0:qt.height-object.height};
      triangles.push([pt,qt,pb],[qt,qb,pb]);
    }
  }
  return geometryFromTriangles(triangles);
}

/** Even/odd scanline intersections keep slats inside concave pergola footprints. */
export function pergolaSlats(object: RoofObject): [Point2D,Point2D][] {
  const { perimeter } = roofProfile(object);
  const minY=Math.min(...perimeter.map((p)=>p.y)), maxY=Math.max(...perimeter.map((p)=>p.y));
  const count=Math.max(1,Math.min(500,Math.ceil((maxY-minY)/300)));
  const result: [Point2D,Point2D][]=[];
  for(let i=0;i<count;i++) {
    const y=minY+(i+0.5)*(maxY-minY)/count;
    const xs=perimeter.flatMap((a,j)=>{ const b=perimeter[(j+1)%perimeter.length]; return (a.y>y)!==(b.y>y) ? [a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)] : []; }).sort((a,b)=>a-b);
    for(let j=0;j+1<xs.length;j+=2) result.push([{x:xs[j],y},{x:xs[j+1],y}]);
  }
  return result;
}
