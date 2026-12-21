import type { ToolId } from "@/types/tools";

export type ShortcutCategory = "Tools" | "Edit" | "Selection" | "View" | "File";

export interface ShortcutDefinition {
  id: string;
  action: string;
  description: string;
  category: ShortcutCategory;
  /** Canonical binding(s), comma-separated for aliases; space-separated steps for sequences (e.g. "z f"). */
  defaultBinding: string;
  customizable: boolean;
  allowInInput?: boolean;
  toolId?: ToolId;
}

export const SHORTCUT_REGISTRY: ShortcutDefinition[] = [
  // File
  {
    id: "save",
    action: "Save project",
    description: "Save project locally in browser storage",
    category: "File",
    defaultBinding: "mod+s",
    customizable: true,
  },

  // Edit
  {
    id: "undo",
    action: "Undo",
    description: "Undo the last action",
    category: "Edit",
    defaultBinding: "mod+z",
    customizable: true,
  },
  {
    id: "redo",
    action: "Redo",
    description: "Redo the previously undone action",
    category: "Edit",
    defaultBinding: "mod+shift+z, mod+y",
    customizable: true,
  },
  {
    id: "duplicate",
    action: "Duplicate",
    description: "Duplicate selected objects",
    category: "Edit",
    defaultBinding: "mod+d",
    customizable: true,
  },
  {
    id: "copy",
    action: "Copy",
    description: "Copy selected objects to clipboard",
    category: "Edit",
    defaultBinding: "mod+c",
    customizable: true,
  },
  {
    id: "paste",
    action: "Paste",
    description: "Paste objects from clipboard",
    category: "Edit",
    defaultBinding: "mod+v",
    customizable: true,
  },
  {
    id: "cut",
    action: "Cut",
    description: "Cut selected objects to clipboard",
    category: "Edit",
    defaultBinding: "mod+x",
    customizable: true,
  },
  {
    id: "delete",
    action: "Delete",
    description: "Delete unlocked selected objects or the selected reference image",
    category: "Edit",
    defaultBinding: "delete, backspace",
    customizable: true,
  },

  // Selection & Grouping
  {
    id: "select-all",
    action: "Select all",
    description: "Select all unlocked visible objects",
    category: "Selection",
    defaultBinding: "mod+a",
    customizable: true,
  },
  {
    id: "deselect",
    action: "Deselect / Cancel",
    description: "Cancel active drawing, exit group, or clear selection",
    category: "Selection",
    defaultBinding: "escape",
    customizable: false,
    allowInInput: true,
  },
  {
    id: "group",
    action: "Group",
    description: "Group selected objects together",
    category: "Selection",
    defaultBinding: "mod+g",
    customizable: true,
  },
  {
    id: "ungroup",
    action: "Ungroup",
    description: "Ungroup selected grouped objects",
    category: "Selection",
    defaultBinding: "mod+shift+g",
    customizable: true,
  },
  {
    id: "lock-selection",
    action: "Lock / Unlock selection",
    description: "Toggle lock state of selected objects",
    category: "Selection",
    defaultBinding: "mod+shift+l",
    customizable: true,
  },

  // View & Commands
  {
    id: "command-palette",
    action: "Search commands",
    description: "Find a tool or command by name, category or shortcut",
    category: "View",
    defaultBinding: "mod+k",
    customizable: true,
    allowInInput: true,
  },
  {
    id: "keyboard-help",
    action: "Open Guides",
    description: "Open keyboard shortcuts and guides in a new tab",
    category: "View",
    defaultBinding: "?",
    customizable: true,
  },
  {
    id: "toggle-snap",
    action: "Toggle snapping",
    description: "Enable or disable smart snapping",
    category: "View",
    defaultBinding: "n",
    customizable: true,
  },
  {
    id: "fit-drawing",
    action: "Fit entire drawing",
    description: "Zoom and center to fit all visible objects",
    category: "View",
    defaultBinding: "shift+1, z f",
    customizable: true,
  },
  {
    id: "zoom-selected",
    action: "Zoom to selected",
    description: "Zoom and center on the current selection",
    category: "View",
    defaultBinding: "shift+2, z s",
    customizable: true,
  },
  {
    id: "zoom-100",
    action: "Zoom to 100%",
    description: "Reset canvas zoom to 100%",
    category: "View",
    defaultBinding: "mod+0, z 0",
    customizable: true,
  },
  {
    id: "zoom-in",
    action: "Zoom in",
    description: "Zoom into the canvas",
    category: "View",
    defaultBinding: "mod+=, mod+plus",
    customizable: true,
  },
  {
    id: "zoom-out",
    action: "Zoom out",
    description: "Zoom out from the canvas",
    category: "View",
    defaultBinding: "mod+-",
    customizable: true,
  },

  // Tools
  {
    id: "tool-select",
    action: "Select tool",
    description: "Select, move, resize, and rotate objects",
    category: "Tools",
    defaultBinding: "v",
    customizable: true,
    toolId: "select",
  },
  {
    id: "tool-wall",
    action: "Wall tool",
    description: "Draw continuous architectural walls",
    category: "Tools",
    defaultBinding: "w",
    customizable: true,
    toolId: "wall",
  },
  {
    id: "tool-room",
    action: "Room tool",
    description: "Click opposite corners to draw a room with four walls",
    category: "Tools",
    defaultBinding: "r",
    customizable: true,
    toolId: "room",
  },
  {
    id: "tool-floor-box",
    action: "Floor box tool",
    description: "Draw a rectangular floor surface without adding walls",
    category: "Tools",
    defaultBinding: "shift+r",
    customizable: true,
    toolId: "floor-box",
  },
  {
    id: "tool-floor-pen",
    action: "Floor pen tool",
    description: "Draw a custom floor outline",
    category: "Tools",
    defaultBinding: "shift+p",
    customizable: true,
    toolId: "floor-pen",
  },
  {
    id: "tool-rectangle",
    action: "Rectangle tool",
    description: "Draw a structural rectangle",
    category: "Tools",
    defaultBinding: "u",
    customizable: true,
    toolId: "rectangle",
  },
  {
    id: "tool-line",
    action: "Line tool",
    description: "Draw a drafting line segment",
    category: "Tools",
    defaultBinding: "l",
    customizable: true,
    toolId: "line",
  },
  {
    id: "tool-door",
    action: "Door tool",
    description: "Place a hinged door snapped to walls",
    category: "Tools",
    defaultBinding: "o",
    customizable: true,
    toolId: "door",
  },
  {
    id: "tool-window",
    action: "Window tool",
    description: "Place a window snapped to walls",
    category: "Tools",
    defaultBinding: "shift+w",
    customizable: true,
    toolId: "window",
  },
  {
    id: "tool-furniture",
    action: "Furniture tool",
    description: "Place the selected item from the furniture library",
    category: "Tools",
    defaultBinding: "f",
    customizable: true,
    toolId: "furniture-asset",
  },
  {
    id: "tool-measurement",
    action: "Measurement tool",
    description: "Click two points to add a dimension with a horizontal label",
    category: "Tools",
    defaultBinding: "m",
    customizable: true,
    toolId: "linear-dimension",
  },
  {
    id: "tool-dimension",
    action: "Dimension tool",
    description: "Place a dimension along the line between two points",
    category: "Tools",
    defaultBinding: "i",
    customizable: true,
    toolId: "aligned-dimension",
  },
  {
    id: "tool-pan",
    action: "Pan tool",
    description: "Pan around the 2D workspace",
    category: "Tools",
    defaultBinding: "h",
    customizable: true,
    toolId: "pan",
  },
  {
    id: "tool-electrical",
    action: "Electrical tool",
    description: "Place electrical fixtures (Light)",
    category: "Tools",
    defaultBinding: "e",
    customizable: true,
    toolId: "light",
  },
  {
    id: "tool-landscape",
    action: "Landscape tool",
    description: "Place landscape elements (Trees)",
    category: "Tools",
    defaultBinding: "g",
    customizable: true,
    toolId: "tree",
  },
  {
    id: "tool-text",
    action: "Text / Label tool",
    description: "Place an annotation text label",
    category: "Tools",
    defaultBinding: "t",
    customizable: true,
    toolId: "text",
  },
];

