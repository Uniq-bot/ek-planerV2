import {
  SHORTCUT_REGISTRY,
  canonicalizeSequence,
  eventToCanonicalChord,
  getEffectiveBinding,
  isMacPlatform,
  parseBindingAliases,
  type ParsedChord,
  type ShortcutDefinition,
} from "./shortcutRegistry";

export interface ShortcutHandlerContext {
  event: KeyboardEvent;
  shortcutId: string;
}

export type ShortcutActionMap = Record<
  string,
  (ctx: ShortcutHandlerContext) => boolean | void
>;

export interface ShortcutManagerOptions {
  getCustomShortcuts: () => Record<string, string>;
  handlers: ShortcutActionMap;
  /** Return true if a custom mode (like active drawing input or text edit) should consume the event first */
  beforeMatch?: (event: KeyboardEvent) => boolean;
  sequenceTimeoutMs?: number;
  isMac?: boolean;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    Boolean(el.isContentEditable)
  );
}

interface CompiledBinding {
  definition: ShortcutDefinition;
  sequence: ParsedChord[];
  canonical: string;
}

export class ShortcutManager {
  private options: ShortcutManagerOptions;
  private compiled?: { custom: Record<string, string>; bindings: CompiledBinding[] };
  private pendingSequence: string[] = [];
  private sequenceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: ShortcutManagerOptions) {
    this.options = options;
  }

  public updateOptions(options: Partial<ShortcutManagerOptions>): void {
    this.options = { ...this.options, ...options };
  }

  public resetSequence(): void {
    this.pendingSequence = [];
    if (this.sequenceTimer) {
      clearTimeout(this.sequenceTimer);
      this.sequenceTimer = null;
    }
  }

  private getCompiledBindings(): CompiledBinding[] {
    const custom = this.options.getCustomShortcuts();
    if (this.compiled?.custom === custom) return this.compiled.bindings;
    const compiled: CompiledBinding[] = [];

    for (const def of SHORTCUT_REGISTRY) {
      const bindingStr = getEffectiveBinding(def.id, custom);
      const aliases = parseBindingAliases(bindingStr);
      for (const seq of aliases) {
        compiled.push({
          definition: def,
          sequence: seq,
          canonical: canonicalizeSequence(seq),
        });
      }
    }
    this.compiled = { custom, bindings: compiled };
    return compiled;
  }

  public handleKeyDown(event: KeyboardEvent): boolean {
    if (event.repeat && event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      // Allow single-press tool/command shortcuts to ignore auto-repeat except Escape/undo/redo
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") {
        // Still allow beforeMatch (e.g. drawing numeric backspace)
        if (this.options.beforeMatch?.(event)) {
          return true;
        }
        return false;
      }
    }

    const isMac = this.options.isMac ?? isMacPlatform();
    const chord = eventToCanonicalChord(event, isMac);
    if (!chord) return false;

    const typing = isTypingTarget(event.target);

    // Let active drawing / custom mode inspect non-typing events first (e.g. numeric typing, Tab, Enter, R during opening placement)
    if (!typing && this.options.beforeMatch?.(event)) {
      this.resetSequence();
      return true;
    }

    const compiled = this.getCompiledBindings();

    // If inside an input field, only fire bindings explicitly flagged allowInInput
    const candidates = typing
      ? compiled.filter((c) => c.definition.allowInInput)
      : compiled;

    const candidateSeq = [...this.pendingSequence, chord].join(" ");

    // Check exact sequential match first if we have pending chords
    if (this.pendingSequence.length > 0) {
      const seqMatches = candidates.filter((c) => c.canonical === candidateSeq);
      if (seqMatches.length > 0) {
        this.resetSequence();
        return this.invokeMatch(seqMatches[0], event);
      }

      const stillPrefix = candidates.some((c) =>
        c.canonical.startsWith(`${candidateSeq} `)
      );
      if (stillPrefix) {
        this.pushSequenceStep(chord);
        event.preventDefault();
        return true;
      }

      // Previous sequence didn't match; fall through to check current chord alone
      this.resetSequence();
    }

    // Check single-chord exact match
    const exactMatch = candidates.find(
      (c) => c.sequence.length === 1 && c.canonical === chord
    );
    if (exactMatch) {
      return this.invokeMatch(exactMatch, event);
    }

    // Check if current chord starts any multi-step sequence
    const startsSequence = candidates.some(
      (c) => c.sequence.length > 1 && c.canonical.startsWith(`${chord} `)
    );
    if (startsSequence) {
      this.pushSequenceStep(chord);
      event.preventDefault();
      return true;
    }

    return false;
  }

  private pushSequenceStep(chord: string): void {
    this.pendingSequence.push(chord);
    if (this.sequenceTimer) clearTimeout(this.sequenceTimer);
    const timeout = this.options.sequenceTimeoutMs ?? 900;
    this.sequenceTimer = setTimeout(() => {
      this.pendingSequence = [];
      this.sequenceTimer = null;
    }, timeout);
  }

  private invokeMatch(match: CompiledBinding, event: KeyboardEvent): boolean {
    const handler = this.options.handlers[match.definition.id];
    if (!handler) return false;

    const handled = handler({
      event,
      shortcutId: match.definition.id,
    });

    // Prevent browser default only when EK Planner actually handled the shortcut
    if (handled !== false) {
      event.preventDefault();
      return true;
    }
    return false;
  }
}
