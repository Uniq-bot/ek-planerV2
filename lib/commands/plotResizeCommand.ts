import type { PlotObject } from "@/types/objects";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { createUpdateObjectsCommand } from "./historyCommands";

/** Share the same temporary geometry between the canvas and inspector without saving each frame. */
export function previewPlotResize(source: PlotObject, next: PlotObject | null) {
  useEditorStore.setState({ plotResizePreview: next ? { source, next } : null });
}

export function finishPlotResize(source: PlotObject, cancel = false) {
  const preview = useEditorStore.getState().plotResizePreview;
  if (preview?.source !== source) return;
  previewPlotResize(source, null);
  const { next } = preview;
  const { objects, layers } = useProjectStore.getState().project;
  if (cancel || source.locked || !objects.includes(source) || next.width === source.width ||
      layers.some(layer => layer.id === source.layerId && layer.locked)) return;

  const frame = ({ x, y, width, depth }: PlotObject) => ({ x, y, width, depth });
  const command = createUpdateObjectsCommand([{
    id: source.id, before: frame(source), after: frame(next),
  }], "Resize plot");
  useHistoryStore.getState().executeCommand({ ...command, coalesceKey: undefined });
}
