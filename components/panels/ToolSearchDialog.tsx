"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  Grid3x3,
  HelpCircle,
  Magnet,
  Maximize,
  Ruler,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { ALL_TOOLS, TOOL_CATEGORIES, type ToolDefinition } from "@/types/tools";
import { TOOL_ICONS } from "@/lib/tools/toolIcons";
import { useAccount } from "@/components/auth/AccountProvider";
import { exportProjectAsJson } from "@/lib/export/exportJson";
import { exportStageAsPng } from "@/lib/export/exportPng";
import { useEditorStore } from "@/store/editorStore";
import { useProjectStore } from "@/store/projectStore";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface QuickActionEntry {
  kind: "action";
  id: string;
  name: string;
  categoryLabel: string;
  description: string;
  shortcut?: string;
  icon: typeof Search;
  run: () => void;
}

interface ToolResultEntry {
  kind: "tool";
  id: string;
  tool: ToolDefinition;
  categoryLabel: string;
}

type SearchResultEntry = ToolResultEntry | QuickActionEntry;

function getCategoryLabel(tool: ToolDefinition): string {
  if (!tool.category) return "Core";
  if (tool.category === "furniture") return "Furniture";
  return (
    TOOL_CATEGORIES.find((c) => c.id === tool.category)?.label ?? "Tools"
  );
}

