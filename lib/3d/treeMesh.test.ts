import { buildTreeMesh, TREE_VARIANTS, treeVariantFor } from "./treeMesh";

describe("landscape tree geometry", () => {
  test("uses stable variants for stored IDs and varies neighboring trees", () => {
    const ids = ["garden-maple", "garden-birch", "garden-screen"];
    const variants = ids.map(treeVariantFor);
    expect(ids.map(treeVariantFor)).toEqual(variants);
    expect(new Set(variants).size).toBe(ids.length);
    for (const variant of variants) {
      expect(variant).toBeGreaterThanOrEqual(0);
      expect(variant).toBeLessThan(TREE_VARIANTS);
    }
    expect(buildTreeMesh(variants[0])).toEqual(buildTreeMesh(variants[0]));
    expect(buildTreeMesh(variants[0]).wood.positions).not.toEqual(buildTreeMesh(variants[1]).wood.positions);
  });

  test("all variants have two compact meshes with bounded normalized positions and valid indices", () => {
    for (let variant = 0; variant < TREE_VARIANTS; variant++) {
      const { wood, leaves } = buildTreeMesh(variant);
      const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
      for (const { positions, colors, indices } of [wood, leaves]) {
        expect(positions.length).toBe(colors.length);
        expect(positions.every(Number.isFinite)).toBe(true);
        expect(colors.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
        expect(indices.every((i) => Number.isInteger(i) && i >= 0 && i < positions.length / 3)).toBe(true);
        positions.forEach((p, i) => {
          const axis = i % 3;
          low[axis] = Math.min(low[axis], p);
          high[axis] = Math.max(high[axis], p);
        });
      }
      expect(low).toEqual([-0.5, 0, -0.5]);
      expect(high).toEqual([0.5, 1, 0.5]);
      expect(Math.min(...leaves.positions.filter((_, i) => i % 3 === 1))).toBeGreaterThan(0.24);
      expect((wood.indices.length + leaves.indices.length) / 3).toBeLessThan(12000);
    }
  });
});
