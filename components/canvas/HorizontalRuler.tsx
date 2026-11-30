"use client";

import { useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { renderRulerCanvas } from "@/lib/measurements/rulerRenderer";

export function HorizontalRuler() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pan = useEditorStore((s) => s.pan);
  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldMm = useEditorStore((s) => s.cursorWorldMm);
  const unit = useProjectStore((s) => s.project.settings.unit);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      renderRulerCanvas({
        canvas,
        orientation: "horizontal",
        panPx: pan.x,
        zoom,
        unit,
        cursorMm: cursorWorldMm ? cursorWorldMm.x : null,
      });
    };

    draw();

    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [pan.x, zoom, unit, cursorWorldMm]);

  return (
    <div className="h-6 w-full bg-white select-none overflow-hidden shrink-0">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
