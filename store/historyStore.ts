import { create } from "zustand";
import { toast } from "sonner";

export type HistoryCategory =
  | "create"
  | "edit"
  | "delete"
  | "layer"
  | "group"
  | "guide"
  | "order";

export interface HistoryCommand {
  id: string;
  label: string;
  timestamp?: number;
  category?: HistoryCategory;
  coalesceKey?: string;
  validate?: () => string | null;
  execute: () => void;
  undo: () => void;
}

const MAX_HISTORY_ENTRIES = 100;

interface HistoryState {
  past: HistoryCommand[];
  future: HistoryCommand[];

  executeCommand: (cmd: HistoryCommand) => void;
  undo: () => string | null;
  redo: () => string | null;
  jumpToPastIndex: (index: number) => void;
  jumpToFutureIndex: (index: number) => void;
  clearHistory: () => void;
}

function inferCategory(label: string): HistoryCategory {
  const l = label.toLowerCase();
  if (l.includes("delete") || l.includes("remove")) return "delete";
  if (l.includes("group")) return "group";
  if (l.includes("layer")) return "layer";
  if (l.includes("guide")) return "guide";
  if (l.includes("bring") || l.includes("send") || l.includes("order")) return "order";
  if (l.includes("create") || l.includes("add") || l.includes("draw") || l.includes("duplicate") || l.includes("paste")) return "create";
  return "edit";
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  past: [],
  future: [],

  executeCommand: (cmd) => {
    const error = cmd.validate?.();
    if (error) { toast.error(error); return; }
    const stamped: HistoryCommand = {
      ...cmd,
      timestamp: cmd.timestamp ?? Date.now(),
      category: cmd.category ?? inferCategory(cmd.label),
    };
    stamped.execute();
    set((state) => {
      const previous = state.past[state.past.length - 1];
      if (
        stamped.coalesceKey &&
        previous?.coalesceKey === stamped.coalesceKey &&
        stamped.timestamp! - (previous.timestamp ?? 0) < 1000
      ) {
        return {
          past: [...state.past.slice(0, -1), { ...stamped, undo: previous.undo }],
          future: [],
        };
      }
      const nextPast = [...state.past, stamped];
      if (nextPast.length > MAX_HISTORY_ENTRIES) {
        nextPast.shift();
      }
      return {
        past: nextPast,
        future: [],
      };
    });
  },

  undo: () => {
    const { past } = get();
    if (past.length === 0) return null;
    const cmd = past[past.length - 1];
    cmd.undo();
    set((state) => ({
      past: state.past.slice(0, -1),
      future: [cmd, ...state.future],
    }));
    return cmd.label;
  },

  redo: () => {
    const { future } = get();
    if (future.length === 0) return null;
    const [cmd, ...rest] = future;
    const error = cmd.validate?.();
    if (error) { toast.error(error); return null; }
    cmd.execute();
    set((state) => ({
      past: [...state.past, cmd],
      future: rest,
    }));
    return cmd.label;
  },

  jumpToPastIndex: (targetIndex) => {
    const { past } = get();
    if (targetIndex < -1 || targetIndex >= past.length) return;
    const stepsToUndo = past.length - 1 - targetIndex;
    for (let i = 0; i < stepsToUndo; i++) {
      get().undo();
    }
  },

  jumpToFutureIndex: (targetIndex) => {
    const { future } = get();
    if (targetIndex < 0 || targetIndex >= future.length) return;
    for (let i = 0; i <= targetIndex; i++) {
      get().redo();
    }
  },

  clearHistory: () => set({ past: [], future: [] }),
}));
