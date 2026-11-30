export {
  SHORTCUT_REGISTRY,
  formatBindingDisplay,
  getEffectiveBinding,
  getShortcutDefinition,
  getToolShortcutDisplay,
  type ShortcutCategory,
  type ShortcutDefinition,
} from "./shortcutRegistry";

import {
  SHORTCUT_REGISTRY,
  formatBindingDisplay,
  type ShortcutCategory,
} from "./shortcutRegistry";

export interface LegacyShortcutItem {
  id: string;
  action: string;
  keysDisplay: string;
  category: ShortcutCategory;
}

export const KEYBOARD_SHORTCUTS: LegacyShortcutItem[] = SHORTCUT_REGISTRY.map(
  (item) => ({
    id: item.id,
    action: item.action,
    keysDisplay: formatBindingDisplay(item.defaultBinding, false, false),
    category: item.category,
  })
);
