import type { PlanObject } from "@/types/objects";
import { isDistributionBoard, resolveBoardCircuits } from "./boardCircuits";
import { electricalLinks, getElectricalPreview, isSwitchableLight } from "./planning";

export const MAIN_SUPPLY_KEY = "main";
export const boardPowerKey = (id: string) => JSON.stringify(["board", id]);
export const circuitPowerKey = (id: string, name: string) => JSON.stringify(["circuit", id, name]);

export function getPowerTopology(objects: readonly PlanObject[], floorId: string) {
  const { links } = electricalLinks(objects, floorId);
  const assignments = resolveBoardCircuits(objects, floorId);
  const counts = new Map<string, number>();
  for (const { board, circuit, point } of assignments.values()) {
    if (!isSwitchableLight(point)) continue;
    const key = circuitPowerKey(board.id, circuit);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const boards = objects.filter(isDistributionBoard).map((board) => ({
    id: board.id,
    name: board.name,
    floorId: board.floorId ?? floorId,
    powerKey: boardPowerKey(board.id),
    circuits: (board.boardCircuits ?? []).map(({ name }) => {
      const powerKey = circuitPowerKey(board.id, name);
      return { name, powerKey, lightCount: counts.get(powerKey) ?? 0 };
    }),
  }));
  const supplies = [...assignments.values()].filter(({ point }) => isSwitchableLight(point))
    .map(({ board, circuit, point }) => ({
      pointId: point.id,
      boardKey: boardPowerKey(board.id),
      circuitKey: circuitPowerKey(board.id, circuit),
    }));
  return { links, boards, supplies };
}

/** Breakers cut supply to a fixture without changing its wall-switch position. */
export function getPlanPowerPreview(
  topology: ReturnType<typeof getPowerTopology>,
  switchesOff: ReadonlySet<string>,
  breakersOff: ReadonlySet<string>,
) {
  const preview = getElectricalPreview(topology.links, switchesOff);
  const mainOff = breakersOff.has(MAIN_SUPPLY_KEY);
  for (const { pointId, boardKey, circuitKey } of topology.supplies) {
    if (mainOff || breakersOff.has(boardKey) || breakersOff.has(circuitKey)) {
      preview.switchedLights.add(pointId);
    }
  }
  return preview;
}
