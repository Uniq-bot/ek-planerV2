import { defaultSunStudy, getStudySun } from "./sunStudy";

const kathmandu = defaultSunStudy(new Date("2026-12-04T20:00:00Z"));

test("starts at local clock noon and uses the local calendar date", () => {
  expect(kathmandu.date).toBe("2026-12-05");
  expect(kathmandu.utcOffsetHours).toBe(5.75);
  expect(kathmandu.time).toBe("12:00");
});

test("Kathmandu noon is higher in summer and crosses the sky east to west", () => {
  const winter = getStudySun({ ...kathmandu, date: "2026-12-21" });
  const summer = getStudySun({ ...kathmandu, date: "2026-06-21" });
  expect(winter.elevationDeg).toBeGreaterThan(38);
  expect(winter.elevationDeg).toBeLessThan(40);
  expect(summer.elevationDeg).toBeGreaterThan(84);
  expect(summer.elevationDeg).toBeLessThan(87);
  expect(winter.direction[2]).toBeGreaterThan(0); // south of the property
  expect(getStudySun({ ...kathmandu, time: "09:00" }).direction[0]).toBeGreaterThan(0);
  expect(getStudySun({ ...kathmandu, time: "15:00" }).direction[0]).toBeLessThan(0);
  expect(getStudySun({ ...kathmandu, time: "00:00" }).aboveHorizon).toBe(false);
});

test("rotating site north rotates the shadow direction without changing the sun elevation", () => {
  const a = getStudySun(kathmandu);
  const b = getStudySun({...kathmandu, northRotationDeg:90});
  expect(b.elevationDeg).toBeCloseTo(a.elevationDeg);
  expect(b.direction[0]).toBeCloseTo(-a.direction[2]);
  expect(b.direction[2]).toBeCloseTo(a.direction[0]);
  expect(Math.hypot(...b.direction)).toBeCloseTo(1);
});

test("clock noon is not necessarily the highest solar elevation", () => {
  const aligned = getStudySun({...kathmandu, date:"2026-03-20", longitude:0, utcOffsetHours:0, latitude:0});
  const west = getStudySun({...kathmandu, date:"2026-03-20", longitude:-15, utcOffsetHours:0, latitude:0});
  expect(west.elevationDeg).toBeLessThan(aligned.elevationDeg - 10);
});
