import { planRoomResize, type RoomResize, type RoomTarget } from "@/lib/geometry/roomResize";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";
import { createUpdateObjectsCommand } from "./historyCommands";

export function resizeRoom(target: RoomTarget, change: RoomResize): string | null {
  const result = planRoomResize(useProjectStore.getState().project, target, change);
  if ("error" in result) return result.error;
  if (result.updates.length) {
    const command = createUpdateObjectsCommand(result.updates, "Resize room");
    useHistoryStore.getState().executeCommand({ ...command, coalesceKey: undefined });
  }
  return null;
}
