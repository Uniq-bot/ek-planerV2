import { nanoid } from "nanoid";
import type { Point2D, RoofObject, TerraceObject } from "@/types/objects";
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

