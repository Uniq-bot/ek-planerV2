import { nanoid } from "nanoid";
import type { FenceObject, FenceStyle, Point2D } from "@/types/objects";
import { getFencePreset, isGateStyle } from "./catalog";
import { fencePathFrame, validFencePath } from "./geometry";

export function createFence(style: FenceStyle, points: Point2D[], floorId: string, closed = false): FenceObject {
  if (!validFencePath(points, closed)) throw new Error("Use 2–128 points with segments between 0.1 and 200 m.");
  if (isGateStyle(style) && (points.length !== 2 || closed)) throw new Error("A gate needs exactly two endpoints.");
  const preset = getFencePreset(style);
  return { id: nanoid(10), type: "fence", name: preset.name, floorId, ...fencePathFrame(points),
    height: preset.heightMm, elevationMm: 0, layerId: "landscape", visible: true, locked: false,
    fenceStyle: style, closed, postSpacingMm: preset.postSpacingMm, thicknessMm: preset.thicknessMm,
    color: preset.color, gateOpenAngle: 0 };
}

