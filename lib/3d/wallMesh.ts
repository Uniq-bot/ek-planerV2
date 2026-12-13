import { BufferGeometry, Float32BufferAttribute } from "three";
import type { Point2D } from "@/types/objects";
import { getOpeningStyleById, type OpeningCutShape } from "@/lib/openings/styles";
import type { SceneWall, SceneWallSegment } from "./sceneModel";

type LocalPoint = [number, number];
type UvMode = "wall" | "horizontal" | "depth";

interface WallMeshOptions {
  /** Close mitered joins that may be exposed when an adjacent wall is hidden. */
  capConnectedEnds?: boolean;
}

function uniqueSorted(values: number[]): number[] {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const result: number[] = [];
  for (const value of sorted) {
    if (result.length === 0 || Math.abs(value - result[result.length - 1]) > 0.01) {
      result.push(value);
    }
  }
  return result;
}

function addQuad(
  positions: number[],
  uvs: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  mode: UvMode
) {
  addTriangle(positions, uvs, [a, b, c], mode);
  addTriangle(positions, uvs, [a, c, d], mode);
}

function addTriangle(
  positions: number[],
  uvs: number[],
  points: Array<[number, number, number]>,
  mode: UvMode
) {
  for (const point of points) {
    positions.push(...point);
    if (mode === "wall") uvs.push(point[0], point[1]);
    else if (mode === "horizontal") uvs.push(point[0], point[2]);
    else uvs.push(point[2], point[1]);
  }
}

function worldToWallLocal(wall: SceneWall, point: Point2D): LocalPoint {
  const dx = point.x - wall.xMm;
  const dy = point.y - wall.yMm;
  const cos = Math.cos(wall.rotationRad);
  const sin = Math.sin(wall.rotationRad);
  return [
    (dx * cos + dy * sin) / 1000,
    (dx * sin - dy * cos) / 1000,
  ];
}

function fallbackSegment(wall: SceneWall): SceneWallSegment {
  const halfWidth = wall.widthMm / 2;
  const halfDepth = wall.depthMm / 2;
  return {
    sourceStartMm: -halfWidth,
    sourceEndMm: halfWidth,
    points: [
      { x: wall.xMm - Math.cos(wall.rotationRad) * halfWidth + Math.sin(wall.rotationRad) * halfDepth, y: wall.yMm - Math.sin(wall.rotationRad) * halfWidth - Math.cos(wall.rotationRad) * halfDepth },
      { x: wall.xMm + Math.cos(wall.rotationRad) * halfWidth + Math.sin(wall.rotationRad) * halfDepth, y: wall.yMm + Math.sin(wall.rotationRad) * halfWidth - Math.cos(wall.rotationRad) * halfDepth },
      { x: wall.xMm + Math.cos(wall.rotationRad) * halfWidth - Math.sin(wall.rotationRad) * halfDepth, y: wall.yMm + Math.sin(wall.rotationRad) * halfWidth + Math.cos(wall.rotationRad) * halfDepth },
      { x: wall.xMm - Math.cos(wall.rotationRad) * halfWidth - Math.sin(wall.rotationRad) * halfDepth, y: wall.yMm - Math.sin(wall.rotationRad) * halfWidth + Math.cos(wall.rotationRad) * halfDepth },
    ],
    startCenter: {
      x: wall.xMm - Math.cos(wall.rotationRad) * halfWidth,
      y: wall.yMm - Math.sin(wall.rotationRad) * halfWidth,
    },
    endCenter: {
      x: wall.xMm + Math.cos(wall.rotationRad) * halfWidth,
      y: wall.yMm + Math.sin(wall.rotationRad) * halfWidth,
    },
    startConnected: wall.startConnected,
    endConnected: wall.endConnected,
    startJunction: false,
    endJunction: false,
  };
}

