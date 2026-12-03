import type { FenceStyle } from "@/types/objects";

export const FENCE_CATEGORIES = ["Boundary", "Privacy", "Decorative", "Security", "Gates", "Railings"] as const;
export interface FencePreset {
  id: FenceStyle;
  name: string;
  category: typeof FENCE_CATEGORIES[number];
  heightMm: number;
  postSpacingMm: number;
  thicknessMm: number;
  color: string;
  metal: boolean;
}
export const FENCE_CATALOG: readonly FencePreset[] = [
  { id: "wire-mesh", name: "Double-wire mesh", category: "Boundary", heightMm: 1230, postSpacingMm: 2500, thicknessMm: 60, color: "#53615D", metal: true },
  { id: "ranch", name: "Ranch fence", category: "Boundary", heightMm: 1100, postSpacingMm: 2000, thicknessMm: 100, color: "#AE8352", metal: false },
  { id: "chain-link", name: "Chain-link", category: "Boundary", heightMm: 1250, postSpacingMm: 2500, thicknessMm: 60, color: "#8A9697", metal: true },
  { id: "gabion", name: "Gabion wall", category: "Boundary", heightMm: 1200, postSpacingMm: 2000, thicknessMm: 350, color: "#77766D", metal: false },
  { id: "wood-privacy", name: "Wooden privacy screen", category: "Privacy", heightMm: 1800, postSpacingMm: 1800, thicknessMm: 100, color: "#A58259", metal: false },
  { id: "picket", name: "Picket fence", category: "Decorative", heightMm: 1000, postSpacingMm: 2400, thicknessMm: 80, color: "#EEE9DF", metal: false },
  { id: "horizontal-slats", name: "Horizontal slat fence", category: "Privacy", heightMm: 1800, postSpacingMm: 1800, thicknessMm: 90, color: "#986C49", metal: false },
  { id: "wpc", name: "WPC privacy panel", category: "Privacy", heightMm: 1800, postSpacingMm: 1800, thicknessMm: 100, color: "#8B8980", metal: false },
  { id: "security", name: "Steel security fence", category: "Security", heightMm: 2200, postSpacingMm: 2400, thicknessMm: 70, color: "#394641", metal: true },
  { id: "pedestrian-gate", name: "Garden gate", category: "Gates", heightMm: 1000, postSpacingMm: 1200, thicknessMm: 80, color: "#EEE9DF", metal: false },
  { id: "driveway-gate", name: "Double driveway gate", category: "Gates", heightMm: 1400, postSpacingMm: 3200, thicknessMm: 100, color: "#394641", metal: true },
  { id: "glass-railing", name: "Glass railing", category: "Railings", heightMm: 1100, postSpacingMm: 1200, thicknessMm: 60, color: "#65757B", metal: true },
];
export const getFencePreset = (id: FenceStyle): FencePreset => FENCE_CATALOG.find((item) => item.id === id) ?? FENCE_CATALOG[0];
export const isGateStyle = (style: FenceStyle) => style === "pedestrian-gate" || style === "driveway-gate";
