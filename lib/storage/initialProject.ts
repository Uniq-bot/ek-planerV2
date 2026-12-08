import type { ProjectData } from "@/types/project";
import { createNavyBalconyApartment } from "./navyBalconyApartment";

/** The only stock plan, seeded just when the browser has no saved project. */
export function createInitialPlannerProject(): ProjectData {
  return createNavyBalconyApartment();
}
