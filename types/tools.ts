export type ToolCategoryId =
  | "structure"
  | "floor"
  | "openings"
  | "furniture"
  | "measurements"
  | "landscape"
  | "electrical";

export type ToolId =
  | "select"
  | "pan"
  // Structure
  | "wall"
  | "room"
  | "plot"
  | "rectangle"
  | "line"
  | "column"
  | "beam"
  | "stairs"
  | "slab-box"
  | "slab-pen"
  | "terrace-box"
  | "terrace-pen"
  | "roof-box"
  | "roof-pen"
  | "fence"
  | "floor-box"
  | "floor-pen"
  // Openings
  | "door"
  | "window"
  | "sliding-door"
  | "opening"
  | "furniture-asset"
  // Measurements & Labels
  | "linear-dimension"
  | "aligned-dimension"
  | "area-measurement"
  | "perimeter-measurement"
  | "text"
  // Landscape
  | "tree"
  | "plant"
  | "outdoor-furniture"
  | "path"
  // Electrical
  | "light"
  | "switch"
  | "outlet"
  | "electrical-symbol";

export type InteractionMode =
  | "idle"
  | "panning"
  | "marquee"
  | "drawing-two-point"
  | "drawing-box"
  | "drawing-polyline"
  | "placing-stamp";

export interface ToolDefinition {
  id: ToolId;
  name: string;
  category?: ToolCategoryId;
  shortcut?: string;
  description: string;
  interaction: "select" | "pan" | "two-point" | "box" | "polyline" | "stamp";
}

export interface ToolCategoryDefinition {
  id: ToolCategoryId;
  label: string;
  tools: ToolDefinition[];
}

export const CORE_TOOLS: ToolDefinition[] = [
  {
    id: "select",
    name: "Select",
    shortcut: "V",
    description: "Select, move, resize, and rotate objects",
    interaction: "select",
  },
  {
    id: "pan",
    name: "Pan",
    shortcut: "H",
    description: "Pan around the 2D workspace",
    interaction: "pan",
  },
  {
    id: "furniture-asset",
    name: "Place furniture",
    category: "furniture",
    description: "Place the selected model from the furniture library",
    interaction: "stamp",
  },
];