function ToolSearchContent({ onClose }: { onClose: () => void }) {
  const { account, checkFileAccess } = useAccount();
  const isArchitect = account?.role === "ARCHITECT";
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const fitToScreen = useEditorStore((s) => s.fitToScreen);
  const setShortcutsDialogOpen = useEditorStore(
    (s) => s.setShortcutsDialogOpen
  );
  const stageRef = useEditorStore((s) => s.stageRef);

  const project = useProjectStore((s) => s.project);
  const updateSettings = useProjectStore((s) => s.updateSettings);

  const quickActions: QuickActionEntry[] = useMemo(
    () => [
      {
        kind: "action",
        id: "act-fit",
        name: "Fit drawing to screen",
        categoryLabel: "View",
        description: "Center and zoom to fit the entire floor plan",
        shortcut: "Shift+1",
        icon: Maximize,
        run: () => fitToScreen(),
      },
      {
        kind: "action",
        id: "act-grid",
        name: project.settings.showGrid ? "Hide Grid" : "Show Grid",
        categoryLabel: "View",
        description: "Toggle background grid visibility",
        icon: Grid3x3,
        run: () => updateSettings({ showGrid: !project.settings.showGrid }),
      },
      {
        kind: "action",
        id: "act-rulers",
        name: project.settings.showRulers ? "Hide Rulers" : "Show Rulers",
        categoryLabel: "View",
        description: "Toggle horizontal and vertical measurement rulers",
        icon: Ruler,
        run: () => updateSettings({ showRulers: !project.settings.showRulers }),
      },
      {
        kind: "action",
        id: "act-snap",
        name: project.settings.snapEnabled
          ? "Disable Snapping"
          : "Enable Snapping",
        categoryLabel: "View",
        description: "Toggle grid, endpoint, wall, and alignment snapping",
        shortcut: "N",
        icon: Magnet,
        run: () =>
          updateSettings({ snapEnabled: !project.settings.snapEnabled }),
      },
      {
        kind: "action",
        id: "act-wall-dims",
        name: project.settings.showWallDimensions
          ? "Hide Wall Lengths"
          : "Show Wall Lengths",
        categoryLabel: "View",
        description: "Toggle automatic architectural length labels on walls",
        icon: Ruler,
        run: () =>
          updateSettings({
            showWallDimensions: !project.settings.showWallDimensions,
          }),
      },
      ...(isArchitect ? [
        {
          kind: "action",
          id: "act-export-png",
          name: "Export Canvas as PNG",
          categoryLabel: "Export",
          description: "Download high-resolution PNG snapshot of floor plan",
          icon: Download,
          run: async () => {
            if (!await checkFileAccess("ARCHITECT")) return;
            if (stageRef) {
              exportStageAsPng(stageRef, project.name);
              toast.success("Exported floor plan as PNG");
            }
          },
        },
        {
          kind: "action",
          id: "act-export-json",
          name: "Export Project as JSON",
          categoryLabel: "Export",
          description: "Download project JSON file",
          icon: Download,
          run: async () => {
            if (!await checkFileAccess("ARCHITECT")) return;
            exportProjectAsJson(project);
            toast.success("Exported project JSON");
          },
        }
      ] satisfies QuickActionEntry[] : []),
      {
        kind: "action",
        id: "act-help",
        name: "Keyboard Shortcuts",
        categoryLabel: "Help",
        description: "Open the full keyboard shortcuts reference",
        shortcut: "?",
        icon: HelpCircle,
        run: () => setShortcutsDialogOpen(true),
      },
    ],
    [
      isArchitect,
      checkFileAccess,
      fitToScreen,
      project,
      setShortcutsDialogOpen,
      stageRef,
      updateSettings,
    ]
  );

  const results: SearchResultEntry[] = useMemo(() => {
    const toolEntries: ToolResultEntry[] = ALL_TOOLS.map((tool) => ({
      kind: "tool",
      id: `tool-${tool.id}`,
      tool,
      categoryLabel: getCategoryLabel(tool),
    }));

    const q = query.trim().toLowerCase();
    if (!q) {
      return [...toolEntries, ...quickActions];
    }

    const scoreMatch = (
      name: string,
      category: string,
      desc: string,
      shortcut?: string
    ): number => {
      const n = name.toLowerCase();
      const c = category.toLowerCase();
      const d = desc.toLowerCase();
      const s = (shortcut ?? "").toLowerCase();
      if (n === q) return 100;
      if (n.startsWith(q)) return 80;
      if (n.includes(q)) return 60;
      if (c.startsWith(q) || s === q) return 45;
      if (c.includes(q) || d.includes(q) || s.includes(q)) return 25;
      return 0;
    };

    return [...toolEntries, ...quickActions]
      .map((entry) => {
        const score =
          entry.kind === "tool"
            ? scoreMatch(
                entry.tool.name,
                entry.categoryLabel,
                entry.tool.description,
                entry.tool.shortcut
              )
            : scoreMatch(
                entry.name,
                entry.categoryLabel,
                entry.description,
                entry.shortcut
              );
        return { entry, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.entry);
  }, [query, quickActions]);

  const activeIdx =
    results.length === 0 ? -1 : Math.min(selectedIndex, results.length - 1);

  const activateEntry = (entry: SearchResultEntry) => {
    if (entry.kind === "tool") {
      setActiveTool(entry.tool.id);
      toast.message(`Tool: ${entry.tool.name}`);
    } else {
      entry.run();
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (activeIdx + 1) % results.length;
      setSelectedIndex(next);
      itemRefs.current[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = (activeIdx - 1 + results.length) % results.length;
      setSelectedIndex(prev);
      itemRefs.current[prev]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      activateEntry(results[activeIdx]);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2.5 border-b border-slate-200 px-3.5 py-2.5 pr-10">
        <Search className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search tools, furniture, openings, or commands..."
          className="flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
          Esc
        </kbd>
      </div>

      <div className="max-h-[360px] overflow-y-auto p-1.5">
        {results.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No matching tools or commands for &ldquo;{query}&rdquo;
          </div>
        ) : (
          results.map((entry, idx) => {
            const isHighlighted = idx === activeIdx;
            const isCurrentTool =
              entry.kind === "tool" && entry.tool.id === activeTool;
            const Icon =
              entry.kind === "tool"
                ? TOOL_ICONS[entry.tool.id]
                : entry.icon;
            const title =
              entry.kind === "tool" ? entry.tool.name : entry.name;
            const description =
              entry.kind === "tool"
                ? entry.tool.description
                : entry.description;
            const shortcut =
              entry.kind === "tool" ? entry.tool.shortcut : entry.shortcut;

            return (
              <button
                key={entry.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => activateEntry(entry)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                  isHighlighted
                    ? "bg-blue-50 text-blue-900"
                    : "text-slate-700 hover:bg-slate-50"
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded border",
                      isHighlighted
                        ? "border-blue-200 bg-white text-blue-600"
                        : "border-slate-200 bg-slate-50 text-slate-500"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium truncate">{title}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-500">
                        {entry.categoryLabel}
                      </span>
                      {isCurrentTool && (
                        <Check className="h-3 w-3 text-blue-600 shrink-0" />
                      )}
                    </div>
                    <p className="truncate text-[11px] text-slate-400">
                      {description}
                    </p>
                  </div>
                </div>

                {shortcut && (
                  <kbd className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                    {shortcut}
                  </kbd>
                )}
              </button>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[10px] text-slate-400">
        <span>↑↓ to navigate · Enter to select tool</span>
        <span>{results.length} results</span>
      </div>
    </>
  );
}

export function ToolSearchDialog() {
  const open = useEditorStore((s) => s.toolSearchOpen);
  const setOpen = useEditorStore((s) => s.setToolSearchOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg overflow-hidden p-0 gap-0">
        <DialogTitle className="sr-only">Search Tools</DialogTitle>
        <DialogDescription className="sr-only">
          Quickly search and activate drawing tools and editor actions.
        </DialogDescription>
        {open && <ToolSearchContent onClose={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}
