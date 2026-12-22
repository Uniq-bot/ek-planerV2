import { nanoid } from "nanoid";
import type { Point2D, RoofObject, TerraceObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import type { ToolId } from "@/types/tools";
import { isSimplePolygon } from "./floorOpening";
import { polygonAreaMm2 } from "./math";
import { exteriorOutlineFrame } from "./exterior";

export function createExteriorObject(type: "terrace" | "roof", points: Point2D[], floorId: string): TerraceObject | RoofObject {
  if (!isSimplePolygon(points) || polygonAreaMm2(points) < 40_000) throw new Error("Draw a simple outline of at least 0.04 m².");
  const base = { id: nanoid(10), ...exteriorOutlineFrame(points), floorId, height: 200, elevationMm: 0,
    layerId: "walls", visible: true, locked: false };
  if (type === "roof") return { ...base, type, name: "Roof", height: 150, roofStyle: "hip", pitchDeg: 28,
    overhangMm: 300, autoElevation: true, color: "#9b4b35", edgeColor: "#493c36", finish: "tiles" };
  return { ...base, type, name: "Terrace", surfaceType: "auto", color: "#c4ad8c",
    railingStyle: "glass", railingHeightMm: 1000, railingColor: "#64748b", railingEdges: points.map(() => true) };
}


// A slab uses the existing solid platform mesh, but is independent of walls
// and has no railings. Its top starts at the selected floor's elevation.
export function createDrawnExterior(tool: ToolId, points: Point2D[], floor: ProjectFloor): TerraceObject | RoofObject {
  if (tool === "slab-box" || tool === "slab-pen") {
    const platform = createExteriorObject("terrace", points, floor.id) as TerraceObject;
    return {
      ...platform, name: "Slab", surfaceType: "slab", height: floor.slabThicknessMm,
      color: "#b5b4ad", railingStyle: "none", railingEdges: points.map(() => false),
    };
  }
  return createExteriorObject(tool.startsWith("roof") ? "roof" : "terrace", points, floor.id);
}