export const TOOL_CATEGORIES: ToolCategoryDefinition[] = [
  {
    id: "floor",
    label: "Floor",
    tools: [
      {
        id: "floor-box",
        name: "Floor Box",
        category: "floor",
        shortcut: "Shift+R",
        description: "Start in a room and draw a rectangle. The floor stops at the inner wall faces.",
        interaction: "box",
      },
      {
        id: "floor-pen",
        name: "Floor Pen",
        category: "floor",
        shortcut: "Shift+P",
        description: "Draw a finish inside the walls. Click the green start point to close the outline.",
        interaction: "polyline",
      },
    ],
  },
  {
    id: "structure",
    label: "Structure",
    tools: [
      {
        id: "wall",
        name: "Wall",
        category: "structure",
        shortcut: "W",
        description: "Draw architectural walls (click start & end, Esc to stop)",
        interaction: "two-point",
      },
      {
        id: "room",
        name: "Room",
        category: "structure",
        shortcut: "R",
        description: "Draw an enclosed rectangular room with walls and area label",
        interaction: "box",
      },
      { id: "slab-box", name: "Slab", category: "structure", description: "Draw a rectangular slab anywhere, including outside the walls", interaction: "box" },
      { id: "slab-pen", name: "Slab outline", category: "structure", description: "Trace a free slab outline; click the first corner or press Enter", interaction: "polyline" },
      { id: "terrace-box", name: "Balcony & terrace", category: "structure", description: "Click two opposite corners to draw a balcony or terrace", interaction: "box" },
      { id: "terrace-pen", name: "Terrace outline", category: "structure", description: "Trace a balcony or terrace; click the first corner or press Enter to finish", interaction: "polyline" },
      { id: "roof-box", name: "Roof", category: "structure", description: "Draw a rectangular roof, then choose its style in Properties", interaction: "box" },
      { id: "roof-pen", name: "Roof outline", category: "structure", description: "Trace a roof outline; click the first corner or press Enter to finish", interaction: "polyline" },
      { id: "fence", name: "Fences, gates & railings", category: "structure", description: "Choose a fence style and click a path; Enter finishes, Esc cancels", interaction: "polyline" },
      {
        id: "plot",
        name: "Plot",
        category: "structure",
        description: "Trace the plot corners, then click the first corner or press Enter to lock the shape",
        interaction: "polyline",
      },
      {
        id: "rectangle",
        name: "Rectangle",
        category: "structure",
        shortcut: "U",
        description: "Draw a structural or layout rectangle",
        interaction: "box",
      },
      {
        id: "line",
        name: "Line",
        category: "structure",
        shortcut: "L",
        description: "Draw a drafting line segment",
        interaction: "two-point",
      },
      {
        id: "aligned-dimension",
        name: "Dimension",
        category: "structure",
        shortcut: "I",
        description: "Click two points to place a dimension along the line between them",
        interaction: "two-point",
      },
      {
        id: "column",
        name: "Column",
        category: "structure",
        description: "Place a vertical pillar",
        interaction: "stamp",
      },
      {
        id: "beam",
        name: "Beam",
        category: "structure",
        description: "Draw an overhead structural beam",
        interaction: "two-point",
      },
      {
        id: "stairs",
        name: "Stairs",
        category: "structure",
        description: "Place a staircase flight",
        interaction: "box",
      },
    ],
  },
  {
    id: "openings",
    label: "Openings",
    tools: [
      {
        id: "door",
        name: "Door",
        category: "openings",
        shortcut: "O",
        description: "Place a hinged door (snaps to walls)",
        interaction: "stamp",
      },
      {
        id: "window",
        name: "Window",
        category: "openings",
        shortcut: "Shift+W",
        description: "Place a window (snaps to walls)",
        interaction: "stamp",
      },
      {
        id: "sliding-door",
        name: "Sliding door",
        category: "openings",
        description: "Place a sliding glass/panel door (snaps to walls)",
        interaction: "stamp",
      },
      {
        id: "opening",
        name: "Opening",
        category: "openings",
        description: "Place an open pass-through in a wall",
        interaction: "stamp",
      },
    ],
  },
  {
    id: "measurements",
    label: "Measurements & Labels",
    tools: [
      {
        id: "linear-dimension",
        name: "Linear dimension",
        category: "measurements",
        shortcut: "M",
        description: "Measure horizontal or vertical distance between two points",
        interaction: "two-point",
      },
      {
        id: "area-measurement",
        name: "Area measurement",
        category: "measurements",
        description: "Click polygon vertices and double-click or press Enter to measure area",
        interaction: "polyline",
      },
      {
        id: "perimeter-measurement",
        name: "Perimeter measurement",
        category: "measurements",
        description: "Click points and double-click or press Enter to measure perimeter",
        interaction: "polyline",
      },
      {
        id: "text",
        name: "Text / Label",
        category: "measurements",
        shortcut: "T",
        description: "Place an annotation text label on the floor plan",
        interaction: "stamp",
      },
    ],
  },
  {
    id: "landscape",
    label: "Landscape",
    tools: [
      {
        id: "tree",
        name: "Trees",
        category: "landscape",
        shortcut: "G",
        description: "Place a landscape tree",
        interaction: "stamp",
      },
      {
        id: "plant",
        name: "Plants",
        category: "landscape",
        description: "Place an indoor or garden plant",
        interaction: "stamp",
      },
      {
        id: "outdoor-furniture",
        name: "Outdoor furniture",
        category: "landscape",
        description: "Place patio or garden furniture",
        interaction: "stamp",
      },
      {
        id: "path",
        name: "Paths",
        category: "landscape",
        description: "Draw a walkway or garden path",
        interaction: "polyline",
      },
    ],
  },
  {
    id: "electrical",
    label: "Electrical",
    tools: [
      {
        id: "light",
        name: "Lights",
        category: "electrical",
        shortcut: "E",
        description: "Place a ceiling light point",
        interaction: "stamp",
      },
      {
        id: "switch",
        name: "Switches",
        category: "electrical",
        description: "Place a light switch",
        interaction: "stamp",
      },
      {
        id: "outlet",
        name: "Power outlets",
        category: "electrical",
        description: "Place a power outlet",
        interaction: "stamp",
      },
      {
        id: "electrical-symbol",
        name: "Electrical panel",
        category: "electrical",
        description: "Place a distribution board marker",
        interaction: "stamp",
      },
    ],
  },
];

export const ALL_TOOLS: ToolDefinition[] = [
  ...CORE_TOOLS,
  ...TOOL_CATEGORIES.flatMap((c) => c.tools),
];

export function getToolDefinition(id: ToolId): ToolDefinition {
  return ALL_TOOLS.find((t) => t.id === id) ?? CORE_TOOLS[0];
}
