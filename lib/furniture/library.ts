// Furniture library for EK Planner
// This file defines a basic built‑in collection of furniture items.
// It is deliberately simple and extensible – new items can be added
// without modifying the core engine.

import type { FurnitureCategory, FurnitureShape, FurnitureObject } from "@/types/objects";

export interface FurnitureLibraryItem {
  /** Unique identifier within the library */
  id: string;
  /** Human readable name */
  name: string;
  /** High‑level category for grouping */
  category: FurnitureCategory;
  /** Optional sub‑category (e.g., "sofa", "bench") */
  subcategory?: string;
  /** Shape used for rendering */
  shape: FurnitureShape;
  /** Default dimensions (mm) */
  defaultWidth: number;
  defaultDepth: number;
  defaultHeight: number;
  /** Optional variations – each overrides one or more defaults */
  variations?: Array<Partial<FurnitureLibraryItem>>;
  /** Optional preview image URL (relative to public folder) */
  previewUrl?: string;
  /** Additional metadata for UI */
  metadata?: Record<string, unknown>;
}

// Sample collection – can be expanded later
export const furnitureLibrary: FurnitureLibraryItem[] = [
  {
    id: "sofa-modern",
    name: "Modern Sofa",
    category: "living",
    shape: "rounded",
    defaultWidth: 2000,
    defaultDepth: 900,
    defaultHeight: 800,
    previewUrl: "/preview/sofa-modern.png",
    metadata: { style: "modern", seats: 3 },
  },
  {
    id: "bed-queen",
    name: "Queen Bed",
    category: "bedroom",
    shape: "rectangle",
    defaultWidth: 1600,
    defaultDepth: 2000,
    defaultHeight: 1000,
    previewUrl: "/preview/bed-queen.png",
    metadata: { mattressHeight: 200 },
  },
  {
    id: "chair-dining",
    name: "Dining Chair",
    category: "dining",
    shape: "rounded",
    defaultWidth: 500,
    defaultDepth: 500,
    defaultHeight: 900,
    previewUrl: "/preview/chair-dining.png",
  },
  {
    id: "table-coffee",
    name: "Coffee Table",
    category: "living",
    shape: "rectangle",
    defaultWidth: 900,
    defaultDepth: 500,
    defaultHeight: 400,
    previewUrl: "/preview/table-coffee.png",
  },
  {
    id: "wardrobe-2door",
    name: "2‑Door Wardrobe",
    category: "bedroom",
    shape: "rectangle",
    defaultWidth: 1200,
    defaultDepth: 600,
    defaultHeight: 2100,
    previewUrl: "/preview/wardrobe-2door.png",
    variations: [
      { id: "wardrobe-3door", name: "3‑Door Wardrobe", defaultWidth: 1500 },
    ],
  },
];

// Helper to create a PlanObject from a library item (used by the UI when placing)
export function createFurnitureFromLibrary(item: FurnitureLibraryItem, x: number, y: number): FurnitureObject {
  const now = new Date().toISOString();
  return {
    id: `furn-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    type: (() => {
      switch (item.category) {
        case "living": return "sofa" as const;
        case "bedroom": return "bed" as const;
        case "dining": return "table" as const;
        case "office": return "chair" as const;
        default: return "chair" as const;
      }
    })(),
    name: item.name,
    x,
    y,
    width: item.defaultWidth,
    depth: item.defaultDepth,
    height: item.defaultHeight,
    elevationMm: 0,
    rotation: 0,
    layerId: "default",
    visible: true,
    locked: false,
    shape: item.shape,
    material: "wood" as const,
    color: "#CCCCCC",
    category: item.category,
    createdAt: now,
    modifiedAt: now,
  };
}
