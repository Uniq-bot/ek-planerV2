import type { Object3D } from "three";
import { walkSelectionId } from "./walkSelection";

function hit(id: string | null, { hidden = false, invisibleMaterial = false } = {}) {
  return {
    object: {
      isMesh: true,
      material: { visible: !invisibleMaterial },
      visible: true,
      userData: {},
      parent: { visible: !hidden, userData: { planObjectId: id }, parent: null },
    } as unknown as Object3D,
  };
}

test("picks the nearest object and resolves the ID from its parent group", () => {
  expect(walkSelectionId([hit("chair"), hit("sofa")])).toBe("chair");
});

test("solid unselectable surfaces block objects behind them", () => {
  expect(walkSelectionId([hit(null), hit("sofa")])).toBeNull();
});

test("invisible hitboxes and objects on hidden groups do not block selection", () => {
  expect(walkSelectionId([hit("proxy", { invisibleMaterial: true }), hit("hidden", { hidden: true }), hit("sofa")])).toBe("sofa");
});
