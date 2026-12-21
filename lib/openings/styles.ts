import type { OpeningObject } from "@/types/objects";

export type OpeningStyleVisual =
  | "flush"
  | "panels-2"
  | "panels-4"
  | "panels-6"
  | "double-leaf"
  | "glazed-double"
  | "sectional-garage"
  | "transom"
  | "french"
  | "sliding"
  | "folding"
  | "louver"
  | "arch"
  | "casement"
  | "mullions"
  | "ribbon"
  | "round"
  | "arched-window";

export type OpeningCutShape = "rectangular" | "round" | "arch" | "triangle";

export interface OpeningStyleDefinition {
  id: string;
  name: string;
  category: string;
  objectType: OpeningObject["type"];
  widthMm: number;
  heightMm: number;
  sillMm: number;
  visual: OpeningStyleVisual;
  cutShape?: OpeningCutShape;
  gridColumns?: number;
  gridRows?: number;
  frameColor?: string;
  /** Public GLTF asset used to render this door in the model catalog and 3D viewport. */
  modelPath?: string;
  /** GLTF assets may use Z as their vertical axis; the viewport uses Y-up. */
  modelUpAxis?: "y" | "z";
  /** Heading correction around the vertical axis before fitting the model to the wall opening. */
  modelRotationDeg?: number;
  /** False when the asset is only a door leaf and needs the generated opening trim. */
  modelHasFrame?: boolean;
  modelCreator?: string;
  modelSourceUrl?: string;
  modelLicense?: "CC BY 4.0" | "CC BY-SA 4.0";
}

export const DOOR_STYLE_CATEGORIES = [
  "All", "Interior", "Glass", "Healthcare", "Sliding", "Wood",
] as const;

export const WINDOW_STYLE_CATEGORIES = [
  "All", "Rectangular", "Round", "Half-round", "Arched", "Triangular", "Various",
] as const;

export const doorStyles: OpeningStyleDefinition[] = [
  {
    id: "door-classic-model",
    name: "Classic Door",
    category: "Interior",
    objectType: "door",
    widthMm: 900,
    heightMm: 2100,
    sillMm: 0,
    visual: "flush",
    modelPath: "/models/doors/door/scene.gltf",
    modelUpAxis: "y",
    modelRotationDeg: 90,
    modelCreator: "hoschu",
    modelSourceUrl: "https://sketchfab.com/3d-models/door-adf292f437f24151918a3b16ecef52d2",
    modelLicense: "CC BY 4.0",
  },
  {
    id: "door-framed-model",
    name: "Door with Frame",
    category: "Wood",
    objectType: "door",
    widthMm: 900,
    heightMm: 2100,
    sillMm: 0,
    visual: "panels-2",
    modelPath: "/models/doors/door_with_frame/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "witnessk",
    modelSourceUrl: "https://sketchfab.com/3d-models/door-with-frame-2f2f149f3ec44d658a02c1f924dfa449",
    modelLicense: "CC BY 4.0",
  },
  {
    id: "door-emergency-glass",
    name: "Emergency Double Glass Door",
    category: "Glass",
    objectType: "door",
    widthMm: 1800,
    heightMm: 2100,
    sillMm: 0,
    visual: "double-leaf",
    modelPath: "/models/doors/emergency_glass_double_door/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "1-3D.com",
    modelSourceUrl: "https://sketchfab.com/3d-models/emergency-glass-double-door-bdfe83823bd145c6a9642f5d31963b96",
    modelLicense: "CC BY-SA 4.0",
  },
  {
    id: "door-hospital-model",
    name: "Hospital Door",
    category: "Healthcare",
    objectType: "door",
    widthMm: 1000,
    heightMm: 2100,
    sillMm: 0,
    visual: "french",
    modelPath: "/models/doors/hospital_door/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "anasrar",
    modelSourceUrl: "https://sketchfab.com/3d-models/hospital-door-46e99d254ff34f45ad8ae7cb40321406",
    modelLicense: "CC BY 4.0",
  },
  {
    id: "door-wooden-model",
    name: "Wooden Door",
    category: "Wood",
    objectType: "door",
    widthMm: 900,
    heightMm: 2100,
    sillMm: 0,
    visual: "panels-2",
    modelPath: "/models/doors/psx_wooden_door/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "Claudjr96",
    modelSourceUrl: "https://sketchfab.com/3d-models/psx-wooden-door-b4e9de2d7dd3481ab0c2a9bd20d309af",
    modelLicense: "CC BY 4.0",
  },
  {
    id: "door-sliding-black-frame",
    name: "Black-Frame Sliding Door",
    category: "Sliding",
    objectType: "sliding-door",
    widthMm: 1800,
    heightMm: 2100,
    sillMm: 0,
    visual: "sliding",
    modelPath: "/models/doors/sliding_door/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "ROY",
    modelSourceUrl: "https://sketchfab.com/3d-models/sliding-door-c8d08012886f49798a0fb5ffbd5b2feb",
    modelLicense: "CC BY 4.0",
  },
  {
    id: "door-sliding-black-frame-alt",
    name: "Black-Frame Sliding Door 2",
    category: "Sliding",
    objectType: "sliding-door",
    widthMm: 1800,
    heightMm: 2100,
    sillMm: 0,
    visual: "sliding",
    modelPath: "/models/doors/sliding_door%20(1)/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "Chenchanchong",
    modelSourceUrl: "https://sketchfab.com/3d-models/sliding-door-7360c392ab4a4f80a118097ab29e1482",
    modelLicense: "CC BY 4.0",
  },
  {
    id: "door-white-double-windowed",
    name: "White Double Windowed Door",
    category: "Glass",
    objectType: "door",
    widthMm: 1800,
    heightMm: 2100,
    sillMm: 0,
    visual: "double-leaf",
    modelPath: "/models/doors/white_double_windowed_door/scene.gltf",
    modelUpAxis: "y",
    modelHasFrame: true,
    modelCreator: "TastyShed",
    modelSourceUrl: "https://sketchfab.com/3d-models/white-double-windowed-door-2d842a0f609245fb9bbe922669891ba4",
    modelLicense: "CC BY 4.0",
  },
  { id: "door-glazed-black-double", name: "Black Glazed Double Door", category: "Glass", objectType: "door", widthMm: 1500, heightMm: 2190, sillMm: 0, visual: "glazed-double", frameColor: "#292C29" },
  { id: "door-sectional-garage", name: "Sectional Garage Door", category: "Sliding", objectType: "door", widthMm: 4600, heightMm: 2250, sillMm: 0, visual: "sectional-garage", frameColor: "#30393D" },
];

