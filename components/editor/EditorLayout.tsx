"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import dynamic from "next/dynamic";
import { Ruler } from "lucide-react";

import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { usePreferencesStore } from "@/store/preferencesStore";
import { useEditorShortcuts } from "@/lib/keyboard/useEditorShortcuts";

import { RulerCanvas } from "@/components/canvas/RulerCanvas";

import { AccountProvider } from "@/components/auth/AccountProvider";
import { TopToolbar } from "./TopToolbar";
import type { CatalogSelection } from "./CatalogSidebar";
import { ResizablePanel } from "./ResizablePanel";
import { MIN_PANEL, resolvePanelWidths } from "@/lib/editor/panelWidths";
import type { MobilePanel } from "./MobileEditorPanels";
import { ViewerLoading } from "@/components/ui/ViewerLoading";

const DesignPlanner = dynamic(() => import("./DesignPlanner"));
const LeftToolbar = dynamic(() => import("./LeftToolbar").then((mod) => mod.LeftToolbar));
const RightInspector = dynamic(() => import("./RightInspector").then((mod) => mod.RightInspector));
const MobileEditorPanels = dynamic(() => import("./MobileEditorPanels").then((mod) => mod.MobileEditorPanels));
const CatalogSidebar = dynamic(() => import("./CatalogSidebar").then((mod) => mod.CatalogSidebar));
const ToolSearchDialog = dynamic(() => import("@/components/panels/ToolSearchDialog").then((mod) => mod.ToolSearchDialog));
const BottomStatusBar = dynamic(() => import("./BottomStatusBar").then((mod) => mod.BottomStatusBar));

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

