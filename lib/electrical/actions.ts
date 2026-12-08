import { createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { electricalLinks, isSwitchableLight } from "./planning";

export function toggleLightLink(switchId: string, lightId: string) {
  const { project } = useProjectStore.getState();
  const control = project.objects.find((object) => object.id === switchId);
  const light = project.objects.find((object) => object.id === lightId);
  if (control?.type !== "switch" || !light || !isSwitchableLight(light) ||
      control.locked || project.layers.find((layer) => layer.id === control.layerId)?.locked ||
      (control.floorId ?? project.activeFloorId) !== project.activeFloorId ||
      (light.floorId ?? project.activeFloorId) !== project.activeFloorId) return;
  const { links, controllerByLight } = electricalLinks(project.objects, project.activeFloorId);
  const owner = controllerByLight.get(lightId);
  if (owner && owner !== switchId) return;
  const existing = links.filter(({ control }) => control.id === switchId).map(({ light }) => light.id);
  const linkedLightIds = owner ? existing.filter((id) => id !== lightId) : [...existing, lightId];
  const command = createUpdateObjectsCommand([{
    id: switchId,
    before: { linkedLightIds: control.linkedLightIds },
    after: { linkedLightIds },
  }], owner ? "Unlink light from switch" : "Link light to switch");
  useHistoryStore.getState().executeCommand({ ...command, coalesceKey: undefined });
}
