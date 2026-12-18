"use client";

import { useMemo } from "react";
import { roomResizeContext, type RoomTarget } from "@/lib/geometry/roomResize";
import { useProjectStore } from "@/store/projectStore";

export function useRoomSize(target: RoomTarget) {
  const project = useProjectStore(s => s.project);
  const kind = "roomId" in target ? "room" : "loop";
  const id = "roomId" in target ? target.roomId : target.loopId;
  const context = useMemo(() =>
    roomResizeContext(project, kind === "room" ? { roomId: id } : { loopId: id }),
    [project, kind, id]);
  return { context, unit: project.settings.unit };
}
