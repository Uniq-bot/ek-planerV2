import {
  SHORTCUT_REGISTRY,
  canonicalizeSequence,
  getEffectiveBinding,
  parseBindingAliases,
  type ShortcutDefinition,
} from "./shortcutRegistry";

export interface ShortcutConflict {
  binding: string;
  shortcutIds: string[];
  actions: string[];
}

/**
 * Detects conflicting keyboard bindings across the shortcut registry,
 * accounting for custom user overrides.
 */
export function detectShortcutConflicts(
  customShortcuts: Record<string, string> = {},
  registry: ShortcutDefinition[] = SHORTCUT_REGISTRY
): ShortcutConflict[] {
  const byCanonicalSeq = new Map<string, ShortcutDefinition[]>();

  for (const def of registry) {
    const raw = getEffectiveBinding(def.id, customShortcuts);
    const aliases = parseBindingAliases(raw);
    for (const seq of aliases) {
      const key = canonicalizeSequence(seq);
      const list = byCanonicalSeq.get(key) ?? [];
      if (!list.some((item) => item.id === def.id)) {
        list.push(def);
      }
      byCanonicalSeq.set(key, list);
    }
  }

  const conflicts: ShortcutConflict[] = [];
  for (const [binding, defs] of byCanonicalSeq.entries()) {
    if (defs.length > 1) {
      conflicts.push({
        binding,
        shortcutIds: defs.map((d) => d.id),
        actions: defs.map((d) => d.action),
      });
    }
  }

  return conflicts;
}

export function getConflictsForShortcut(
  shortcutId: string,
  customShortcuts: Record<string, string> = {},
  registry: ShortcutDefinition[] = SHORTCUT_REGISTRY
): ShortcutConflict[] {
  return detectShortcutConflicts(customShortcuts, registry).filter((c) =>
    c.shortcutIds.includes(shortcutId)
  );
}
