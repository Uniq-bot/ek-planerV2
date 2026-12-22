jest.mock("nanoid", () => ({ nanoid: () => "test-id" }));
import { resolveCeilingMountHeight } from "./mountHeight";
import { applyElectricalCatalogItem } from "./catalog";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { createDrawnExterior } from "@/lib/geometry/exteriorFactory";
import { createFloorSurface, createStampObject } from "@/lib/geometry/objectFactory";
import { rectanglePolygon } from "@/lib/geometry/floorOpening";
import type { ElectricalObject, TerraceObject, WallObject } from "@/types/objects";

const project = createBlankProject();
const ground = {...project.floors[0], autoWallLoopFloors:false};
const upper = {...ground,id:"upper",name:"Upper",parentFloorId:ground.id,elevationMm:5400,autoWallLoopFloors:false};
const slab = {...createDrawnExterior("slab-box",rectanglePolygon(0,0,6000,6000),upper) as TerraceObject,id:"slab",height:200};
const plan = {...project,floors:[ground,upper],objects:[slab],activeFloorId:ground.id};
test("new ceiling lights mount to a raised slab's underside instead of the default height",()=>{
  const mount=resolveCeilingMountHeight(plan,ground.id,{x:2000,y:2000});
  expect(mount).toBe(5200);
  const light=createStampObject("light",{x:2000,y:2000},project.settings) as ElectricalObject;
  expect(applyElectricalCatalogItem(light,"recessed-light",mount).elevationMm).toBe(5200);
  expect(applyElectricalCatalogItem(light,"wall-sconce",mount).elevationMm).toBe(1650);
});
test("mount height stays relative to the selected floor and finds the nearest actual underside",()=>{
  const overhead={...slab,id:"higher",elevationMm:3000,height:150};
  expect(resolveCeilingMountHeight({...plan,objects:[slab,overhead]},upper.id,{x:0,y:0})).toBe(2850);
  expect(resolveCeilingMountHeight({...plan,objects:[slab,overhead]},ground.id,{x:0,y:0})).toBe(5200);
  expect(resolveCeilingMountHeight(plan,ground.id,{x:9000,y:9000})).toBe(ground.defaultCeilingHeightMm);
});
const walls:WallObject[]=[{x:0,y:-2100,rotation:0},{x:2100,y:0,rotation:90},{x:0,y:2100,rotation:0},{x:-2100,y:0,rotation:90}].map((g,i)=>({...g,id:"wall-"+i,
  type:"wall",name:"Wall",layerId:"walls",floorId:upper.id,visible:true,locked:false,width:4200,depth:200,height:2700,elevationMm:0,material:"concrete"}));
test("wall-clipped openings do not falsely act as ceiling mounting surfaces",()=>{
  const model={...plan,objects:[...walls,slab]};
  expect(resolveCeilingMountHeight(model,ground.id,{x:2500,y:0})).toBe(5200);
  expect(resolveCeilingMountHeight(model,ground.id,{x:0,y:0})).toBe(ground.defaultCeilingHeightMm);
});
test("existing upper room ceilings continue to work and nearer ones win",()=>{
  const room={...createFloorSurface(rectanglePolygon(0,0,4000,4000),upper.id),id:"room"};
  const model={...plan,objects:[room,slab]};
  expect(resolveCeilingMountHeight(model,ground.id,{x:0,y:0})).toBe(upper.elevationMm-upper.slabThicknessMm);
});
