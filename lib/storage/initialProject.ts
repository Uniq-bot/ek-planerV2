import type { ProjectData } from "@/types/project";
import { createJuniperReadingRoomProject } from "./sampleProject";

/** Seed new browsers with Juniper Reading Room; existing saved projects are preserved. */
export function createInitialPlannerProject(): ProjectData {
  return createJuniperReadingRoomProject();
}
