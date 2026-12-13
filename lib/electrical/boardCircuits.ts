import { isElectricalObject, isFurnitureObject, type ElectricalObject, type PlanObject } from "@/types/objects";
import { resolveFurnitureAsset } from "@/lib/3d/assets/furnitureAssetResolver";
import { getElectricalCatalogItem } from "./catalog";
import { isSwitchableLight } from "./planning";

export type DistributionBoard = ElectricalObject & { type: "electrical-symbol"; variant: "distribution-panel" };

export function isDistributionBoard(object: PlanObject): object is DistributionBoard {
  return object.type === "electrical-symbol" && object.variant === "distribution-panel";
}

export function isCircuitPoint(object: PlanObject): boolean {
  return isSwitchableLight(object) || object.type === "outlet" ||
    (object.type === "electrical-symbol" && ["ceiling-fan", "exhaust-fan", "split-ac"].includes(object.variant));
}

/** One logical supply assignment per load. Do not interpret links as cable routes. */
export function resolveBoardCircuits(objects: readonly PlanObject[], fallbackFloor: string) {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const linksByPoint = new Map<string, { board: DistributionBoard; circuit: string; point: PlanObject }>();
  for (const board of objects) {
    if (!isDistributionBoard(board)) continue;
    for (const circuit of board.boardCircuits ?? []) {
      for (const id of circuit.pointIds) {
        if (linksByPoint.has(id)) continue;
        const point = byId.get(id);
        if (point && (point.floorId ?? fallbackFloor) === (board.floorId ?? fallbackFloor) && isCircuitPoint(point)) {
          linksByPoint.set(id, { board, circuit: circuit.name, point });
        }
      }
    }
  }
  return linksByPoint;
}

export function pruneBoardCircuits(board: DistributionBoard, removed: ReadonlySet<string>) {
  const circuits = board.boardCircuits;
  if (!circuits?.some(({ pointIds }) => pointIds.some((id) => removed.has(id)))) return circuits;
  return circuits.map((circuit) => ({ ...circuit, pointIds: circuit.pointIds.filter((id) => !removed.has(id)) }));
}

/** Search placed fixtures by their plan name or original catalog name. */
export function getBoardFixtureResults(
  objects: readonly PlanObject[],
  floorId: string,
  query: string,
  lightsOnly = false,
) {
  const terms = query.trim().toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return objects
    .filter((object) => (object.floorId ?? floorId) === floorId && isCircuitPoint(object))
    .map((point, index) => {
      const isLight = isSwitchableLight(point);
      const catalogName = isElectricalObject(point) ? getElectricalCatalogItem(point.variant)?.name
        : isFurnitureObject(point) ? resolveFurnitureAsset(point)?.name : undefined;
      const kind = isLight ? "Light" : point.type === "outlet" ? "Outlet" : "Equipment";
      const searchText = `${point.name} ${catalogName ?? ""} ${kind}`.toLowerCase();
      return { point, number: index + 1, isLight, catalogName, kind, searchText };
    })
    .filter(({ isLight, searchText }) => (!lightsOnly || isLight) && terms.every((term) => searchText.includes(term)));
}
