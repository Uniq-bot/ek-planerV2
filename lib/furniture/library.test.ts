// lib/furniture/library.test.ts
// Basic tests for the furniture library and creation helper

import { furnitureLibrary, createFurnitureFromLibrary } from "./library";
import type { FurnitureObject, FurnitureCategory } from "@/types/objects";

describe("Furniture Library", () => {
  test("all items have unique IDs and valid dimensions", () => {
    const ids = new Set<string>();
    for (const item of furnitureLibrary) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      // dimensions must be positive numbers
      expect(item.defaultWidth).toBeGreaterThan(0);
      expect(item.defaultDepth).toBeGreaterThan(0);
      expect(item.defaultHeight).toBeGreaterThan(0);
      // category must be a valid FurnitureCategory string
      const validCategories: FurnitureCategory[] = [
        "living",
        "bedroom",
        "kitchen",
        "bathroom",
        "dining",
        "office",
        "outdoor",
        "storage",
        "custom",
      ];
      expect(validCategories).toContain(item.category);
    }
  });

  test("createFurnitureFromLibrary produces a valid FurnitureObject", () => {
    const item = furnitureLibrary[0];
    const x = 1000;
    const y = 2000;
    const obj: FurnitureObject = createFurnitureFromLibrary(item, x, y);

    // basic fields
    expect(obj.id).toMatch(/^furn-/);
    expect(obj.type).toBeDefined();
    expect(obj.name).toBe(item.name);
    expect(obj.x).toBe(x);
    expect(obj.y).toBe(y);
    expect(obj.width).toBe(item.defaultWidth);
    expect(obj.depth).toBe(item.defaultDepth);
    expect(obj.height).toBe(item.defaultHeight);
    expect(obj.rotation).toBe(0);
    expect(obj.visible).toBe(true);
    expect(obj.locked).toBe(false);
    expect(obj.shape).toBe(item.shape);
    expect(obj.material).toBeDefined();
    expect(obj.color).toBeDefined();
    expect(obj.category).toBe(item.category);
    expect(typeof obj.createdAt).toBe("string");
    expect(typeof obj.modifiedAt).toBe("string");
  });
});