const COMPACT_EDITOR = "(width < 64rem)";
function subscribeToEditorWidth(onChange: () => void) {
  const query = window.matchMedia(COMPACT_EDITOR);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const readCompactEditor = () => window.matchMedia(COMPACT_EDITOR).matches;
const desktopSnapshot = () => false;
const readViewportWidth = () => document.documentElement.clientWidth;
const serverViewportWidth = () => 1280;
function subscribeViewportWidth(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

function EditorWorkspace() {
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [catalog, setCatalog] = useState<CatalogSelection | null>(null);
  const subscribe = useCallback((onChange: () => void) => subscribeToEditorWidth(() => {
    setMobilePanel(null);
    setCatalog(null);
    onChange();
  }), []);
  const compact = useSyncExternalStore(subscribe, readCompactEditor, desktopSnapshot);
  const viewportWidth = useSyncExternalStore(subscribeViewportWidth, readViewportWidth, serverViewportWidth);
  const leftOpen = useEditorStore((s) => s.leftSidebarOpen);
  const rightOpen = useEditorStore((s) => s.rightSidebarOpen);
  const leftSaved = usePreferencesStore((s) => s.preferences.leftPanelWidth);
  const rightSaved = usePreferencesStore((s) => s.preferences.rightPanelWidth);
  const updatePreferences = usePreferencesStore((s) => s.updatePreferences);
  const [leftPreview, setLeftPreview] = useState<number | null>(null);
  const [rightPreview, setRightPreview] = useState<number | null>(null);
  const { widths, limits } = resolvePanelWidths(viewportWidth, {
    left: leftPreview ?? leftSaved,
    right: rightPreview ?? rightSaved,
  }, { left: leftOpen, right: rightOpen });
  const workspaceMode = useEditorStore((s) => s.workspaceMode);
  const setWorkspaceMode = useEditorStore((s) => s.setWorkspaceMode);
  const initializeFromStorage = useProjectStore(
    (s) => s.initializeFromStorage
  );
  const initializePreferences = usePreferencesStore(
    (s) => s.initializePreferences
  );

  const designStep = useEditorStore((s) => s.designStep);
  const toolSearchOpen = useEditorStore((s) => s.toolSearchOpen);
  const showRulers = useProjectStore((s) => s.project.settings.showRulers);
  const unit = useProjectStore((s) => s.project.settings.unit);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  useEffect(() => {
    initializeFromStorage();
    initializePreferences();
  }, [initializeFromStorage, initializePreferences]);

  const notice = useProjectStore(s => s.notice);
  useEffect(() => {
    if (notice) toast.warning(notice, { duration: 10000 });
  }, [notice]);

  useEffect(() => {
    const flush = () => {
      const state = useProjectStore.getState();
      if (state.saveStatus === "unsaved") state.saveNow();
    };
    const onHide = () => { if (document.hidden) flush(); };
    const onLeave = (event: BeforeUnloadEvent) => {
      flush();
      if (useProjectStore.getState().saveStatus === "error") {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", onLeave);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  useEditorShortcuts(workspaceMode === "2d" && !(compact && mobilePanel));

  return (
    <div className="editor-shell flex h-dvh w-full flex-col overflow-hidden text-sm text-slate-900">
      <TopToolbar
        workspaceMode={workspaceMode}
        onWorkspaceModeChange={(mode) => { setMobilePanel(null); setCatalog(null); setWorkspaceMode(mode); }}
      />

      {workspaceMode === "2d" && compact && <MobileEditorPanels panel={mobilePanel} setPanel={setMobilePanel} />}
      <div className={`flex min-h-0 flex-1 overflow-hidden ${workspaceMode === "2d" ? "editor-workspace-frame" : ""}`}>
        {workspaceMode === "2d" && !compact && <ResizablePanel side="left" open={leftOpen} width={widths.left}
          min={MIN_PANEL.left} max={limits.left} onPreview={setLeftPreview} onCommit={(leftPanelWidth) => updatePreferences({ leftPanelWidth })}>
          <LeftToolbar catalog={catalog} onCatalogChange={setCatalog} />
        </ResizablePanel>}

        <main className={`relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#F7F7F5] ${workspaceMode === "2d" ? "editor-canvas-frame" : ""}`}>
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
                    className="flex h-6 w-7 shrink-0 cursor-pointer items-center justify-center border-b border-r border-slate-200 bg-white font-mono text-2xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    {unit}
                  </button>

                  <div className="min-w-0 flex-1">
                    <RulerCanvas orientation="horizontal" />
                  </div>
                </div>
              )}

              <div className="flex min-h-0 flex-1 overflow-hidden">
                {showRulers && <RulerCanvas orientation="vertical" />}

                <div className="relative min-w-0 flex-1 overflow-hidden">
                  {!showRulers && (
                    <button
                      type="button"
                      onClick={() => updateSettings({ showRulers: true })}
                      title="Show rulers"
                      className="absolute left-2 top-2 z-20 flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white/95 px-2 py-1 text-2xs font-medium text-slate-600 shadow-xs hover:bg-white"
                    >
                      <Ruler className="h-3 w-3" />
                      Rulers
                    </button>
                  )}

                  <DrawingCanvas />
                </div>
              </div>
              {!compact && catalog && (
                <CatalogSidebar
                  selection={catalog}
                  insetForRuler={showRulers}
                  onClose={() => setCatalog(null)}
                />
              )}
            </section>
          ) : (
            <Viewer3DWorkspace />
          )}
        </main>

        {workspaceMode === "2d" && !compact && <ResizablePanel side="right" open={rightOpen} width={widths.right}
          min={MIN_PANEL.right} max={limits.right} onPreview={setRightPreview} onCommit={(rightPanelWidth) => updatePreferences({ rightPanelWidth })}>
          <RightInspector />
        </ResizablePanel>}
      </div>

      {workspaceMode === "2d" && (
        <>
          <BottomStatusBar />
          {designStep !== undefined && <DesignPlanner step={designStep} />}
          {toolSearchOpen && <ToolSearchDialog />}
        </>
      )}
    </div>
  );
}
