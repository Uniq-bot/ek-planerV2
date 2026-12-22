"use client";

import { useState } from "react";
import { Group, Line, Rect, Text } from "react-konva";
import { toast } from "sonner";
import { resizeRoom } from "@/lib/commands/roomResizeCommand";
import { polylineLengthMm } from "@/lib/geometry/math";
import { roomFrame, roomStretch, type RoomFrame, type RoomTarget } from "@/lib/geometry/roomResize";
import { useRoomSize } from "@/lib/interactions/useRoomSize";
import { formatPlotArea } from "@/lib/measurements/referenceScale";
import { formatWallDimension as formatLength } from "@/lib/measurements/wallDimensions";
import type { Point2D } from "@/types/objects";

const handles = [
  [-1, -1, "nwse"], [0, -1, "ns"], [1, -1, "nesw"], [1, 0, "ew"],
  [1, 1, "nwse"], [0, 1, "ns"], [-1, 1, "nesw"], [-1, 0, "ew"],
] as const;

export function RoomResizeHandles({ target, scale }: { target: RoomTarget; scale: number }) {
  const { context, unit } = useRoomSize(target);
  const [preview, setPreview] = useState<RoomFrame | null>(null);
  if (!context) return null;
  const { frame } = context;
  const outline = preview ?? frame;
  const size = 10 / scale;
  const label = `${formatLength(outline.width, unit)} × ${formatLength(outline.depth, unit)} · P ${formatLength(polylineLengthMm(outline.points, true), unit)} · ${formatPlotArea(outline.areaMm2, unit)}`;
  const labelWidth = label.length * 7.5 + 20;

  return (
    <>
      <Rect listening={false} x={outline.left} y={outline.top} width={outline.width} height={outline.depth}
        stroke="#2563eb" strokeWidth={1 / scale} dash={[5 / scale, 4 / scale]} />
      <Line listening={false} points={outline.points.flatMap(p => [p.x, p.y])} closed
        fill={preview ? "rgba(37,99,235,0.14)" : "rgba(37,99,235,0.04)"} stroke="#2563eb" strokeWidth={1.5 / scale} />
      {preview && (
        <Group listening={false} x={outline.x} y={outline.y} scaleX={1 / scale} scaleY={1 / scale}>
          <Rect x={-labelWidth / 2} y={-14} width={labelWidth} height={28} fill="#1e40af" cornerRadius={6} />
          <Text x={-labelWidth / 2} y={-6} width={labelWidth} align="center" fontSize={12} fill="white" text={label} />
        </Group>
      )}
      {handles.map(([hx, hy, cursor]) => {
        const position = (box: RoomFrame) => ({ x: box.x + hx * box.width / 2, y: box.y + hy * box.depth / 2 });
        const start = position(frame);
        const sizeAt = (p: Point2D) => ({
          width: hx ? Math.max(200, Math.round(frame.width + hx * (p.x - start.x))) : frame.width,
          depth: hy ? Math.max(200, Math.round(frame.depth + hy * (p.y - start.y))) : frame.depth,
          fromLeft: hx === -1,
          fromTop: hy === -1,
        });
        return <Rect key={`${hx},${hy}`} {...position(outline)} draggable width={size} height={size}
          offsetX={size / 2} offsetY={size / 2} cornerRadius={2 / scale}
          fill="white" stroke="#2563eb" strokeWidth={1.5 / scale} hitStrokeWidth={10 / scale}
          onMouseEnter={e => {
            const stage = e.target.getStage();
            if (stage) stage.container().style.cursor = `${cursor}-resize`;
          }}
          onMouseLeave={e => {
            const stage = e.target.getStage();
            if (stage) stage.container().style.cursor = "";
          }}
          onDragMove={e => {
            // Preview the outline locally. Rebuild wall joins only once on release.
            const change = sizeAt(e.target.position());
            const move = roomStretch(frame, change.width - frame.width, change.depth - frame.depth, change);
            const next = roomFrame(frame.points.map(move));
            e.target.position(position(next));
            setPreview(next);
          }}
          onDragEnd={e => {
            const change = sizeAt(e.target.position());
            setPreview(null);
            const error = resizeRoom(target, change);
            if (error) {
              e.target.position(start);
              toast.error(error);
            }
          }}
        />;
      })}
    </>
  );
}
