"use client";

import { useMemo, useState } from "react";
import { nanoid } from "nanoid";
import {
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
import { useHistoryStore } from "@/store/historyStore";
import {
  createAddLayerCommand,
  createClearLayerContentsCommand,
  createReferenceImageCommand,
  createUpdateLayerCommand,
} from "@/lib/commands/historyCommands";
import { actionDeleteReferenceImage } from "@/lib/interactions/editorActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function LayersPanel() {
  const layers = useProjectStore((s) => s.project.layers);
  const objects = useProjectStore((s) => s.project.objects);
  const referenceImage = useProjectStore((s) => s.project.referenceImage);
  const executeCommand = useHistoryStore((s) => s.executeCommand);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [clearLayerId, setClearLayerId] = useState<string | null>(null);

  const sortedLayers = useMemo(() => [...layers].sort((a, b) => a.order - b.order), [layers]);
  const objectCounts = useMemo(() => {
    const counts = new Map<string, { total: number; locked: number }>();
    for (const object of objects) {
      const count = counts.get(object.layerId) ?? { total: 0, locked: 0 };
      count.total++;
      if (object.locked) count.locked++;
      counts.set(object.layerId, count);
    }
    return counts;
  }, [objects]);
  const pendingLayer = sortedLayers.find((layer) => layer.id === clearLayerId);
  const pendingCounts = pendingLayer && objectCounts.get(pendingLayer.id);
  const pendingDeleteCount = pendingCounts ? pendingCounts.total - pendingCounts.locked : 0;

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

  const confirmClearLayer = () => {
    if (!pendingLayer) return;
    const command = createClearLayerContentsCommand(pendingLayer.id);
    setClearLayerId(null);
    if (!command) return;
    executeCommand(command);
    toast.success(`Cleared unlocked objects from "${pendingLayer.name}"`, { description: "Use Undo to restore them." });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
        <span className="text-2xs font-medium text-slate-500">
          {sortedLayers.filter((l) => l.visible).length}/{sortedLayers.length} visible
        </span>
        <Button variant="outline" size="xs" onClick={handleAddLayer} className="gap-1">
          <Plus className="h-3 w-3" /> Add layer
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-2">
        {referenceImage && (
          <div className="flex items-center justify-between gap-1 rounded-md border border-slate-200/80 bg-white px-2 py-1.5 text-xs">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => executeCommand(createReferenceImageCommand(
                  { ...referenceImage, visible: !referenceImage.visible }, "Change reference visibility"
                ))}
                title={referenceImage.visible ? "Hide reference image" : "Show reference image"}
                aria-label={referenceImage.visible ? "Hide reference image" : "Show reference image"}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {referenceImage.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
              <span className="truncate font-medium text-slate-800">Plan reference image</span>
            </div>
            <Button size="icon-sm" variant="ghost" aria-label="Delete reference image" title="Delete reference image"
              className="shrink-0 text-slate-500 hover:text-red-600" onClick={actionDeleteReferenceImage}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
        {sortedLayers.map((layer) => {
          const counts = objectCounts.get(layer.id);
          const count = counts?.total ?? 0;
          const clearable = !layer.locked && count > (counts?.locked ?? 0);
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
                  title={layer.visible ? "Hide all objects in this layer" : "Show this layer"}
                  aria-label={`${layer.visible ? "Hide" : "Show"} ${layer.name} layer`}
                  className="flex size-7 shrink-0 items-center justify-center rounded text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 lg:size-6"
                >
                  {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleLocked(layer)}
                  title={layer.locked ? "Unlock layer" : "Lock layer"}
                  aria-label={`${layer.locked ? "Unlock" : "Lock"} ${layer.name} layer`}
                  className="flex size-7 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 lg:size-6"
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
                    <span className={cn("truncate font-medium", layer.visible ? "text-slate-800" : "text-slate-500")}>{layer.name}</span>
                    <span className="ml-1.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-2xs text-slate-500">{count}</span>
                  </button>
                )}
              </div>

              {!isEditing && (
                <div className="flex shrink-0 items-center gap-0.5">
                  <button type="button" onClick={() => startRename(layer)} title="Rename layer"
                    aria-label={`Rename ${layer.name} layer`} className="flex size-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 lg:size-6">
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!clearable}
                    onClick={() => setClearLayerId(layer.id)}
                    title={layer.locked ? "Unlock this layer to delete objects" : clearable ? "Delete objects in this layer" : "No unlocked objects in this layer"}
                    aria-label={`Delete objects in ${layer.name} layer`}
                    className="flex size-7 items-center justify-center rounded text-red-600 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-600 disabled:text-slate-300 disabled:hover:bg-transparent lg:size-6"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Dialog open={Boolean(pendingLayer)} onOpenChange={(open) => { if (!open) setClearLayerId(null); }}>
        <DialogContent
          className="w-[calc(100%-1.5rem)] max-w-md"
          onKeyDown={(event) => {
            if (event.key === "Delete" || event.key === "Backspace") event.stopPropagation();
          }}
        >
          <DialogHeader>
            <DialogTitle>Clear {pendingLayer?.name}?</DialogTitle>
            <DialogDescription>
              Delete {pendingDeleteCount} {pendingDeleteCount === 1 ? "object" : "objects"} from this layer across all floors. The layer stays, and you can undo the deletion.
              {pendingCounts && pendingCounts.locked > 0 && ` ${pendingCounts.locked} locked ${pendingCounts.locked === 1 ? "object stays" : "objects stay"}.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setClearLayerId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmClearLayer} disabled={pendingLayer?.locked || pendingDeleteCount === 0}>Delete objects</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
