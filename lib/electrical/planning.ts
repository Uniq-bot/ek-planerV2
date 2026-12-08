import { resolveFurnitureAsset } from "@/lib/3d/assets/furnitureAssetResolver";
import { mmRound } from "@/lib/geometry/precision";
import { findNearestHostWall } from "@/lib/geometry/wall";
import { isFurnitureObject, type PlanObject, type Point2D } from "@/types/objects";

export const isWallElectricalTool = (tool: string) =>
  tool === "switch" || tool === "outlet" || tool === "electrical-symbol";

export function snapElectricalPoint(point: Point2D, objects: PlanObject[], scale: number) {
  const host = findNearestHostWall(point, objects, Math.min(400, 16 / scale));
  if (!host) return null;
  const yaw = host.wall.rotation * Math.PI / 180;
  const normal = { x: -Math.sin(yaw), y: Math.cos(yaw) };
  const side = (point.x - host.projected.x) * normal.x + (point.y - host.projected.y) * normal.y < 0 ? -1 : 1;
  const offset = side * (host.wall.depth / 2 + 14);
  return {
    x: mmRound(host.projected.x + normal.x * offset),
    y: mmRound(host.projected.y + normal.y * offset),
    rotation: (host.wall.rotation + (side === 1 ? 0 : 180)) % 360,
  };
}

export function isSwitchableLight(object: PlanObject): boolean {
  return object.type === "light" ||
    (isFurnitureObject(object) && Boolean(resolveFurnitureAsset(object)?.fixtureLight));
}

/** Only valid, same-storey fixtures resolve. One switch bank controls each fixture in v1. */
export function electricalLinks(objects: readonly PlanObject[], fallbackFloorId: string) {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const controllerByLight = new Map<string, string>();
  const links: Array<{ control: PlanObject; light: PlanObject }> = [];
  for (const control of objects) {
    if (control.type !== "switch") continue;
    for (const id of control.linkedLightIds ?? []) {
      if (controllerByLight.has(id)) continue;
      const light = byId.get(id);
      if (!light || !isSwitchableLight(light) ||
          (light.floorId ?? fallbackFloorId) !== (control.floorId ?? fallbackFloorId)) continue;
      controllerByLight.set(id, control.id);
      links.push({ control, light });
    }
  }
  return { links, controllerByLight };
}

export function getElectricalPreview(
  links: ReturnType<typeof electricalLinks>["links"],
  off: ReadonlySet<string> = new Set(),
) {
  const switches = new Map<string, boolean>();
  const switchedLights = new Set<string>();
  for (const { control, light } of links) {
    const on = !off.has(control.id);
    switches.set(control.id, on);
    if (!on) switchedLights.add(light.id);
  }
  return { switches, switchedLights };
}
