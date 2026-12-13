import { getElectricalCatalogItem } from "@/lib/electrical/catalog";
import type { ElectricalObject, ElectricalVariant } from "@/types/objects";
import { createCurveCourtyardHouse } from "./curveCourtyardHouse";

export const CIRCUIT_COURTYARD_HOUSE_NAME = "Circuit Courtyard House";
export const CIRCUIT_HOUSE_WORKSPACE_PATH = "/editor?starter=circuit-house";

export function createCircuitCourtyardHouse() {
  const plan = createCurveCourtyardHouse();
  plan.name = CIRCUIT_COURTYARD_HOUSE_NAME;
  function addPoint(
    id: string, name: string, variant: ElectricalVariant, x: number, y: number,
    rotation: number, patch: Pick<ElectricalObject, "boardCircuits" | "linkedLightIds">,
  ) {
    const item = getElectricalCatalogItem(variant)!;
    plan.objects.push({
      id, name, type: item.tool, variant, x, y, rotation, floorId: plan.activeFloorId,
      layerId: "electrical", color: item.color, visible: true, locked: false,
      width: item.width, depth: item.depth, height: item.height, elevationMm: item.elevationMm,
      ...patch,
    });
  }
  addPoint("entry-db", "Entry DB", "distribution-panel", 120, 4810, 90, {
    boardCircuits: [
      { name: "Hall lights", pointIds: ["hall-light-west", "hall-light-east"] },
      { name: "Bedrooms & bath", pointIds: ["primary-ceiling-light", "guest-ceiling-light", "bath-ceiling-light"] },
    ],
  });
  addPoint("living-db", "Living wing DB", "distribution-panel", 7990, 5155, 0, {
    boardCircuits: [
      { name: "Living lights", pointIds: ["living-pendant", "living-window-light"] },
      { name: "Kitchen & dining", pointIds: ["kitchen-task-light", "dining-pendant"] },
    ],
  });
  const controls = [
    ["hall", "Entry hall switch", 110, 3750, 90, ["hall-light-west", "hall-light-east"]],
    ["primary", "Primary bedroom switch", 2910, 3370, 180, ["primary-ceiling-light"]],
    ["guest", "Guest bedroom switch", 9010, 3370, 180, ["guest-ceiling-light"]],
    ["bath", "Bathroom switch", 6620, 3530, 0, ["bath-ceiling-light"]],
    ["living", "Living room switch", 3650, 5130, 0, ["living-pendant", "living-window-light"]],
    ["kitchen", "Kitchen & dining switch", 8320, 5130, 0, ["kitchen-task-light", "dining-pendant"]],
  ] as const;
  for (const [id, name, x, y, rotation, lights] of controls) {
    addPoint(`circuit-${id}-switch`, name, "single-switch", x, y, rotation, { linkedLightIds: [...lights] });
  }
  return plan;
}
