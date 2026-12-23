"use client";

import { useEffect, useState } from "react";
import { MousePointer2, Square, PencilRuler, X } from "lucide-react";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { getToolDefinition } from "@/types/tools";

const START_PROMPT_KEY = "ek-planner:start-prompt-seen:v1";
let seenThisSession = false;

function StartDrawingPrompt() {
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const [visible, setVisible] = useState(() => {
    if (seenThisSession) return false;
    try {
      return !window.localStorage.getItem(START_PROMPT_KEY);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!visible) return;
    seenThisSession = true;
    try {
      window.localStorage.setItem(START_PROMPT_KEY, "1");
    } catch {
      // The session flag still works when browser storage is unavailable.
    }
  }, [visible]);

  if (!visible) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <div className="pointer-events-auto relative max-w-sm rounded-xl border border-slate-200 bg-white/95 p-6 text-center shadow-sm">
        <button type="button" aria-label="Dismiss drawing tips" onClick={() => setVisible(false)}
          className="absolute right-2 top-2 rounded p-1.5 text-slate-500 hover:bg-slate-100">
          <X className="h-4 w-4" />
        </button>
        <PencilRuler className="mx-auto mb-3 h-7 w-7 text-blue-600" />
        <h2 className="text-base font-semibold text-slate-900">Plan your space</h2>
        <p className="mt-2 text-xs leading-5 text-slate-500">Start with the people, site and rooms you need, or draw directly on the canvas.</p>
        <button type="button" className="mt-4 w-full rounded-md bg-blue-600 py-2 text-xs font-medium text-white hover:bg-blue-700"
          onClick={() => { setVisible(false); useEditorStore.setState({ designStep: 0 }); }}>Start a design brief</button>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" onClick={() => setActiveTool("room")} className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"><Square className="h-3.5 w-3.5" />Draw a room</button>
          <button type="button" onClick={() => setActiveTool("wall")} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">Draw walls</button>
        </div>
      </div>
    </div>
  );
}

export function CanvasGuidance({ empty, drawing, selectionHint }: { empty: boolean; drawing: boolean; selectionHint?: string }) {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const pending = useEditorStore(s => s.pendingRoom);
  const planned = useProjectStore(s => pending?.projectId === s.project.id
    ? s.project.settings.designBrief?.rooms.find(room => room.id === pending.id)
    : undefined);
  const selectedCount = useEditorStore((s) => s.selectedIds.length);
  const tool = getToolDefinition(activeTool);
  const idle = activeTool === "select" || activeTool === "pan";

  if (empty && idle) return <StartDrawingPrompt />;
  if (drawing || (idle && !selectedCount && !selectionHint)) return null;
  const hint = idle
    ? selectionHint ?? `${selectedCount} selected · Shift-drag for straight movement · Shift-click to add to selection`
    : tool.interaction === "box" ? "Click the first corner, then the opposite corner"
    : tool.interaction === "two-point" ? "Click a start point, then an end point · Type a length for precision"
    : tool.interaction === "polyline" ? "Click to add corners · Enter to finish"
    : ["door", "window", "sliding-door", "opening"].includes(activeTool) ? "Click a wall to place · R to change orientation"
    : "Click in the plan to place";

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
      <div className="flex max-w-full items-center gap-2 rounded-lg border border-slate-200/70 bg-white/95 px-3 py-2 text-2xs text-slate-600 shadow-xs">
        <MousePointer2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
        <span className="min-w-0"><strong className="mr-2 font-semibold text-slate-800">{planned ? [planned.name, planned.area ? `${planned.area} m² target` : "", planned.near].filter(Boolean).join(" · ") : tool.name}</strong>{hint}</span>
        {!idle && <button type="button" onClick={() => setActiveTool("select")} className="pointer-events-auto shrink-0 rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50">Done</button>}
      </div>
    </div>
  );
}