function openingInterval(opening: SceneWall["openings"][number], wall: SceneWall) {
  const halfWidth = wall.widthMm / 2;
  return {
    start: Math.max(-halfWidth, opening.arc?.startMm ?? opening.offsetFromWallCenterMm - opening.widthMm / 2),
    end: Math.min(halfWidth, opening.arc?.endMm ?? opening.offsetFromWallCenterMm + opening.widthMm / 2),
    bottom: Math.max(0, opening.sillFromWallBaseMm),
    top: Math.min(wall.heightMm, opening.sillFromWallBaseMm + opening.heightMm),
    cutShape: getOpeningStyleById(opening.styleId)?.cutShape ?? "rectangular" as OpeningCutShape,
  };
}

function openingUpperEdge(
  opening: ReturnType<typeof openingInterval>,
  sourceS: number
): number {
  if (opening.cutShape === "rectangular") return opening.top;
  const halfWidth = Math.max(1, (opening.end - opening.start) / 2);
  const normalizedX = Math.max(-1, Math.min(1, (sourceS - (opening.start + opening.end) / 2) / halfWidth));
  if (opening.cutShape === "triangle") {
    return opening.bottom + (opening.top - opening.bottom) * (1 - Math.abs(normalizedX));
  }
  if (opening.cutShape === "round") {
    const normalizedY = Math.sqrt(Math.max(0, 1 - normalizedX * normalizedX));
    return opening.bottom + (opening.top - opening.bottom) * (1 + normalizedY) / 2;
  }
  const spring = opening.bottom + (opening.top - opening.bottom) * 0.58;
  return spring + (opening.top - spring) * Math.sqrt(Math.max(0, 1 - normalizedX * normalizedX));
}

/**
 * Builds topology-split wall panels in wall-local coordinates. Mitered section
 * edges come from computeWallTopology; opening cuts remain in the host wall's
 * original centreline coordinates so intersections never move a hosted opening.
 */
