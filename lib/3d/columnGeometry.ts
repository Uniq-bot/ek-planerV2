import { BoxGeometry, CylinderGeometry, type BufferGeometry } from "three";

/** Store UVs in metres, so resizing a pillar reveals more pattern instead of stretching it. */
export function createColumnGeometry(width: number, height: number, depth: number, round: boolean): BufferGeometry {
  const diameter = Math.min(width, depth);
  const geometry = round
    ? new CylinderGeometry(diameter / 2, diameter / 2, height, 24)
    : new BoxGeometry(width, height, depth);
  const uv = geometry.getAttribute("uv");
  const indices = geometry.getIndex()!;
  const faceSizes = round
    ? [[Math.PI * diameter, height], [diameter, diameter], [diameter, diameter]]
    : [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]];
  for (const [i, group] of geometry.groups.entries()) {
    const [u, v] = faceSizes[i];
    const vertices = new Set<number>();
    for (let j = group.start; j < group.start + group.count; j++) vertices.add(indices.getX(j));
    for (const vertex of vertices) uv.setXY(vertex, uv.getX(vertex) * u, uv.getY(vertex) * v);
  }
  return geometry;
}
