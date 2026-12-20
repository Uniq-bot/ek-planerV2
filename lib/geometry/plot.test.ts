jest.mock("nanoid", () => ({ nanoid: () => "plot-id" }));

import { createPlot } from "./objectFactory";
import { getObjectCorners } from "./math";
import { rectanglePolygon } from "./floorOpening";
import { plotMeasurements, scalePlot, scalePlotFromCorner } from "./plot";
import { finishPlotResize, previewPlotResize } from "@/lib/commands/plotResizeCommand";
import { createAddObjectsCommand } from "@/lib/commands/historyCommands";
import { plotMeasurementCorners, snapDrawingPoint } from "@/lib/snapping/outlineSnap";
import { plotAreaInUnit } from "@/lib/measurements/referenceScale";
import { PlanObjectSchema, ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { DEFAULT_PROJECT_SETTINGS, MAX_PLOT_CORNERS } from "@/types/project";
import type { PlotObject } from "@/types/objects";

const points = [
  { x: -1800, y: 300 }, { x: 5300, y: -900 }, { x: 4600, y: 5100 },
  { x: 800, y: 1600 }, { x: -400, y: 3800 },
];
const plot = createPlot(points, "ground")!;

test("an irregular plot keeps every vertex and edge ratio through repeated scale changes", () => {
  const before = plotMeasurements(plot);
  expect(before.sides).toHaveLength(points.length);
  expect(before.sides.at(-1)).toBeCloseTo(Math.hypot(1400, 3500));
  let current = plot;
  for (let i = 0; i < 50; i++) {
    const larger = scalePlot(current, 2.37)!;
    current = scalePlot(larger, 1 / 2.37)!;
  }
  const result = scalePlot(current, 0.37)!;
  const measured = plotMeasurements(result);
  expect(result.outline).toBe(plot.outline);
  expect(measured.areaMm2).toBeCloseTo(before.areaMm2 * 0.37 ** 2);
  expect(measured.perimeterMm).toBeCloseTo(before.perimeterMm * 0.37);
  measured.sides.forEach((side, i) => expect(side / before.sides[i]).toBeCloseTo(0.37, 12));
  getObjectCorners(result).forEach((p, i) => {
    expect(p.x).toBeCloseTo(plot.x + (points[i].x - plot.x) * 0.37, 8);
    expect(p.y).toBeCloseTo(plot.y + (points[i].y - plot.y) * 0.37, 8);
  });
});

test("a corner drag fixes the opposite corner even off-axis, rotated, or past the anchor", () => {
  const rotated = { ...plot, rotation: 37 };
  const corners = (p: PlotObject) => rectanglePolygon(p.x, p.y, p.width, p.depth, p.rotation);
  const [handle, , anchor] = corners(rotated);
  for (const pointer of [{ x: handle.x - 1210, y: handle.y - 30 }, anchor, { x: 15000, y: 24000 }]) {
    const next = scalePlotFromCorner(rotated, handle, pointer)!;
    expect(next.width).toBeGreaterThan(0);
    expect(next.width / next.depth).toBeCloseTo(plot.width / plot.depth, 10);
    expect(corners(next)[2].x).toBeCloseTo(anchor.x, 9);
    expect(corners(next)[2].y).toBeCloseTo(anchor.y, 9);
  }
});

test("invalid outlines and unsafe scales cannot be locked or saved", () => {
  expect(createPlot(points.slice(0, 2), "ground")).toBeNull();
  expect(createPlot([points[0], points[2], points[1], points[4]], "ground")).toBeNull();
  expect(createPlot([...points, points[0]], "ground")).toBeNull();
  expect(createPlot(Array(MAX_PLOT_CORNERS + 1).fill(points[0]), "ground")).toBeNull();
  for (const factor of [NaN, Infinity, -1, 0, 1e-8]) expect(scalePlot(plot, factor)).toBeNull();
  expect(PlanObjectSchema.safeParse({ ...plot, width: 0 }).success).toBe(false);
  expect(PlanObjectSchema.safeParse({ ...plot, outline: [points[0], points[0], points[1]] }).success).toBe(false);
});

test("plot tracing uses calibrated image coordinates and dimensions snap to the scaled plot independently", () => {
  const image = {
    dataUrl: "data:image/png;base64,abc", x: -2000, y: 100, widthMm: 22555.2, aspectRatio: 2, opacity: 0.4, visible: true,
    plot: {
      area: { ropani: 0, aana: 4, paisa: 0, daam: 0 },
      boundary: [{ x: 0.25, y: 0 }, { x: 0.75, y: 0 }, { x: 0.75, y: 1 }, { x: 0.25, y: 1 }],
    },
  };
  const corners = plotMeasurementCorners("plot", image);
  const original = createPlot(corners, "ground")!;
  expect(plotAreaInUnit(plotMeasurements(original).areaMm2, "aana")).toBeCloseTo(4);
  const resized = scalePlot(original, 0.5)!;
  expect(plotAreaInUnit(plotMeasurements(resized).areaMm2, "ft²")).toBeCloseTo(342.25);
  const corner = getObjectCorners(resized)[0];
  const options = { rawPoint: { ...corner, x: corner.x + 40 }, objects: [resized],
    settings: DEFAULT_PROJECT_SETTINGS, effectiveScale: 0.1, plotCorners: corners };
  expect(snapDrawingPoint("aligned-dimension", options).point).toEqual(corner);
  expect(snapDrawingPoint("plot", { ...options, rawPoint: corners[0] }).point).toEqual(corners[0]);
  expect(plotMeasurementCorners("plot", image)).toEqual(corners);
});

test("live previews leave the plan untouched and each completed resize undoes and reloads as one object", () => {
  const project = useProjectStore.getState().project;
  useProjectStore.setState({ project: { ...project, objects: [] } });
  const history = useHistoryStore.getState();
  history.clearHistory();
  history.executeCommand(createAddObjectsCommand([{ ...plot, floorId: project.activeFloorId }]));
  const current = () => useProjectStore.getState().project.objects[0] as PlotObject;
  const source = current();
  previewPlotResize(source, scalePlot(source, 2));
  previewPlotResize(source, scalePlot(source, 3));
  expect(current()).toBe(source);
  expect(useEditorStore.getState().plotResizePreview?.next.width).toBe(source.width * 3);
  finishPlotResize(source, true);
  expect(useHistoryStore.getState().past).toHaveLength(1);
  for (const factor of [1.5, 0.5]) {
    previewPlotResize(current(), scalePlot(current(), factor));
    finishPlotResize(current());
  }
  expect(useHistoryStore.getState().past).toHaveLength(3);
  expect(current()).toEqual(scalePlot(source, 0.75));
  history.undo();
  expect(current()).toEqual(scalePlot(source, 1.5));
  history.redo();
  const saved = ProjectDataSchema.parse(JSON.parse(JSON.stringify(useProjectStore.getState().project)));
  expect(saved.objects).toEqual([scalePlot(source, 0.75)]);
});
