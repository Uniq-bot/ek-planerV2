"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { GripVertical } from "lucide-react";
import type { PanelSide } from "@/lib/editor/panelWidths";

type Props = {
  side: PanelSide;
  width: number;
  min: number;
  max: number;
  open: boolean;
  onPreview: (width: number | null) => void;
  onCommit: (width: number | null) => void;
  children: ReactNode;
};

export function ResizablePanel({ side, width, min, max, open, onPreview, onCommit, children }: Props) {
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const label = side === "left" ? "Tools" : "Inspector";
  const panelId = `editor-${side}-panel`;
  const clamp = (value: number) => Math.round(Math.max(min, Math.min(max, value)));
  const direction = side === "left" ? 1 : -1;

  function finish(event: PointerEvent<HTMLDivElement>, commit: boolean) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    if (commit && Math.abs(event.clientX - active.x) >= 1) {
      onCommit(clamp(active.width + direction * (event.clientX - active.x)));
    }
    onPreview(null);
  }

  return (
    <div className="relative z-20 hidden h-full shrink-0 lg:flex" style={{ width }}>
      <div id={panelId} className="editor-side-panel flex h-full w-full">{children}</div>
      {open && <div role="separator" tabIndex={0} aria-orientation="vertical" aria-controls={panelId}
        aria-label={`Resize ${label} panel`} aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
        aria-valuetext={`${width} pixels`}
        title={`Drag to resize ${label}. Double-click to reset.`}
        className={`group absolute inset-y-0 z-30 flex w-3 touch-none cursor-col-resize select-none items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${side === "left" ? "-right-2" : "-left-2"}`}
        onPointerDown={(event) => {
          if (event.button !== 0 || drag.current) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, width };
        }}
        onPointerMove={(event) => {
          const active = drag.current;
          if (active?.id === event.pointerId) onPreview(clamp(active.width + direction * (event.clientX - active.x)));
        }}
        onPointerUp={(event) => finish(event, true)}
        onPointerCancel={(event) => finish(event, false)}
        onLostPointerCapture={(event) => finish(event, false)}
        onDoubleClick={() => onCommit(null)}
        onKeyDown={(event) => {
          let value: number | null;
          const step = event.shiftKey ? 32 : 8;
          if (event.key === "ArrowLeft") value = clamp(width - step * direction);
          else if (event.key === "ArrowRight") value = clamp(width + step * direction);
          else if (event.key === "Home") value = min;
          else if (event.key === "End") value = max;
          else if (event.key === "Enter") value = null;
          else if (event.key === "Escape" && drag.current) {
            drag.current = null;
            onPreview(null);
            event.stopPropagation();
            return;
          } else return;
          event.preventDefault();
          event.stopPropagation();
          onCommit(value);
        }}>
        <span aria-hidden="true" className="grid h-9 w-2 place-items-center rounded-full bg-slate-200 text-slate-600 group-hover:bg-blue-100 group-hover:text-blue-700 group-focus-visible:bg-blue-100">
          <GripVertical className="size-3" />
        </span>
      </div>}
    </div>
  );
}
