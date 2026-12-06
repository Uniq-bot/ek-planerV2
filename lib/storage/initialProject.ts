import type { ProjectData } from "@/types/project";
import { createGardenAtriumProject } from "./gardenAtriumProject";

/** The only stock plan, seeded just when the browser has no saved project. */
export function createInitialPlannerProject(): ProjectData {
  return createGardenAtriumProject();
}
