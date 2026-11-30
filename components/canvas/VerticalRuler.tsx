"use client";

import { useEffect, useRef } from "react";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import { renderRulerCanvas } from "@/lib/measurements/rulerRenderer";

export function VerticalRuler() {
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
        orientation: "vertical",
        panPx: pan.y,
        zoom,
        unit,
        cursorMm: cursorWorldMm ? cursorWorldMm.y : null,
      });
    };

    draw();

    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [pan.y, zoom, unit, cursorWorldMm]);

  return (
    <div className="w-7 h-full bg-white select-none overflow-hidden shrink-0">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
