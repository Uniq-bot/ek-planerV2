export type PanelSide = "left" | "right";
export type PanelWidths = Record<PanelSide, number>;
export const MIN_PANEL: PanelWidths = { left: 208, right: 272 };
export const MAX_PANEL: PanelWidths = { left: 440, right: 500 };
const COLLAPSED: PanelWidths = { left: 48, right: 40 };
// Leave room for the drawing surface and the frame's padding/gutters.
const RESERVED_WIDTH = 400;

export function resolvePanelWidths(
  viewport: number,
  requested: Record<PanelSide, number | null>,
  open: Record<PanelSide, boolean>,
) {
  const defaults = viewport >= 1280 ? { left: 256, right: 288 } : MIN_PANEL;
  const min = {
    left: open.left ? MIN_PANEL.left : COLLAPSED.left,
    right: open.right ? MIN_PANEL.right : COLLAPSED.right,
  };
  const extra = Math.max(0, viewport - RESERVED_WIDTH - min.left - min.right);
  const leftExtra = open.right ? Math.floor(extra * 0.45) : extra;
  const limits = {
    left: open.left ? Math.min(MAX_PANEL.left, min.left + (open.right ? leftExtra : extra)) : min.left,
    right: open.right ? Math.min(MAX_PANEL.right, min.right + (open.left ? extra - leftExtra : extra)) : min.right,
  };
  const effective = (side: PanelSide) => {
    const value = requested[side];
    return Math.max(min[side], Math.min(limits[side],
      typeof value === "number" && Number.isFinite(value) ? Math.round(value) : defaults[side]));
  };
  return { widths: { left: effective("left"), right: effective("right") }, limits };
}
