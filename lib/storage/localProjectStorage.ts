import type { ProjectData } from "@/types/project";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";

export function isCircuitDemoWorkspace(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location?.search).get("starter") === "circuit-house";
}

// The original single-project key stays in the library as its first record.
// No migration write or extra quota is required to open an existing project.
const root = () => isCircuitDemoWorkspace() ? "ek-planner:circuit-house:v1" : "ek-planner:project:v1";
const prefix = () => root() + ":item:";
const record = (id: string) => prefix() + encodeURIComponent(id);
const pointer = () => root() + ":active";
const backup = (key: string) => key + ":previous";

function decode(raw: string | null): ProjectData | null {
  if (!raw) return null;
  try {
    return ProjectDataSchema.parse(JSON.parse(raw)) as ProjectData;
  } catch {
    return null;
  }
}

function read(key: string) {
  const raw = window.localStorage.getItem(key);
  const current = decode(raw);
  const previous = decode(window.localStorage.getItem(backup(key)));
  return { key, raw, project: current ?? previous, previous, recovered: !current && !!previous };
}

function keys() {
  const storage = window.localStorage;
  const found = new Set([root()]);
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(prefix()) && !key.endsWith(":damaged")) found.add(key.replace(/:previous$/, ""));
  }
  return found;
}

export function listLocalProjects() {
  return Array.from(keys()).flatMap(key => {
    const { project, recovered, previous } = read(key);
    if (!project) return [];
    const { id, name, updatedAt } = project;
    return [{ id, name, updatedAt, recovered, hasPrevious: !!previous && !recovered }];
  })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function readLocalProject(id: string) {
  const entry = read(record(id));
  const result = entry.project ? entry : read(root());
  if (result.project?.id !== id) throw new Error("Project unavailable");
  return result;
}

export function loadWorkspace() {
  const active = window.localStorage.getItem(pointer());
  const entry = read(active ? record(active) : root());
  if (entry.project) return { ...entry, damaged: false };
  const fallback = Array.from(keys(), read).find(item => item.project);
  return { ...(fallback ?? entry), damaged: active !== null || entry.raw !== null ||
    window.localStorage.getItem(backup(entry.key)) !== null || !!fallback };
}

export function loadProjectFromLocalStorage(): ProjectData | null {
  if (typeof window === "undefined") return null;
  return loadWorkspace().project;
}

export function activateLocalProject(key: string) {
  const storage = window.localStorage;
  if (key === root()) storage.removeItem(pointer());
  else storage.setItem(pointer(), decodeURIComponent(key.slice(prefix().length)));
}

export type LocalSnapshot = { key: string; raw: string | null };

export function saveProjectToLocalStorage(project: ProjectData, snapshot?: LocalSnapshot) {
  if (typeof window === "undefined") return;
  const storage = window.localStorage;
  const key = snapshot?.key ?? (storage.getItem(root()) === null &&
    storage.getItem(backup(root())) === null ? root() : record(project.id));
  const raw = storage.getItem(key);
  if (raw !== (snapshot?.raw ?? null) || (!snapshot && storage.getItem(backup(key)) !== null)) {
    throw new Error("This project changed in another tab. Use Save As to keep your edits.");
  }
  const serialized = JSON.stringify(project);
  if (!decode(serialized)) throw new Error("Project validation failed. Your last saved version is safe.");
  // Only rotate a readable version. A failed write leaves the primary intact.
  if (raw !== null && raw !== serialized) {
    const previous = decode(raw);
    // A manual save after autosave should not evict the last distinct revision.
    if (!previous) {
      storage.setItem(key + ":damaged", raw);
    } else if (JSON.stringify({ ...project, updatedAt: previous.updatedAt }) !== raw) {
      storage.setItem(backup(key), raw);
    }
  }
  storage.setItem(key, serialized);
  if (!snapshot && (key !== root() || storage.getItem(pointer()) !== null)) {
    try {
      activateLocalProject(key);
    } catch (error) {
      if (storage.getItem(key) === serialized) storage.removeItem(key);
      throw error;
    }
  }
  return { key, raw: serialized };
}
