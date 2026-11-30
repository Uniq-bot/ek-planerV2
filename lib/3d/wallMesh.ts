import { BufferGeometry, Float32BufferAttribute } from "three";
import type { SceneWall } from "./sceneModel";

type CellGrid = boolean[][];

function uniqueSorted(values: number[]): number[] {
  const sorted = values
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const unique: number[] = [];
  for (const value of sorted) {
    if (unique.length === 0 || Math.abs(value - unique[unique.length - 1]) > 0.01) {
      unique.push(value);
    }
  }
  return unique;
}

function isSolidAt(wall: SceneWall, s: number, y: number): boolean {
  return !wall.openings.some((opening) => {
    const left = opening.offsetFromWallCenterMm - opening.widthMm / 2;
    const right = opening.offsetFromWallCenterMm + opening.widthMm / 2;
    const bottom = opening.sillFromWallBaseMm;
    const top = bottom + opening.heightMm;
    return s > left && s < right && y > bottom && y < top;
  });
}

function addQuad(
  positions: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number]
) {
  positions.push(...a, ...b, ...c, ...a, ...c, ...d);
}

/**
 * Makes a watertight wall panel mesh with rectangular openings removed.
 * Coordinates are local to the wall centerline: X runs along the wall, Y is up,
 * and Z spans its thickness. The caller applies the world transform.
 */
export function createWallGeometry(wall: SceneWall): BufferGeometry {
  const halfWidth = wall.widthMm / 2;
  const halfDepth = wall.depthMm / 2;
  const sValues = [-halfWidth, halfWidth];
  const yValues = [0, Math.max(0, wall.heightMm)];

  for (const opening of wall.openings) {
    sValues.push(
      opening.offsetFromWallCenterMm - opening.widthMm / 2,
      opening.offsetFromWallCenterMm + opening.widthMm / 2
    );
    yValues.push(
      opening.sillFromWallBaseMm,
      opening.sillFromWallBaseMm + opening.heightMm
    );
  }

  const s = uniqueSorted(sValues.map((value) => Math.max(-halfWidth, Math.min(halfWidth, value))));
  const y = uniqueSorted(yValues.map((value) => Math.max(0, Math.min(wall.heightMm, value))));
  const columns = Math.max(0, s.length - 1);
  const rows = Math.max(0, y.length - 1);
  const solid: CellGrid = Array.from({ length: columns }, (_, col) =>
    Array.from({ length: rows }, (_, row) =>
      isSolidAt(wall, (s[col] + s[col + 1]) / 2, (y[row] + y[row + 1]) / 2)
    )
  );

  const positions: number[] = [];
  const m = (value: number) => value / 1000;

  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < rows; row++) {
      if (!solid[col][row]) continue;
      const s0 = m(s[col]);
      const s1 = m(s[col + 1]);
      const y0 = m(y[row]);
      const y1 = m(y[row + 1]);
      const z0 = m(-halfDepth);
      const z1 = m(halfDepth);

      // Exterior wall faces. Adjacent cells meet edge to edge, without overlap.
      addQuad(positions, [s0, y0, z1], [s1, y0, z1], [s1, y1, z1], [s0, y1, z1]);
      addQuad(positions, [s1, y0, z0], [s0, y0, z0], [s0, y1, z0], [s1, y1, z0]);

      const leftSolid = col > 0 ? solid[col - 1][row] : wall.startConnected;
      if (!leftSolid) {
        addQuad(positions, [s0, y0, z0], [s0, y0, z1], [s0, y1, z1], [s0, y1, z0]);
      }

      const rightSolid = col < columns - 1 ? solid[col + 1][row] : wall.endConnected;
      if (!rightSolid) {
        addQuad(positions, [s1, y0, z1], [s1, y0, z0], [s1, y1, z0], [s1, y1, z1]);
      }

      const belowSolid = row > 0 && solid[col][row - 1];
      if (!belowSolid) {
        addQuad(positions, [s0, y0, z1], [s0, y0, z0], [s1, y0, z0], [s1, y0, z1]);
      }

      const aboveSolid = row < rows - 1 && solid[col][row + 1];
      if (!aboveSolid) {
        addQuad(positions, [s0, y1, z0], [s0, y1, z1], [s1, y1, z1], [s1, y1, z0]);
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
