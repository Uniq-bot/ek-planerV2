import { createWalkInput, resolveWalkInputFrame, SPRINT_SPEED_MM_S, WALK_SPEED_MM_S } from "./walkInput";

test("turns, looks up, and walks in the new direction in the same frame", () => {
  const input = createWalkInput();
  input.press("KeyW");
  input.look((Math.PI / 2) / 0.0027, -100);
  const turn = resolveWalkInputFrame(input.read(), 0, 0, 0.02);
  expect(turn).toMatchObject({ moving: true });
  expect(turn.yaw).toBeCloseTo(-Math.PI / 2);
  expect(turn.pitch).toBeCloseTo(0.27);
  expect(turn.xMm).toBeCloseTo(WALK_SPEED_MM_S * 0.02);
  expect(turn.yMm).toBeCloseTo(0);
  const following = resolveWalkInputFrame(input.read(), turn.yaw, turn.pitch, 0.02);
  expect(following).toEqual(turn);
  input.release("KeyW");
  expect(input.isMoving()).toBe(false);
});

test("arrow keys and either Shift key sprint at the same speed without a diagonal boost", () => {
  const input = createWalkInput();
  input.press("ArrowUp");
  input.press("ArrowRight");
  const travel = () => {
    const { xMm, yMm } = resolveWalkInputFrame(input.read(), 0, 0, 0.02);
    return Math.hypot(xMm, yMm);
  };
  expect(travel()).toBeCloseTo(48);
  for (const shift of ["ShiftLeft", "ShiftRight"]) {
    input.press(shift);
    expect(travel()).toBeCloseTo(SPRINT_SPEED_MM_S * 0.02);
    input.release(shift);
  }
});

test("look remains independent of movement, clamps pitch, and still wakes the view", () => {
  const input = createWalkInput();
  const wake = jest.fn();
  input.setWake(wake);
  input.look(10, 1000);
  const result = resolveWalkInputFrame(input.read(), 0, 0, 0.02);
  expect(wake).toHaveBeenCalledTimes(1);
  expect(result).toMatchObject({ moving: false, pitch: -1.47, xMm: 0, yMm: 0 });
  input.pick();
  input.press("KeyA");
  input.clear();
  expect(input.read()).toMatchObject({ keys: new Set(), dx: 0, dy: 0, pick: false });
});

test("walking toward 3D north moves up on the 2D plan", () => {
  const input = createWalkInput();
  input.press("KeyW");
  expect(resolveWalkInputFrame(input.read(), 0, 0, 0.02)).toMatchObject({ xMm: 0, yMm: -48 });
  input.release("KeyW");
  input.press("KeyD");
  expect(resolveWalkInputFrame(input.read(), Math.PI / 2, 0, 0.02).yMm).toBeCloseTo(-48);
});
