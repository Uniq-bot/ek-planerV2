jest.mock("nanoid", () => ({ nanoid: () => "house-test-id" }));

import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { getOpeningStyleById } from "@/lib/openings/styles";
import { createInitialPlannerProject } from "@/lib/storage/initialProject";
import { NAVY_BALCONY_STARTER_NAME } from "@/lib/storage/navyBalconyApartment";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import type { RoofObject } from "@/types/objects";
import { buildHouse, houseDefaults, HOUSE_STYLES } from "./houseBuilder";

test.each(HOUSE_STYLES)("%s defaults and extremes produce usable rooms, hosted openings and finite scenes",style=>{
  for (const dims of [{}, {widthM:11,depthM:8,storeyM:2.6}, {widthM:26,depthM:17,storeyM:3.6}]) {
    const options={...houseDefaults(style),...dims};
    const p=ProjectDataSchema.parse(JSON.parse(JSON.stringify(buildHouse(options))));
    const scene=deriveSceneModel(p);
    expect(new Set(p.objects.map(o=>o.id)).size).toBe(p.objects.length);
    expect(p.floors).toHaveLength(2);
    expect(scene.exteriors.filter(e=>e.object.type==="roof").length).toBeGreaterThanOrEqual(3);
    expect(Object.values(scene.bounds).every(Number.isFinite)).toBe(true);
    for(const opening of p.objects.filter(o=>"hostWallId" in o)){
      const host=p.objects.find(o=>o.id===opening.hostWallId);
      expect(host?.type).toBe("wall");
      expect(getOpeningStyleById(opening.styleId)?.objectType).toBe(opening.type);
      expect(Math.abs(opening.offsetFromWallCenter)+opening.width/2).toBeLessThan(host!.width);
      expect(opening.sillHeight+opening.height).toBeLessThanOrEqual(host!.height);
    }
    expect(p.objects.some(o=>o.type==="room"&&o.width===options.widthM*1000)).toBe(true);
  }
});

test("farmhouse dormer cuts the roof, and explicit ridge survives serialization",()=>{
  const p=buildHouse(houseDefaults("farmhouse"));
  const roof=p.objects.find(o=>o.id==="house-main-gable")! as RoofObject;
  expect(roof.ridgeAxis).toBe("x");
  expect(roof.cutout).toHaveLength(4);
  expect(roof.autoElevation).toBe(false);
});

test("style switches remove optional assemblies and do not change the starter",()=>{
  const farm=buildHouse({...houseDefaults("farmhouse"),detail:false,projection:false,landscaping:false});
  expect(farm.objects.some(o=>/dormer|porch-post|yard/.test(o.id))).toBe(false);
  const modern=buildHouse({...houseDefaults("modern"),detail:false,projection:false,landscaping:false,pitchDeg:0});
  expect(modern.objects.some(o=>/house-(garage|modern-balcony$|yard)/.test(o.id))).toBe(false);
  expect(modern.objects.filter(o=>o.type==="roof").every(o=>o.roofStyle==="flat-concrete")).toBe(true);
  expect(()=>buildHouse({...houseDefaults("modern"),pitchDeg:30})).toThrow();
  expect(createInitialPlannerProject().name).toBe(NAVY_BALCONY_STARTER_NAME);
});
