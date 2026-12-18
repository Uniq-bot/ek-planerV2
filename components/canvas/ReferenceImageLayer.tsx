"use client";

import { useEffect, useRef, useState } from "react";
import type Konva from "konva";
import { Image as KonvaImage, Layer } from "react-konva";
import { createMoveReferenceImageCommand } from "@/lib/commands/historyCommands";
import { roundPointMm } from "@/lib/geometry/precision";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import type { PlanReferenceImage } from "@/types/project";

export function ReferenceImageLayer({ image, canMove }: { image?: PlanReferenceImage; canMove: boolean }) {
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const imageRef = useRef<Konva.Image>(null);
  const shiftPressed = useEditorStore((s) => s.isShiftPressed);
  const selected = useEditorStore((s) => s.selectedRegion?.kind === "reference");
  // Let Shift-drag start a selection box even inside the image.
  const draggable = canMove && !shiftPressed;

  useEffect(() => {
    if (!image?.dataUrl || !image.visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoadedImage(null);
      return;
    }

    const source = new window.Image();
    source.onload = () => setLoadedImage(source);
    source.onerror = () => setLoadedImage(null);
    source.src = image.dataUrl;
    return () => {
      source.onload = null;
      source.onerror = null;
    };
  }, [image?.dataUrl, image?.visible]);

  useEffect(() => {
    if (!draggable) return;
    const container = imageRef.current?.getStage()?.container();
    return () => {
      if (container?.style.cursor === "move") container.style.cursor = "";
    };
  }, [draggable, loadedImage]);

  if (!image?.visible || !loadedImage || loadedImage.naturalWidth === 0) return null;
  const heightMm = image.widthMm / image.aspectRatio;
  const select = () => useEditorStore.getState().selectRegion({ kind: "reference" });

  return (
    <Layer listening={draggable}>
      <KonvaImage
        ref={imageRef}
        image={loadedImage}
        x={image.x}
        y={image.y}
        width={image.widthMm}
        height={heightMm}
        opacity={image.opacity}
        stroke={selected ? "#2563eb" : undefined}
        strokeWidth={2}
        strokeScaleEnabled={false}
        draggable={draggable}
        onMouseEnter={(event) => {
          const stage = event.target.getStage();
          if (stage) stage.container().style.cursor = "move";
        }}
        onMouseLeave={(event) => {
          const stage = event.target.getStage();
          if (stage) stage.container().style.cursor = "";
        }}
        onMouseDown={(event) => {
          if (event.evt.button === 0) select();
        }}
        onTouchStart={select}
        onDragEnd={(event) => {
          const position = roundPointMm(event.target.position());
          event.target.position(position);
          const command = createMoveReferenceImageCommand(position);
          if (command) useHistoryStore.getState().executeCommand(command);
        }}
      />
    </Layer>
  );
}
