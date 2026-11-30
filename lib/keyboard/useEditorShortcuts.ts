"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { usePreferencesStore } from "@/store/preferencesStore";
import { resolveNudgeStepMm } from "@/lib/geometry/precision";
import {
  actionCopySelection,
  actionCutSelection,
  actionDeleteSelection,
  actionDuplicateSelection,
  actionGroupSelection,
  actionNudgeSelection,
  actionPasteClipboard,
  actionRedo,
  actionSaveProject,
  actionSelectAll,
  actionToggleLockSelection,
  actionUndo,
  actionUngroupSelection,
} from "@/lib/interactions/editorActions";
import { SHORTCUT_REGISTRY } from "./shortcutRegistry";
import { ShortcutManager, isTypingTarget } from "./shortcutManager";

const OPENING_TOOLS = new Set(["door", "window", "sliding-door", "opening"]);

export function useEditorShortcuts(active = true) {
  useEffect(() => {
    if (!active) return;

    const manager = new ShortcutManager({
      getCustomShortcuts: () =>
        usePreferencesStore.getState().preferences.customShortcuts,
      beforeMatch: (e) => {
        const editor = useEditorStore.getState();

        // While editing text inline, allow Escape to cancel editing
        if (editor.editingTextId) {
          if (e.key === "Escape") {
            editor.setEditingTextId(null);
            return true;
          }
          return false;
        }

        // Opening placement shortcuts (R rotates/cycles swing; arrows cycle swing)
        if (OPENING_TOOLS.has(editor.activeTool)) {
          if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "r") {
            e.preventDefault();
            if (editor.activeTool === "door") {
              editor.cycleOpeningPlacementSwing(1);
              toast.message(`Door swing: ${useEditorStore.getState().openingPlacementSwing}`);
            } else {
              editor.rotateOpeningPlacementOffset(90);
              toast.message(`Opening rotation: ${useEditorStore.getState().openingPlacementRotationOffset}°`);
            }
            return true;
          }
          if (!e.ctrlKey && !e.metaKey && !e.altKey && (
            e.key === "ArrowLeft" ||
            e.key === "ArrowRight" ||
            e.key === "ArrowUp" ||
            e.key === "ArrowDown"
          )) {
            e.preventDefault();
            const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
            editor.cycleOpeningPlacementSwing(step);
            toast.message(`Door swing: ${useEditorStore.getState().openingPlacementSwing}`);
            return true;
          }
        }

        return false;
      },
      handlers: {
        save: () => { actionSaveProject(); },
        undo: () => { actionUndo(); },
        redo: () => { actionRedo(); },
        duplicate: () => { actionDuplicateSelection(); },
        copy: () => { actionCopySelection(); },
        paste: () => { actionPasteClipboard(); },
        cut: () => { actionCutSelection(); },
        delete: () => { actionDeleteSelection(); },
        "select-all": () => { actionSelectAll(); },
        deselect: () => {
          const editor = useEditorStore.getState();
          if (editor.contextMenu) { editor.setContextMenu(null); return; }
          if (editor.toolSearchOpen) { editor.setToolSearchOpen(false); return; }
          if (editor.shortcutsDialogOpen) { editor.setShortcutsDialogOpen(false); return; }
          if (editor.settingsDialogOpen) { editor.setSettingsDialogOpen(false); return; }
          if (editor.enteredGroupId) { editor.setEnteredGroupId(null); return; }
          if (editor.selectedGuideId) { editor.setSelectedGuideId(null); return; }
          if (editor.selectedIds.length > 0) { editor.clearSelection(); return; }
          if (editor.activeTool !== "select") { editor.setActiveTool("select"); return; }
          return false;
        },
        group: () => { actionGroupSelection(); },
        ungroup: () => { actionUngroupSelection(); },
        "lock-selection": () => { actionToggleLockSelection(); },
        "command-palette": () => {
          const editor = useEditorStore.getState();
          editor.setToolSearchOpen(!editor.toolSearchOpen);
        },
        "keyboard-help": () => {
          const editor = useEditorStore.getState();
          editor.setShortcutsDialogOpen(!editor.shortcutsDialogOpen);
        },
        "toggle-snap": () => {
          const settings = useProjectStore.getState().project.settings;
          const next = !settings.snapEnabled;
          useProjectStore.getState().updateSettings({ snapEnabled: next });
          toast.message(next ? "Snapping enabled" : "Snapping disabled");
        },
        "fit-drawing": () => { useEditorStore.getState().fitToScreen(); },
        "zoom-selected": () => { useEditorStore.getState().zoomToSelected(); },
        "zoom-100": () => { useEditorStore.getState().setZoomExact(1); },
        "zoom-in": () => { useEditorStore.getState().zoomByFactor(1.15); },
        "zoom-out": () => { useEditorStore.getState().zoomByFactor(1 / 1.15); },
        ...Object.fromEntries(
          SHORTCUT_REGISTRY.filter((s) => s.toolId).map((s) => [
            s.id,
            () => { useEditorStore.getState().setActiveTool(s.toolId!); },
          ])
        ),
      },
    });

    const clearModifiers = () => {
      const editor = useEditorStore.getState();
      editor.setSpacePressed(false);
      editor.setCtrlPressed(false);
      editor.setShiftPressed(false);
      editor.setAltPressed(false);
      editor.setIsPanning(false);
      editor.setIsAltZooming(false);
      manager.resetSequence();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const typing = isTypingTarget(e.target);

      if (!typing) {
        if (e.code === "Space") {
          e.preventDefault();
          if (!useEditorStore.getState().isSpacePressed) {
            useEditorStore.getState().setSpacePressed(true);
          }
          return;
        }

        if (e.key === "Control" || e.key === "Meta") {
          if (!useEditorStore.getState().isCtrlPressed) {
            useEditorStore.getState().setCtrlPressed(true);
          }
        }

        if (e.key === "Shift") {
          if (!useEditorStore.getState().isShiftPressed) {
            useEditorStore.getState().setShiftPressed(true);
          }
        }

        if (e.key === "Alt") {
          if (!useEditorStore.getState().isAltPressed) {
            useEditorStore.getState().setAltPressed(true);
          }
        }
      }

      // Let centralized ShortcutManager match bindings & sequences
      if (manager.handleKeyDown(e)) {
        return;
      }

      if (typing) return;

      // Arrow keys: object nudging (1mm default, 10mm Shift, configurable Ctrl/Cmd precision)
      if (
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight" ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown"
      ) {
        // Alt + Up/Down quick zoom fallback
        if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            useEditorStore.getState().zoomByFactor(1.15);
            return;
          }
          if (e.key === "ArrowDown") {
            e.preventDefault();
            useEditorStore.getState().zoomByFactor(1 / 1.15);
            return;
          }
        }

        if (useEditorStore.getState().selectedIds.length === 0) return;

        const prefs = usePreferencesStore.getState().preferences;
        const stepMm = resolveNudgeStepMm(
          {
            shiftKey: e.shiftKey,
            ctrlOrMetaKey: e.ctrlKey || e.metaKey,
          },
          {
            smallNudgeMm: prefs.smallNudgeMm,
            largeNudgeMm: prefs.largeNudgeMm,
            precisionNudgeMm: prefs.precisionNudgeMm,
          }
        );

        e.preventDefault();
        if (e.key === "ArrowLeft") actionNudgeSelection(-stepMm, 0);
        else if (e.key === "ArrowRight") actionNudgeSelection(stepMm, 0);
        else if (e.key === "ArrowUp") actionNudgeSelection(0, -stepMm);
        else if (e.key === "ArrowDown") actionNudgeSelection(0, stepMm);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const editor = useEditorStore.getState();
      if (e.code === "Space") {
        editor.setSpacePressed(false);
        editor.setIsPanning(false);
      } else if (e.key === "Control" || e.key === "Meta") {
        editor.setCtrlPressed(false);
      } else if (e.key === "Shift") {
        editor.setShiftPressed(false);
      } else if (e.key === "Alt") {
        editor.setAltPressed(false);
        editor.setIsAltZooming(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearModifiers);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearModifiers);
      clearModifiers();
      manager.resetSequence();
    };
  }, [active]);
}