export interface ParsedChord {
  mod: boolean;
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

export function normalizeKeyToken(token: string): string {
  const lower = token.trim().toLowerCase();
  if (lower === "esc") return "escape";
  if (lower === "del") return "delete";
  if (lower === "plus") return "+";
  if (lower === "minus") return "-";
  if (lower === "spacebar" || lower === " ") return "space";
  return lower;
}

export function parseChord(chordStr: string): ParsedChord | null {
  const tokens = chordStr
    .trim()
    .split("+")
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const chord: ParsedChord = {
    mod: false,
    ctrl: false,
    meta: false,
    shift: false,
    alt: false,
    key: "",
  };

  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i].toLowerCase();
    if (i < tokens.length - 1) {
      if (raw === "mod" || raw === "ctrl/cmd") chord.mod = true;
      else if (raw === "ctrl" || raw === "control") chord.ctrl = true;
      else if (raw === "cmd" || raw === "meta") chord.meta = true;
      else if (raw === "shift") chord.shift = true;
      else if (raw === "alt" || raw === "option") chord.alt = true;
    } else {
      chord.key = normalizeKeyToken(raw);
    }
  }

  if (!chord.key) return null;
  return chord;
}

export function parseBindingAliases(binding: string): ParsedChord[][] {
  return binding
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean)
    .map((alias) =>
      alias
        .split(/\s+/)
        .map(parseChord)
        .filter((c): c is ParsedChord => c !== null)
    )
    .filter((seq) => seq.length > 0);
}

