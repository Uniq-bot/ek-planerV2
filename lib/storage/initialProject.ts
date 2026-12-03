import type { ProjectData } from "@/types/project";
import { createSunlitLoungeProject } from "./sampleProject";

/** Seed new browsers with Sunlit Lounge; existing saved projects are preserved. */
export function createInitialPlannerProject(): ProjectData {
  return createSunlitLoungeProject();
}
