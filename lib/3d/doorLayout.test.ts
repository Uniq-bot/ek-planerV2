import { doorLayout, slidingDoorPanels } from "./doorLayout";

test("a floor-level single leaf clears the sides, head and threshold", () => {
  const door = doorLayout(.9, 2.1);
  expect(door.leafWidth).toBeCloseTo(.784);
  expect(door.leafHeight).toBeCloseTo(2.039);
  expect(door.bottom).toBeCloseTo(.003);
  expect(door.leafTop).toBeCloseTo(2.042);
});

test("double leaves fit within the jambs with a positive center reveal", () => {
  const door = doorLayout(1.8, 2.1, 2);
  expect(door.left + door.leafWidth + door.clearance).toBeCloseTo(door.right - door.leafWidth);
  expect(door.clearance).toBeGreaterThan(0);
});

test("sliding panels overlap on separate tracks and stack within the jambs", () => {
  const door = doorLayout(1.8, 2.1);
  const closed = slidingDoorPanels(door, false);
  expect(closed.fixedX - closed.width / 2).toBeCloseTo(door.left);
  expect(closed.movingX + closed.width / 2).toBeCloseTo(door.right);
  expect(closed.fixedX + closed.width / 2).toBeGreaterThan(closed.movingX - closed.width / 2);
  const opened = slidingDoorPanels(door, true);
  expect(opened.movingX).toBe(opened.fixedX);
});