export function createWallGeometry(wall: SceneWall, { capConnectedEnds = false }: WallMeshOptions = {}): BufferGeometry {
  const segments = wall.renderSegments?.length ? wall.renderSegments : [fallbackSegment(wall)];
  const openings = wall.openings.map((opening) => openingInterval(opening, wall));
  const positions: number[] = [];
  const uvs: number[] = [];
  const yValues = uniqueSorted([
    0,
    wall.heightMm,
    ...openings.flatMap((opening) => [opening.bottom, opening.top]),
    ...openings.flatMap((opening) => opening.cutShape === "rectangular" ? [] :
      Array.from({ length: 16 }, (_, index) => opening.bottom + (opening.top - opening.bottom) * (index + 1) / 17)),
  ]).filter((value) => value >= 0 && value <= wall.heightMm);

  const isOpeningAt = (sourceS: number, y: number) => openings.some((opening) =>
    sourceS > opening.start && sourceS < opening.end &&
    y > opening.bottom && y < openingUpperEdge(opening, sourceS)
  );

  for (const [segmentIndex, segment] of segments.entries()) {
    const sourceStart = Math.max(-wall.widthMm / 2, Math.min(segment.sourceStartMm, segment.sourceEndMm));
    const sourceEnd = Math.min(wall.widthMm / 2, Math.max(segment.sourceStartMm, segment.sourceEndMm));
    if (!Number.isFinite(sourceStart) || !Number.isFinite(sourceEnd) || sourceEnd - sourceStart < 0.01) continue;

    const local = segment.points.map((point) => worldToWallLocal(wall, point));
    const startLeft = local[0];
    const endLeft = local[1];
    const endRight = local[2];
    const startRight = local[3];
    const span = sourceEnd - sourceStart;
    const prev = segments[segmentIndex - 1];
    const next = segments[segmentIndex + 1];
    // Adjacent facets of this curve are not independent walls. Their shared
    // edge only needs a face if the neighbouring facet falls inside a cutout.
    const joinsPrev = wall.curved === true && prev !== undefined && Math.abs(prev.sourceEndMm - sourceStart) < 0.02;
    const joinsNext = wall.curved === true && next !== undefined && Math.abs(next.sourceStartMm - sourceEnd) < 0.02;
    const sampleSide = (sourceS: number, side: "left" | "right"): LocalPoint => {
      const t = Math.max(0, Math.min(1, (sourceS - sourceStart) / span));
      const from = side === "left" ? startLeft : startRight;
      const to = side === "left" ? endLeft : endRight;
      return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    };

    const sValues = uniqueSorted([
      sourceStart,
      sourceEnd,
      ...openings.flatMap(({ start, end }) => [
        Math.max(sourceStart, Math.min(sourceEnd, start)),
        Math.max(sourceStart, Math.min(sourceEnd, end)),
      ]),
      ...openings.flatMap((opening) => opening.cutShape === "rectangular" ? [] :
        Array.from({ length: 32 }, (_, index) => {
          const sourceS = opening.start + (opening.end - opening.start) * (index + 1) / 33;
          return Math.max(sourceStart, Math.min(sourceEnd, sourceS));
        })),
    ]);
    const solid = sValues.slice(0, -1).map((s0, col) =>
      yValues.slice(0, -1).map((y0, row) => {
        const s = (s0 + sValues[col + 1]) / 2;
        const y = (y0 + yValues[row + 1]) / 2;
        return !isOpeningAt(s, y);
      })
    );

    for (let col = 0; col < sValues.length - 1; col++) {
      const s0 = sValues[col];
      const s1 = sValues[col + 1];
      const left0 = sampleSide(s0, "left");
      const left1 = sampleSide(s1, "left");
      const right0 = sampleSide(s0, "right");
      const right1 = sampleSide(s1, "right");

      for (let row = 0; row < yValues.length - 1; row++) {
        if (!solid[col][row]) continue;
        const y0 = yValues[row] / 1000;
        const y1 = yValues[row + 1] / 1000;
        const leftSolid = row > 0 && solid[col][row - 1];
        const rightSolid = row < solid[col].length - 1 && solid[col][row + 1];
        const beforeSolid = col > 0 && solid[col - 1][row];
        const afterSolid = col < solid.length - 1 && solid[col + 1][row];

        addQuad(
          positions,
          uvs,
          [left0[0], y0, left0[1]],
          [left1[0], y0, left1[1]],
          [left1[0], y1, left1[1]],
          [left0[0], y1, left0[1]],
          "wall"
        );
        addQuad(
          positions,
          uvs,
          [right1[0], y0, right1[1]],
          [right0[0], y0, right0[1]],
          [right0[0], y1, right0[1]],
          [right1[0], y1, right1[1]],
          "wall"
        );

        if (!leftSolid) {
          addQuad(
            positions,
            uvs,
            [left0[0], y0, left0[1]], [right0[0], y0, right0[1]],
            [right1[0], y0, right1[1]], [left1[0], y0, left1[1]],
            "horizontal"
          );
        }
        if (!rightSolid) {
          addQuad(
            positions,
            uvs,
            [left0[0], y1, left0[1]], [left1[0], y1, left1[1]],
            [right1[0], y1, right1[1]], [right0[0], y1, right0[1]],
            "horizontal"
          );
        }

        const yMid = (yValues[row] + yValues[row + 1]) / 2;
        const capStart = col === 0 && (joinsPrev
          ? isOpeningAt(sourceStart - 0.001, yMid)
          : !segment.startConnected || capConnectedEnds);
        const capEnd = col === solid.length - 1 && (joinsNext
          ? isOpeningAt(sourceEnd + 0.001, yMid)
          : !segment.endConnected || capConnectedEnds);
        if ((!beforeSolid && col > 0) || capStart) {
          addQuad(
            positions,
            uvs,
            [left0[0], y0, left0[1]], [left0[0], y1, left0[1]],
            [right0[0], y1, right0[1]], [right0[0], y0, right0[1]],
            "depth"
          );
        }
        if ((!afterSolid && col < solid.length - 1) || capEnd) {
          addQuad(
            positions,
            uvs,
            [right1[0], y0, right1[1]], [right1[0], y1, right1[1]],
            [left1[0], y1, left1[1]], [left1[0], y0, left1[1]],
            "depth"
          );
        }
      }
    }

    // At T and X nodes, the topology utility describes a centre wedge for each
    // incident arm. Add that wedge as a small vertical prism; skip it wherever a
    // nearby opening occupies the same elevation band.
    const addJunctionWedge = (
      pointA: LocalPoint,
      center: Point2D,
      pointB: LocalPoint,
      sourceS: number,
      enabled: boolean
    ) => {
      if (!enabled) return;
      const centerLocal = worldToWallLocal(wall, center);
      const localExtent = Math.max(1, wall.depthMm * 2.25);
      const nearOpening = openings.some((opening) =>
        opening.end >= sourceS - localExtent && opening.start <= sourceS + localExtent
      );
      if (nearOpening) return;

      for (let row = 0; row < yValues.length - 1; row++) {
        const y0 = yValues[row] / 1000;
        const y1 = yValues[row + 1] / 1000;
        const yCenter = (yValues[row] + yValues[row + 1]) / 2;
        if (isOpeningAt(sourceS, yCenter)) continue;
        const a: [number, number, number] = [pointA[0], y0, pointA[1]];
        const b: [number, number, number] = [centerLocal[0], y0, centerLocal[1]];
        const c: [number, number, number] = [pointB[0], y0, pointB[1]];
        const upperA: [number, number, number] = [pointA[0], y1, pointA[1]];
        const upperB: [number, number, number] = [centerLocal[0], y1, centerLocal[1]];
        const upperC: [number, number, number] = [pointB[0], y1, pointB[1]];
        addTriangle(positions, uvs, [a, b, c], "horizontal");
        addTriangle(positions, uvs, [upperA, upperC, upperB], "horizontal");
        addQuad(positions, uvs, a, upperA, upperB, b, "wall");
        addQuad(positions, uvs, b, upperB, upperC, c, "wall");
        addQuad(positions, uvs, c, upperC, upperA, a, "wall");
      }
    };

    addJunctionWedge(
      startLeft,
      segment.startCenter,
      startRight,
      sourceStart,
      segment.startJunction
    );
    addJunctionWedge(
      endLeft,
      segment.endCenter,
      endRight,
      sourceEnd,
      segment.endJunction
    );
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Builds a display-only wall variant with a shorter top edge, leaving source data untouched. */
export function createWallGeometryAtHeight(
  wall: SceneWall,
  displayHeightMm: number,
  options?: WallMeshOptions
): BufferGeometry {
  const heightMm = Math.max(0, Math.min(wall.heightMm, displayHeightMm));
  return createWallGeometry({ ...wall, heightMm }, options);
}

/** Extends display-only wall geometry over the edges of adjoining floor and ceiling slabs. */
export function wallWithEmbeddedSlabEdges(wall: SceneWall): SceneWall {
  const floorExtensionMm = Math.max(0, wall.floorSlabEmbedMm ?? 0);
  const ceilingExtensionMm = Math.max(0, wall.ceilingSlabEmbedMm ?? 0);
  if (floorExtensionMm === 0 && ceilingExtensionMm === 0) return wall;

  return {
    ...wall,
    elevationMm: wall.elevationMm - floorExtensionMm,
    heightMm: wall.heightMm + floorExtensionMm + ceilingExtensionMm,
    openings: floorExtensionMm === 0
      ? wall.openings
      : wall.openings.map((opening) => {
          // Doorways and open passages can cut through the extra wall below the
          // floor, but their head must still line up with the installed door.
          const throughBase = opening.sillFromWallBaseMm <= 0 && opening.type !== "window";
          return {
            ...opening,
            sillFromWallBaseMm: throughBase ? 0 : opening.sillFromWallBaseMm + floorExtensionMm,
            heightMm: opening.heightMm + (throughBase ? floorExtensionMm : 0),
          };
        }),
  };
}
