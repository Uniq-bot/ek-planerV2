import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import { closedOutlinePoints, closesLoop, plotMeasurementCorners, snapDrawingPoint } from "./outlineSnap";

const points = [{ x: 20, y: 30 }, { x: 3000, y: 0 }, { x: 3000, y: 2000 }];
const options = {
  rawPoint: { x: 100, y: 30 },
  objects: [],
  extraPoints: points,
  settings: { ...DEFAULT_PROJECT_SETTINGS, snapEnabled: true, snapEndpoint: true, snapGrid: false },
  effectiveScale: 0.1,
};

test("measurement tools pick the exact translated plot corners when endpoint snapping is on", () => {
  const image = {
    dataUrl: "data:image/png;base64,abc", x: -200, y: 100, widthMm: 12000, aspectRatio: 2, opacity: 0.4, visible: true,
    plot: {
      area: { ropani: 0, aana: 1, paisa: 0, daam: 0 },
      boundary: [{ x: 0.25, y: 0.25 }, { x: 0.75, y: 0.25 }, { x: 0.75, y: 0.75 }],
    },
  };
  const plotCorners = plotMeasurementCorners("aligned-dimension", image);
  expect(plotCorners[0]).toEqual({ x: 2800, y: 1600 });
  const rawPoint = { x: 2820, y: 1600 };
  const input = { ...options, plotCorners, rawPoint };
  expect(snapDrawingPoint("aligned-dimension", input).endpointHighlight).toEqual(plotCorners[0]);
  expect(snapDrawingPoint("aligned-dimension", { ...input, effectiveScale: 1 }).point).toEqual(rawPoint);
  expect(snapDrawingPoint("aligned-dimension", { ...input, settings: { ...options.settings, snapEndpoint: false } }).point)
    .toEqual(rawPoint);
  expect(plotMeasurementCorners("aligned-dimension", { ...image, visible: false })).toEqual([]);
  expect(plotMeasurementCorners("wall", image)).toEqual([]);
});

test.each(["floor-pen", "slab-pen", "terrace-pen", "roof-pen", "fence", "path", "area-measurement", "perimeter-measurement", "wall"] as const)(
  "%s grabs the exact start handle within ten pixels", tool => {
    const snap = snapDrawingPoint(tool, options);
    expect(snap.point).toEqual(points[0]);
    expect(snap.endpointHighlight).toEqual(points[0]);
    expect(closesLoop(points, snap.point)).toBe(true);
    const farther = snapDrawingPoint(tool, { ...options, effectiveScale: 0.5 });
    expect(closesLoop(points, farther.point)).toBe(false);
  }
);

test("the start wins over a nearby wall end but two corners cannot close a loop", () => {
  const nearWall = { type: "wall" as const, id: "wall", width: 1000, x: 600, y: 30,
    rotation: 0, visible: true, depth: 150, height: 2700, elevationMm: 0,
    name: "Wall", locked: false, layerId: "walls", material: "concrete" as const };
  expect(snapDrawingPoint("floor-pen", { ...options, objects: [nearWall] }).point).toEqual(points[0]);
  expect(closesLoop(points.slice(0, 2), points[0])).toBe(false);
  expect(snapDrawingPoint("floor-box", { ...options, objects: [nearWall], extraPoints: [],
    rawPoint: { x: 150, y: 30 } }).point).toEqual({ x: 100, y: 30 });
});

test("with snapping disabled the outline handle is clickable without magnetizing precise walls", () => {
  const off = { ...options, settings: { ...options.settings, snapEnabled: false }, rawPoint: { x: 65, y: 30 } };
  expect(snapDrawingPoint("floor-pen", off).point).toEqual(points[0]);
  expect(snapDrawingPoint("wall", off).point).toEqual(off.rawPoint);
});

test("closed polygons have no duplicate vertex and linear paths retain their closing segment", () => {
  for (const tool of ["floor-pen", "slab-pen", "roof-pen", "terrace-pen", "area-measurement", "fence"] as const) {
    expect(closedOutlinePoints(tool, points)).toEqual(points);
  }
  expect(closedOutlinePoints("perimeter-measurement", points)).toEqual([...points, points[0]]);
  expect(closedOutlinePoints("path", points)).toEqual([...points, points[0]]);
});
