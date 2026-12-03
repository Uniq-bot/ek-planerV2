import type { ProjectData } from "@/types/project";
import { createGardenHouseProject } from "./sampleProject";

/** Seed new browsers with Garden Cottage; existing saved projects are preserved. */
export function createInitialPlannerProject(): ProjectData {
  return createGardenHouseProject();
}
