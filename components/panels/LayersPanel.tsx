"use client";

import { useState } from "react";
import { nanoid } from "nanoid";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import type { Layer } from "@/types/project";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import {
  createAddLayerCommand,
  createDeleteLayerCommand,
  createReorderLayersCommand,
  createUpdateLayerCommand,
} from "@/lib/commands/historyCommands";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function LayersPanel() {
  const layers = useProjectStore((s) => s.project.layers);
  const objects = useProjectStore((s) => s.project.objects);
  const referenceImage = useProjectStore((s) => s.project.referenceImage);
  const setProject = useProjectStore((s) => s.setProject);
  const executeCommand = useHistoryStore((s) => s.executeCommand);
  const setSelectedIds = useEditorStore((s) => s.setSelectedIds);
  const toggleSelectionId = useEditorStore((s) => s.toggleSelectionId);
  const selectedIds = useEditorStore((s) => s.selectedIds);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  const sortedLayers = [...layers].sort((a, b) => a.order - b.order);

  const startRename = (layer: Layer) => {
    setEditingId(layer.id);
    setDraftName(layer.name);
  };

  const commitRename = (layer: Layer) => {
    const trimmed = draftName.trim();
    setEditingId(null);
    if (!trimmed || trimmed === layer.name) return;
    executeCommand(
      createUpdateLayerCommand(
        layer.id,
        { name: layer.name },
        { name: trimmed },
        `Rename layer "${layer.name}"`
      )
    );
  };

  const handleToggleVisible = (layer: Layer) => {
    executeCommand(
      createUpdateLayerCommand(
        layer.id,
        { visible: layer.visible },
        { visible: !layer.visible },
        `${layer.visible ? "Hide" : "Show"} layer "${layer.name}"`
      )
    );
  };

  const handleToggleLocked = (layer: Layer) => {
    executeCommand(
      createUpdateLayerCommand(
        layer.id,
        { locked: layer.locked },
        { locked: !layer.locked },
        `${layer.locked ? "Unlock" : "Lock"} layer "${layer.name}"`
      )
    );
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedLayers.length) return;
    const reordered = [...sortedLayers];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const normalized = reordered.map((l, idx) => ({ ...l, order: idx }));
    executeCommand(createReorderLayersCommand(layers, normalized));
  };

  const handleAddLayer = () => {
    const newLayer: Layer = {
      id: `layer-${nanoid(6)}`,
      name: `Custom Layer ${layers.length + 1}`,
      visible: true,
      locked: false,
      order: sortedLayers.length,
    };
    executeCommand(createAddLayerCommand(newLayer));
    toast.success(`Added layer "${newLayer.name}"`);
  };

  const handleDeleteLayer = (layer: Layer) => {
    if (sortedLayers.length <= 1) {
      toast.error("At least one layer is required");
      return;
    }
    const fallback = sortedLayers.find((l) => l.id !== layer.id)!;
    const affectedIds = objects
      .filter((o) => o.layerId === layer.id)
      .map((o) => o.id);
    executeCommand(createDeleteLayerCommand(layer, fallback.id, affectedIds));
    toast.success(`Deleted layer "${layer.name}"`);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
        <span className="text-[11px] font-medium text-slate-500">
          {sortedLayers.filter((l) => l.visible).length}/{sortedLayers.length} visible
        </span>
        <Button variant="outline" size="xs" onClick={handleAddLayer} className="gap-1">
          <Plus className="h-3 w-3" /> Add layer
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {referenceImage && (
          <div className="flex items-center justify-between gap-1 rounded-md border border-slate-200/80 bg-white px-2 py-1.5 text-xs">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const current = useProjectStore.getState().project;
                  if (!current.referenceImage) return;
                  setProject({ ...current, referenceImage: { ...current.referenceImage, visible: !current.referenceImage.visible } }, true);
                }}
                title={referenceImage.visible ? "Hide reference image" : "Show reference image"}
                aria-label={referenceImage.visible ? "Hide reference image" : "Show reference image"}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {referenceImage.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
              <span className="truncate font-medium text-slate-800">Plan reference image</span>
            </div>
            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">image</span>
          </div>
        )}
        {sortedLayers.map((layer, index) => {
          const count = objects.filter((o) => o.layerId === layer.id).length;
          const isEditing = editingId === layer.id;

          return (
            <div
              key={layer.id}
              className={cn(
                "group flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-xs transition-colors",
                layer.visible
                  ? "border-slate-200/80 bg-white hover:border-slate-300"
                  : "border-slate-100 bg-slate-50 text-slate-400"
              )}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleVisible(layer)}
                  title={layer.visible ? "Hide layer" : "Show layer"}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleLocked(layer)}
                  title={layer.locked ? "Unlock layer" : "Lock layer"}
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  {layer.locked ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3 text-slate-400" />}
                </button>
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1">
                    <Input
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={() => commitRename(layer)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(layer);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="h-6 px-1.5 text-xs"
                    />
                    <button type="button" onClick={() => commitRename(layer)} className="text-blue-600 p-0.5 cursor-pointer">
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onDoubleClick={() => startRename(layer)}
                    className="flex min-w-0 flex-1 items-center justify-between text-left cursor-pointer"
                    title="Double-click to rename"
                  >
                    <span className="truncate font-medium text-slate-800">{layer.name}</span>
                    <span className="ml-1.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{count}</span>
                  </button>
                )}
              </div>

              {!isEditing && (
                <div className="flex shrink-0 items-center gap-0.5 opacity-60 group-hover:opacity-100">
                  <button type="button" onClick={() => startRename(layer)} title="Rename layer" className="flex h-5 w-5 items-center justify-center rounded hover:bg-slate-100 text-slate-500 cursor-pointer">
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMove(index, -1)}
                    title="Move layer up"
                    className="flex h-5 w-5 items-center justify-center rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === sortedLayers.length - 1}
                    onClick={() => handleMove(index, 1)}
                    title="Move layer down"
                    className="flex h-5 w-5 items-center justify-center rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={sortedLayers.length <= 1}
                    onClick={() => handleDeleteLayer(layer)}
                    title="Delete layer"
                    className="flex h-5 w-5 items-center justify-center rounded hover:bg-red-50 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