export function getDefaultOpeningStyle(type: OpeningObject["type"]): OpeningStyleDefinition | undefined {
  if (type === "sliding-door") {
    return doorStyles.find((style) => style.objectType === "sliding-door");
  }
  if (type === "door") {
    return doorStyles.find((style) => style.objectType === "door");
  }
  return undefined;
}

const baseWindowStyles: OpeningStyleDefinition[] = [
  { id: "window-steel-single", name: "Black Steel Single Window", category: "Rectangular", objectType: "window", widthMm: 1050, heightMm: 1550, sillMm: 600, visual: "casement", gridColumns: 1, gridRows: 2, frameColor: "#252727" },
  { id: "window-steel-gallery", name: "Black Steel Gallery Window", category: "Rectangular", objectType: "window", widthMm: 3200, heightMm: 2450, sillMm: 100, visual: "casement", gridColumns: 3, frameColor: "#252727" },
  { id: "window-single-light", name: "Single-Light Window", category: "Rectangular", objectType: "window", widthMm: 1100, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 1 },
  { id: "window-twin-casement", name: "Twin Casement Window", category: "Rectangular", objectType: "window", widthMm: 1500, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 2 },
  { id: "window-triple-casement", name: "Triple Casement Window", category: "Rectangular", objectType: "window", widthMm: 2000, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 3 },
  { id: "window-four-light", name: "Four-Light Window", category: "Rectangular", objectType: "window", widthMm: 2500, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 4 },
  { id: "window-five-light", name: "Five-Light Window", category: "Rectangular", objectType: "window", widthMm: 3200, heightMm: 1940, sillMm: 900, visual: "mullions", gridColumns: 5 },
  { id: "window-six-light", name: "Six-Light Window", category: "Rectangular", objectType: "window", widthMm: 3200, heightMm: 1940, sillMm: 900, visual: "mullions", gridColumns: 6 },
  { id: "window-picture", name: "Picture Window", category: "Rectangular", objectType: "window", widthMm: 1800, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 1 },
  { id: "window-ribbon", name: "Ribbon Window", category: "Various", objectType: "window", widthMm: 3000, heightMm: 500, sillMm: 1500, visual: "ribbon", gridColumns: 5 },
  { id: "window-double-hung", name: "Double-Hung Window", category: "Rectangular", objectType: "window", widthMm: 1000, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 1, gridRows: 2 },
  { id: "window-round", name: "Round Window", category: "Round", objectType: "window", widthMm: 900, heightMm: 900, sillMm: 1400, visual: "round", cutShape: "round" },
  { id: "window-half-round", name: "Half-Round Window", category: "Half-round", objectType: "window", widthMm: 1500, heightMm: 900, sillMm: 1600, visual: "arched-window", cutShape: "arch" },
  { id: "window-arched", name: "Arched Window", category: "Arched", objectType: "window", widthMm: 1200, heightMm: 1800, sillMm: 900, visual: "arched-window", cutShape: "arch" },
  { id: "window-triangular", name: "Triangular Window", category: "Triangular", objectType: "window", widthMm: 1600, heightMm: 1000, sillMm: 1800, visual: "arched-window", cutShape: "triangle" },
  { id: "window-bay", name: "Bay Window", category: "Various", objectType: "window", widthMm: 1800, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 3 },
];

