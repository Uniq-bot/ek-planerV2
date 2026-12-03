import { nanoid } from "nanoid";
import type { ProjectData } from "@/types/project";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import starterPlan from "./ek-planer-new.ekplan.json";

/** Seed a new browser once; the caller prefers any existing saved project. */
export function createInitialPlannerProject(): ProjectData {
  const now = new Date().toISOString();
  const plan = ProjectDataSchema.parse(starterPlan) as ProjectData;
  return { ...plan, id: nanoid(12), createdAt: now, updatedAt: now };
}
