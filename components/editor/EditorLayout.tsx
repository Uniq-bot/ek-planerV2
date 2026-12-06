"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { Ruler } from "lucide-react";

import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { usePreferencesStore } from "@/store/preferencesStore";
import { useEditorShortcuts } from "@/lib/keyboard/useEditorShortcuts";

import { HorizontalRuler } from "@/components/canvas/HorizontalRuler";
import { VerticalRuler } from "@/components/canvas/VerticalRuler";
import { KeyboardShortcutsDialog } from "@/components/panels/KeyboardShortcutsDialog";
import { ToolSearchDialog } from "@/components/panels/ToolSearchDialog";

import { AccountProvider } from "@/components/auth/AccountProvider";
import { TopToolbar } from "./TopToolbar";
import { LeftToolbar } from "./LeftToolbar";
import { RightInspector } from "./RightInspector";
import { BottomStatusBar } from "./BottomStatusBar";
import { ViewerLoading } from "@/components/ui/ViewerLoading";

const DrawingCanvas = dynamic(
  () =>
    import("@/components/canvas/DrawingCanvas").then((mod) => ({
      default: mod.DrawingCanvas,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#F7F5F5] text-xs text-slate-500">
        Initializing 2D CAD workspace...
      </div>
    ),
  }
);

const Viewer3DWorkspace = dynamic(
  () =>
    import("@/components/viewer3d/Viewer3DWorkspace").then((mod) => ({
      default: mod.Viewer3DWorkspace,
    })),
  {
    ssr: false,
    loading: () => <ViewerLoading />,
  }
);

export function EditorLayout() {
  return <AccountProvider><EditorWorkspace /></AccountProvider>;
}

function EditorWorkspace() {
  const workspaceMode = useEditorStore((s) => s.workspaceMode);
  const setWorkspaceMode = useEditorStore((s) => s.setWorkspaceMode);
  const initializeFromStorage = useProjectStore(
    (s) => s.initializeFromStorage
  );
  const initializePreferences = usePreferencesStore(
    (s) => s.initializePreferences
  );

  const showRulers = useProjectStore((s) => s.project.settings.showRulers);
  const unit = useProjectStore((s) => s.project.settings.unit);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  useEffect(() => {
    initializeFromStorage();
    initializePreferences();
  }, [initializeFromStorage, initializePreferences]);

  useEditorShortcuts(workspaceMode === "2d");

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      <TopToolbar
        workspaceMode={workspaceMode}
        onWorkspaceModeChange={setWorkspaceMode}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {workspaceMode === "2d" && <LeftToolbar />}

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#F7F7F5]">
          {workspaceMode === "2d" ? (
            <section
              aria-label="2D floor plan workspace"
              data-testid="viewport-2d"
              className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            >
              {showRulers && (
                <div className="flex h-6 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateSettings({ showRulers: false })}
                    title={`Origin (0,0) · Unit: ${unit} · Click to hide rulers`}
                    className="flex h-6 w-7 shrink-0 cursor-pointer items-center justify-center border-b border-r border-slate-200 bg-white font-mono text-[9px] font-semibold text-slate-500 hover:bg-slate-50"
                  >
                    {unit}
                  </button>

                  <div className="min-w-0 flex-1">
                    <HorizontalRuler />
                  </div>
                </div>
              )}

              <div className="flex min-h-0 flex-1 overflow-hidden">
                {showRulers && <VerticalRuler />}

                <div className="relative min-w-0 flex-1 overflow-hidden">
                  {!showRulers && (
                    <button
                      type="button"
                      onClick={() => updateSettings({ showRulers: true })}
                      title="Show rulers"
                      className="absolute left-2 top-2 z-20 flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-medium text-slate-600 shadow-xs hover:bg-white"
                    >
                      <Ruler className="h-3 w-3" />
                      Rulers
                    </button>
                  )}

                  <DrawingCanvas />
                </div>
              </div>
            </section>
          ) : (
            <Viewer3DWorkspace />
          )}
        </main>

        {workspaceMode === "2d" && <RightInspector />}
      </div>

      {workspaceMode === "2d" && (
        <>
          <BottomStatusBar />
          <KeyboardShortcutsDialog />
          <ToolSearchDialog />
        </>
      )}
    </div>
  );
}
