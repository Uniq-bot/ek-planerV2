"use client";

import { useEffect } from "react";
import { Line, Rect } from "react-konva";
import type { PlotObject } from "@/types/objects";
import { rectanglePolygon } from "@/lib/geometry/floorOpening";
import { scalePlotFromCorner } from "@/lib/geometry/plot";
import { finishPlotResize, previewPlotResize } from "@/lib/commands/plotResizeCommand";
import { useEditorStore } from "@/store/editorStore";

function corners(plot: PlotObject) {
  return rectanglePolygon(plot.x, plot.y, plot.width, plot.depth, plot.rotation);
}

export function PlotResizeHandles({ plot, scale }: { plot: PlotObject; scale: number }) {
  const displayed = useEditorStore(s => s.plotResizePreview?.source === plot ? s.plotResizePreview.next : plot);
  useEffect(() => () => finishPlotResize(plot, true), [plot]);
  const frame = corners(displayed);
  const size = 10 / scale;
  return <>
    <Line points={frame.flatMap(p => [p.x, p.y])} closed listening={false}
      opacity={0.45} stroke="#2563eb" strokeWidth={1 / scale} dash={[5 / scale, 4 / scale]} />
    {corners(plot).map((origin, index) => (
      <Rect key={index} {...frame[index]} draggable width={size} height={size}
        offsetX={size / 2} offsetY={size / 2} cornerRadius={2 / scale}
        fill="white" stroke="#2563eb" strokeWidth={1.5 / scale} hitStrokeWidth={8 / scale}
        onMouseEnter={event => {
          const stage = event.target.getStage();
          if (stage) stage.container().style.cursor = index % 2 ? "nesw-resize" : "nwse-resize";
        }}
        onMouseLeave={event => {
          const stage = event.target.getStage();
          if (stage) stage.container().style.cursor = "";
        }}
        onDragMove={event => {
          const next = scalePlotFromCorner(plot, origin, event.target.position());
          event.target.position(corners(next ?? plot)[index]);
          previewPlotResize(plot, next);
        }}
        onDragEnd={() => finishPlotResize(plot)}
      />
    ))}
  </>;
}
