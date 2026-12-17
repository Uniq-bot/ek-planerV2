"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { renderRulerCanvas, renderRulerCursor } from "@/lib/measurements/rulerRenderer";

export function RulerCanvas({ orientation }: { orientation: "horizontal" | "vertical" }) {
  const ticks = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLCanvasElement>(null);
  const axis = orientation === "horizontal" ? "x" : "y";
  const panPx = useEditorStore((s) => s.pan[axis]);
  const zoom = useEditorStore((s) => s.zoom);
  const cursorMm = useEditorStore((s) => s.cursorWorldMm?.[axis] ?? null);
  const unit = useProjectStore((s) => s.project.settings.unit);

  const drawTicks = useEffectEvent(() => {
    if (ticks.current) renderRulerCanvas({ canvas: ticks.current, orientation, panPx, zoom, unit });
  });
  const drawCursor = useEffectEvent(() => {
    if (cursor.current) renderRulerCursor({ canvas: cursor.current, orientation, panPx, zoom, unit, cursorMm });
  });

  useEffect(() => {
    const canvas = ticks.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => { drawTicks(); drawCursor(); });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { drawTicks(); }, [orientation, panPx, zoom, unit]);
  useEffect(() => { drawCursor(); }, [orientation, panPx, zoom, unit, cursorMm]);

  return (
    <div className={`relative shrink-0 select-none overflow-hidden bg-white ${axis === "x" ? "h-6 w-full" : "w-7 h-full"}`}>
      <canvas ref={ticks} className="block h-full w-full" />
      <canvas ref={cursor} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
