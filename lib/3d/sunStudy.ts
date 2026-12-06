import type { SunStudySettings } from "@/types/project";

const radians = Math.PI / 180;
const degrees = 180 / Math.PI;
const dayMs = 86400000;

export function defaultSunStudy(now = new Date()): SunStudySettings {
  const utcOffsetHours = 5.75;
  return {
    latitude: 27.7172, longitude: 85.3240, utcOffsetHours,
    date: new Date(now.getTime() + utcOffsetHours * 3600000).toISOString().slice(0, 10),
    time: "12:00", northRotationDeg: 0,
  };
}

/** NOAA fractional-year equations, geometric sun position (no refraction or weather).
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 */
export function getStudySun(study: SunStudySettings) {
  const [year, month, day] = study.date.split("-").map(Number);
  const [hours, minutes] = study.time.split(":").map(Number);
  const yearStart = Date.UTC(year, 0, 1);
  const yearDays = (Date.UTC(year + 1, 0, 1) - yearStart) / dayMs;
  const dayIndex = (Date.UTC(year, month - 1, day) - yearStart) / dayMs;
  const clockHours = hours + minutes / 60;
  const g = 2 * Math.PI / yearDays * (dayIndex + (clockHours - 12) / 24);
  const equationOfTime = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g)
    - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const decl = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g)
    - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g)
    - .002697 * Math.cos(3 * g) + .001480 * Math.sin(3 * g);
  const solarMinutes = clockHours * 60 + equationOfTime + 4 * study.longitude - 60 * study.utcOffsetHours;
  const hourAngle = (solarMinutes / 4 - 180) * radians;
  const lat = study.latitude * radians;

  // Local east, north and up components; azimuth is clockwise from north.
  const east = -Math.cos(decl) * Math.sin(hourAngle);
  const north = Math.cos(lat) * Math.sin(decl) - Math.sin(lat) * Math.cos(decl) * Math.cos(hourAngle);
  const up = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle);
  const azimuthDeg = (Math.atan2(east, north) * degrees + 360) % 360;
  const planAzimuth = (azimuthDeg + study.northRotationDeg) * radians;
  const horizontal = Math.hypot(east, north);
  return {
    elevationDeg: Math.atan2(up, horizontal) * degrees,
    azimuthDeg,
    // Existing scene convention: +X is east, -Z is plan north.
    direction: [horizontal * Math.sin(planAzimuth), up, -horizontal * Math.cos(planAzimuth)] as [number, number, number],
    aboveHorizon: up > 0,
  };
}