interface WindowVariant {
  name: string;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  visual: OpeningStyleVisual;
  gridColumns?: number;
  gridRows?: number;
  cutShape?: OpeningCutShape;
}

function windowVariants(category: string, prefix: string, variants: WindowVariant[]): OpeningStyleDefinition[] {
  return variants.map((variant, index) => ({
    id: `window-${prefix}-${index + 1}`,
    category,
    objectType: "window",
    ...variant,
  }));
}

export const windowStyles: OpeningStyleDefinition[] = [
  ...baseWindowStyles,
  ...windowVariants("Rectangular", "rect", [
    { name: "Compact Picture Window", widthMm: 600, heightMm: 600, sillMm: 1200, visual: "casement", gridColumns: 1 },
    { name: "Square Fixed Window", widthMm: 900, heightMm: 900, sillMm: 1000, visual: "casement", gridColumns: 1 },
    { name: "Wide Fixed Window", widthMm: 1800, heightMm: 900, sillMm: 1000, visual: "casement", gridColumns: 1 },
    { name: "Panoramic Fixed Window", widthMm: 2400, heightMm: 1200, sillMm: 900, visual: "mullions", gridColumns: 3 },
    { name: "Tall Fixed Window", widthMm: 900, heightMm: 1800, sillMm: 300, visual: "casement", gridColumns: 1 },
    { name: "Floor-to-Ceiling Window", widthMm: 1800, heightMm: 2100, sillMm: 100, visual: "mullions", gridColumns: 2 },
    { name: "Narrow Casement Window", widthMm: 600, heightMm: 1200, sillMm: 900, visual: "casement", gridColumns: 1 },
    { name: "Standard Casement Window", widthMm: 900, heightMm: 1200, sillMm: 900, visual: "casement", gridColumns: 1 },
    { name: "Wide Casement Window", widthMm: 1200, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 2 },
    { name: "Short Twin Casement Window", widthMm: 1200, heightMm: 1000, sillMm: 1000, visual: "casement", gridColumns: 2 },
    { name: "Wide Twin Casement Window", widthMm: 1800, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 2 },
    { name: "Compact Triple Casement Window", widthMm: 1500, heightMm: 1200, sillMm: 900, visual: "casement", gridColumns: 3 },
    { name: "Wide Triple Casement Window", widthMm: 2400, heightMm: 1500, sillMm: 900, visual: "casement", gridColumns: 3 },
    { name: "Compact Double-Hung Window", widthMm: 750, heightMm: 1200, sillMm: 900, visual: "mullions", gridColumns: 1, gridRows: 2 },
    { name: "Wide Double-Hung Window", widthMm: 1000, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 1, gridRows: 2 },
    { name: "Tall Double-Hung Window", widthMm: 900, heightMm: 1800, sillMm: 600, visual: "mullions", gridColumns: 1, gridRows: 2 },
    { name: "Short Sash Window", widthMm: 900, heightMm: 900, sillMm: 1200, visual: "mullions", gridColumns: 1, gridRows: 2 },
    { name: "Triple Sash Window", widthMm: 1800, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 3, gridRows: 2 },
    { name: "Top-Hung Awning Window", widthMm: 1200, heightMm: 700, sillMm: 1500, visual: "casement", gridColumns: 1 },
    { name: "Wide Awning Window", widthMm: 1800, heightMm: 600, sillMm: 1600, visual: "mullions", gridColumns: 2 },
    { name: "Horizontal Awning Window", widthMm: 2400, heightMm: 800, sillMm: 1400, visual: "mullions", gridColumns: 3 },
    { name: "Fixed Window with Transom", widthMm: 1500, heightMm: 1800, sillMm: 600, visual: "mullions", gridColumns: 2, gridRows: 2 },
    { name: "Equal-Light 2 by 2 Window", widthMm: 1200, heightMm: 1200, sillMm: 900, visual: "mullions", gridColumns: 2, gridRows: 2 },
    { name: "Equal-Light 3 by 2 Window", widthMm: 1800, heightMm: 1200, sillMm: 900, visual: "mullions", gridColumns: 3, gridRows: 2 },
    { name: "Equal-Light 4 by 2 Window", widthMm: 2400, heightMm: 1200, sillMm: 900, visual: "mullions", gridColumns: 4, gridRows: 2 },
    { name: "Eight-Light Window", widthMm: 1600, heightMm: 1400, sillMm: 900, visual: "mullions", gridColumns: 4, gridRows: 2 },
    { name: "Storefront Fixed Window", widthMm: 3000, heightMm: 2100, sillMm: 100, visual: "mullions", gridColumns: 4 },
  ]),
  ...windowVariants("Round", "round", [
    { name: "Small Round Window", widthMm: 450, heightMm: 450, sillMm: 1500, visual: "round", cutShape: "round" },
    { name: "Medium Round Window", widthMm: 600, heightMm: 600, sillMm: 1400, visual: "round", cutShape: "round" },
    { name: "Extra-Large Round Window", widthMm: 1200, heightMm: 1200, sillMm: 900, visual: "round", cutShape: "round" },
    { name: "Porthole Window", widthMm: 750, heightMm: 750, sillMm: 1300, visual: "round", cutShape: "round" },
    { name: "Large Round Window", widthMm: 1200, heightMm: 1200, sillMm: 900, visual: "round", cutShape: "round" },
  ]),
  ...windowVariants("Half-round", "half-round", [
    { name: "Small Half-Round Window", widthMm: 900, heightMm: 500, sillMm: 1700, visual: "arched-window", cutShape: "arch" },
    { name: "Wide Half-Round Window", widthMm: 1800, heightMm: 900, sillMm: 1500, visual: "arched-window", cutShape: "arch" },
    { name: "Half-Round Transom", widthMm: 1200, heightMm: 600, sillMm: 1800, visual: "arched-window", cutShape: "arch" },
    { name: "Low Half-Round Window", widthMm: 1500, heightMm: 700, sillMm: 1600, visual: "arched-window", cutShape: "arch" },
    { name: "Large Half-Round Window", widthMm: 2100, heightMm: 1000, sillMm: 1400, visual: "arched-window", cutShape: "arch" },
    { name: "Narrow Half-Round Window", widthMm: 1000, heightMm: 650, sillMm: 1700, visual: "arched-window", cutShape: "arch" },
    { name: "Segmental Half-Round Window", widthMm: 1600, heightMm: 700, sillMm: 1600, visual: "arched-window", cutShape: "arch" },
  ]),
  ...windowVariants("Arched", "arched", [
    { name: "Small Arched Window", widthMm: 600, heightMm: 1200, sillMm: 900, visual: "arched-window", cutShape: "arch" },
    { name: "Tall Arched Window", widthMm: 900, heightMm: 2100, sillMm: 300, visual: "arched-window", cutShape: "arch" },
    { name: "Wide Arched Window", widthMm: 1800, heightMm: 1800, sillMm: 600, visual: "arched-window", cutShape: "arch" },
    { name: "Arched Casement Window", widthMm: 1000, heightMm: 1500, sillMm: 900, visual: "arched-window", cutShape: "arch", gridColumns: 2 },
    { name: "Paired Arched Window", widthMm: 1800, heightMm: 2100, sillMm: 300, visual: "arched-window", cutShape: "arch", gridColumns: 2 },
    { name: "Gothic Arch Window", widthMm: 1200, heightMm: 2200, sillMm: 300, visual: "arched-window", cutShape: "arch" },
    { name: "Elliptical Arch Window", widthMm: 1500, heightMm: 1800, sillMm: 600, visual: "arched-window", cutShape: "arch", gridColumns: 3 },
    { name: "Arched Picture Window", widthMm: 2100, heightMm: 2100, sillMm: 300, visual: "arched-window", cutShape: "arch" },
    { name: "Arched Transom Window", widthMm: 1200, heightMm: 750, sillMm: 1900, visual: "arched-window", cutShape: "arch" },
  ]),
  ...windowVariants("Triangular", "triangle", [
    { name: "Small Triangle Window", widthMm: 900, heightMm: 600, sillMm: 1800, visual: "arched-window", cutShape: "triangle" },
    { name: "Wide Triangle Window", widthMm: 1800, heightMm: 900, sillMm: 1500, visual: "arched-window", cutShape: "triangle" },
    { name: "Tall Triangle Window", widthMm: 1200, heightMm: 1500, sillMm: 900, visual: "arched-window", cutShape: "triangle" },
    { name: "Mid-Size Triangle Window", widthMm: 1200, heightMm: 1000, sillMm: 1500, visual: "arched-window", cutShape: "triangle" },
    { name: "Gable Triangle Window", widthMm: 2400, heightMm: 1200, sillMm: 1800, visual: "arched-window", cutShape: "triangle" },
    { name: "Paired Triangle Window", widthMm: 1800, heightMm: 900, sillMm: 1500, visual: "mullions", cutShape: "triangle", gridColumns: 2 },
    { name: "Narrow Triangle Window", widthMm: 750, heightMm: 1200, sillMm: 1100, visual: "arched-window", cutShape: "triangle" },
    { name: "Dormer Triangle Window", widthMm: 1500, heightMm: 800, sillMm: 1700, visual: "arched-window", cutShape: "triangle" },
    { name: "Wide Gable Window", widthMm: 3000, heightMm: 1500, sillMm: 1500, visual: "mullions", cutShape: "triangle", gridColumns: 3 },
  ]),
  ...windowVariants("Various", "various", [
    { name: "Narrow Ribbon Window", widthMm: 2400, heightMm: 450, sillMm: 1600, visual: "ribbon", gridColumns: 4 },
    { name: "Wide Ribbon Window", widthMm: 3600, heightMm: 600, sillMm: 1400, visual: "ribbon", gridColumns: 6 },
    { name: "Corner Picture Window", widthMm: 1800, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 2 },
    { name: "Three-Part Bay Window", widthMm: 2400, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 3 },
    { name: "Bow Window", widthMm: 3000, heightMm: 1500, sillMm: 900, visual: "mullions", gridColumns: 5 },
    { name: "Clerestory Window", widthMm: 1800, heightMm: 500, sillMm: 1900, visual: "mullions", gridColumns: 3 },
    { name: "Corner Ribbon Window", widthMm: 2700, heightMm: 450, sillMm: 1800, visual: "ribbon", gridColumns: 5 },
    { name: "Horizontal Picture Window", widthMm: 2100, heightMm: 900, sillMm: 1100, visual: "casement", gridColumns: 1 },
    { name: "Vertical Picture Window", widthMm: 900, heightMm: 1800, sillMm: 500, visual: "casement", gridColumns: 1 },
    { name: "Transom Strip Window", widthMm: 1800, heightMm: 400, sillMm: 2100, visual: "mullions", gridColumns: 3 },
    { name: "Louvered Vent Window", widthMm: 600, heightMm: 450, sillMm: 1800, visual: "mullions", gridColumns: 4 },
    { name: "Multi-Grid Accent Window", widthMm: 900, heightMm: 900, sillMm: 1500, visual: "mullions", gridColumns: 2, gridRows: 2 },
    { name: "Multi-Panel Feature Window", widthMm: 3000, heightMm: 1800, sillMm: 600, visual: "mullions", gridColumns: 5, gridRows: 2 },
  ]),
];

const stylesById = new Map([...doorStyles, ...windowStyles].map((style) => [style.id, style]));

export function getOpeningStyleById(id: string | undefined): OpeningStyleDefinition | undefined {
  return id ? stylesById.get(id) : undefined;
}

export function windowFrameColor(frameColor?: string, style?: OpeningStyleDefinition) {
  return frameColor ?? style?.frameColor ?? "#000000";
}
