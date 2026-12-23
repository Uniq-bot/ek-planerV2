jest.mock("three", () => ({}));

import type { Object3D } from "three";
import { resolveSceneClick } from "./selection";

function node() {
  return { userData: {}, parent: null } as Object3D;
}

test("clicking only invisible helpers clears the selection", () => {
  const plane = node();
  plane.visible = false;
  expect(resolveSceneClick(plane, [{ object: plane }])).toBeNull();
});

test("a helper lets clicks through to the selectable model behind it", () => {
  const helper = node();
  const model = node();
  model.userData.planObjectId = "desk";
  const part = node();
  part.parent = model;
  const hits = [{ object: helper }, { object: part }];
  expect(resolveSceneClick(helper, hits)).toBeUndefined();
  expect(resolveSceneClick(part, hits)).toBe("desk");
});
