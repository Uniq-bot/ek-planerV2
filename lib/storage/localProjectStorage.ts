import type { ProjectData } from "@/types/project";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";

const STORAGE_KEY = "ek-planner:project:v1";
const CIRCUIT_DEMO_KEY = "ek-planner:circuit-house:v1";

export function isCircuitDemoWorkspace(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location?.search).get("starter") === "circuit-house";
}

const storageKey = () => isCircuitDemoWorkspace() ? CIRCUIT_DEMO_KEY : STORAGE_KEY;

export function loadProjectFromLocalStorage(): ProjectData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const result = ProjectDataSchema.safeParse(parsed);
    if (!result.success) {
      console.warn("Saved project failed schema validation:", result.error);
      return null;
    }
    return result.data as ProjectData;
  } catch (err) {
    console.error("Failed to load project from localStorage:", err);
    return null;
  }
}

export function saveProjectToLocalStorage(project: ProjectData): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(project);
  window.localStorage.setItem(storageKey(), serialized);
}

export function clearLocalProjectStorage(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(storageKey());
}
