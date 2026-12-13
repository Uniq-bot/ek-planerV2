import { create } from "zustand";
import type { MeasurementUnit } from "@/types/project";

export type WheelBehavior = "zoom" | "pan";

export interface InteractionPreferences {
  wheelBehavior: WheelBehavior;
  leftPanelWidth: number | null;
  rightPanelWidth: number | null;
  zoomSensitivity: number;
  snapTolerancePx: number;
  defaultUnit: MeasurementUnit;
  smallNudgeMm: number;
  largeNudgeMm: number;
  precisionNudgeMm: number;
  showTooltips: boolean;
  showContextualTips: boolean;
  enableOnboarding: boolean;
  onboardingCompleted: boolean;
  dismissedTipIds: string[];
  recentCommandIds: string[];
  /** Map from shortcut action ID to custom key binding string (e.g. "mod+d" or "g d") */
  customShortcuts: Record<string, string>;
}

const PREFS_STORAGE_KEY = "ek-planner:preferences:v1";

export const DEFAULT_INTERACTION_PREFERENCES: InteractionPreferences = {
  wheelBehavior: "zoom",
  leftPanelWidth: null,
  rightPanelWidth: null,
  zoomSensitivity: 1,
  snapTolerancePx: 4,
  defaultUnit: "m",
  smallNudgeMm: 0.0001,
  largeNudgeMm: 0.0001,
  precisionNudgeMm: 0.0001,
  showTooltips: true,
  showContextualTips: true,
  enableOnboarding: true,
  onboardingCompleted: false,
  dismissedTipIds: [],
  recentCommandIds: [],
  customShortcuts: {},
};

function loadPreferences(): InteractionPreferences {
  if (typeof window === "undefined") {
    return { ...DEFAULT_INTERACTION_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_INTERACTION_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<InteractionPreferences>;
    return {
      ...DEFAULT_INTERACTION_PREFERENCES,
      ...parsed,
      smallNudgeMm: parsed.smallNudgeMm === 1 ? 0.0001 : parsed.smallNudgeMm ?? 0.0001,
      largeNudgeMm: parsed.largeNudgeMm === 10 ? 0.0001 : parsed.largeNudgeMm ?? 0.0001,
      precisionNudgeMm: parsed.precisionNudgeMm === 50 || parsed.precisionNudgeMm === 0.01
        ? DEFAULT_INTERACTION_PREFERENCES.precisionNudgeMm
        : parsed.precisionNudgeMm ?? DEFAULT_INTERACTION_PREFERENCES.precisionNudgeMm,
      dismissedTipIds: Array.isArray(parsed.dismissedTipIds)
        ? parsed.dismissedTipIds
        : [],
      recentCommandIds: Array.isArray(parsed.recentCommandIds)
        ? parsed.recentCommandIds
        : [],
      customShortcuts:
        parsed.customShortcuts && typeof parsed.customShortcuts === "object"
          ? parsed.customShortcuts
          : {},
    };
  } catch {
    return { ...DEFAULT_INTERACTION_PREFERENCES };
  }
}

function persistPreferences(prefs: InteractionPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

interface PreferencesState {
  preferences: InteractionPreferences;
  hydrated: boolean;
  initializePreferences: () => void;
  updatePreferences: (patch: Partial<InteractionPreferences>) => void;
  setCustomShortcut: (shortcutId: string, binding: string) => void;
  resetCustomShortcut: (shortcutId: string) => void;
  resetAllShortcuts: () => void;
  dismissTip: (tipId: string) => void;
  recordRecentCommand: (commandId: string) => void;
  restoreDefaults: () => void;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  preferences: { ...DEFAULT_INTERACTION_PREFERENCES },
  hydrated: false,

  initializePreferences: () => {
    if (get().hydrated) return;
    const loaded = loadPreferences();
    set({ preferences: loaded, hydrated: true });
  },

  updatePreferences: (patch) => {
    const next: InteractionPreferences = {
      ...get().preferences,
      ...patch,
    };
    persistPreferences(next);
    set({ preferences: next });
  },

  setCustomShortcut: (shortcutId, binding) => {
    const current = get().preferences;
    const next: InteractionPreferences = {
      ...current,
      customShortcuts: {
        ...current.customShortcuts,
        [shortcutId]: binding,
      },
    };
    persistPreferences(next);
    set({ preferences: next });
  },

  resetCustomShortcut: (shortcutId) => {
    const current = get().preferences;
    const nextMap = { ...current.customShortcuts };
    delete nextMap[shortcutId];
    const next: InteractionPreferences = {
      ...current,
      customShortcuts: nextMap,
    };
    persistPreferences(next);
    set({ preferences: next });
  },

  resetAllShortcuts: () => {
    const next: InteractionPreferences = {
      ...get().preferences,
      customShortcuts: {},
    };
    persistPreferences(next);
    set({ preferences: next });
  },

  dismissTip: (tipId) => {
    const current = get().preferences;
    if (current.dismissedTipIds.includes(tipId)) return;
    const next: InteractionPreferences = {
      ...current,
      dismissedTipIds: [...current.dismissedTipIds, tipId],
    };
    persistPreferences(next);
    set({ preferences: next });
  },

  recordRecentCommand: (commandId) => {
    const current = get().preferences;
    const filtered = current.recentCommandIds.filter((id) => id !== commandId);
    const nextRecents = [commandId, ...filtered].slice(0, 8);
    const next: InteractionPreferences = {
      ...current,
      recentCommandIds: nextRecents,
    };
    persistPreferences(next);
    set({ preferences: next });
  },

  restoreDefaults: () => {
    const fresh: InteractionPreferences = {
      ...DEFAULT_INTERACTION_PREFERENCES,
      onboardingCompleted: get().preferences.onboardingCompleted,
    };
    persistPreferences(fresh);
    set({ preferences: fresh });
  },
}));