export function canonicalizeChord(chord: ParsedChord): string {
  const parts: string[] = [];
  if (chord.mod) parts.push("mod");
  if (chord.ctrl) parts.push("ctrl");
  if (chord.meta) parts.push("meta");
  if (chord.alt) parts.push("alt");
  if (chord.shift) parts.push("shift");
  parts.push(chord.key);
  return parts.join("+");
}

export function canonicalizeSequence(seq: ParsedChord[]): string {
  return seq.map(canonicalizeChord).join(" ");
}

export function formatChordForDisplay(
  chord: ParsedChord,
  isMac = isMacPlatform()
): string {
  const parts: string[] = [];
  if (chord.mod) parts.push(isMac ? "⌘" : "Ctrl");
  if (chord.ctrl) parts.push(isMac ? "⌃" : "Ctrl");
  if (chord.meta) parts.push(isMac ? "⌘" : "Meta");
  if (chord.alt) parts.push(isMac ? "⌥" : "Alt");
  if (chord.shift) parts.push(isMac ? "⇧" : "Shift");

  const keyLabelMap: Record<string, string> = {
    escape: "Esc",
    delete: "Del",
    backspace: "Backspace",
    space: "Space",
    arrowup: "↑",
    arrowdown: "↓",
    arrowleft: "←",
    arrowright: "→",
    enter: "Enter",
  };
  const keyText =
    keyLabelMap[chord.key] ??
    (chord.key.length === 1 ? chord.key.toUpperCase() : chord.key);
  parts.push(keyText);
  return isMac ? parts.join("") : parts.join("+");
}

export function formatBindingDisplay(
  binding: string,
  isMac = isMacPlatform(),
  primaryOnly = true
): string {
  const aliases = parseBindingAliases(binding);
  if (aliases.length === 0) return "";
  const formatSeq = (seq: ParsedChord[]) =>
    seq.map((c) => formatChordForDisplay(c, isMac)).join(" then ");
  if (primaryOnly) {
    return formatSeq(aliases[0]);
  }
  return aliases.map(formatSeq).join(" / ");
}

export function getShortcutDefinition(id: string): ShortcutDefinition | undefined {
  return SHORTCUT_REGISTRY.find((s) => s.id === id);
}

export function getEffectiveBinding(
  id: string,
  customShortcuts: Record<string, string> = {}
): string {
  const override = customShortcuts[id];
  if (typeof override === "string" && override.trim() !== "") {
    return override.trim();
  }
  return getShortcutDefinition(id)?.defaultBinding ?? "";
}

export function getToolShortcutDisplay(
  toolId: ToolId,
  customShortcuts: Record<string, string> = {},
  isMac = isMacPlatform()
): string | undefined {
  const def = SHORTCUT_REGISTRY.find((s) => s.toolId === toolId);
  if (!def) return undefined;
  const binding = getEffectiveBinding(def.id, customShortcuts);
  return formatBindingDisplay(binding, isMac, true) || undefined;
}

export function eventToCanonicalChord(
  e: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
  isMac = isMacPlatform()
): string | null {
  const keyLower = e.key.toLowerCase();
  if (
    keyLower === "control" ||
    keyLower === "meta" ||
    keyLower === "shift" ||
    keyLower === "alt"
  ) {
    return null;
  }

  let normalizedKey = normalizeKeyToken(e.key);
  if (e.code === "Space") normalizedKey = "space";
  if (e.code.startsWith("Digit") && e.shiftKey && normalizedKey !== "?" && normalizedKey !== "+") {
    // e.g. Shift+1 produces "!" on US keyboards; normalize using Digit1 -> "1"
    normalizedKey = e.code.slice(5);
  }
  if (normalizedKey === "?") {
    // "?" already implies Shift+/ on most layouts; treat as bare "?" without redundant shift
    return canonicalizeChord({
      mod: isMac ? e.metaKey : e.ctrlKey,
      ctrl: isMac ? e.ctrlKey : false,
      meta: isMac ? false : e.metaKey,
      alt: e.altKey,
      shift: false,
      key: "?",
    });
  }

  const mod = isMac ? e.metaKey : e.ctrlKey;
  const extraCtrl = isMac ? e.ctrlKey : false;
  const extraMeta = !isMac ? e.metaKey : false;

  return canonicalizeChord({
    mod,
    ctrl: extraCtrl,
    meta: extraMeta,
    alt: e.altKey,
    shift: e.shiftKey && normalizedKey !== "+",
    key: normalizedKey,
  });
}
