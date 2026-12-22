jest.mock("nanoid", () => ({ nanoid: () => "test-id" }));
import { deriveSceneModel } from "./sceneModel";
import { createDrawnExterior } from "@/lib/geometry/exteriorFactory";
import { createFloorSurface } from "@/lib/geometry/objectFactory";
import { exteriorWorldOutline } from "@/lib/geometry/exterior";
import clipping from "polygon-clipping";
import { clipPolygon, openRing } from "@/lib/geometry/floorFit";
import { polygonBounds, stairOpeningFootprintLocal } from "@/lib/floors/stairGeometry";
import { rectanglePolygon, signedPolygonArea } from "@/lib/geometry/floorOpening";
import { DEFAULT_LAYERS, type ProjectFloor } from "@/types/project";
import type { FloorOpeningObject, TerraceObject, WallObject, StructureObject } from "@/types/objects";

const floor: ProjectFloor = {id:"upper",name:"Upper",elevationMm:3000,floorToFloorHeightMm:3000,defaultCeilingHeightMm:2700,slabThicknessMm:150,ceilingThicknessMm:150,slabInsetMm:0,autoWallLoopFloors:false};
const room = {...createFloorSurface(rectanglePolygon(0,0,4000,4000),floor.id),id:"wood-floor",floorMaterial:"wood" as const};
const original = {...createDrawnExterior("slab-box",rectanglePolygon(0,0,6000,6000),floor) as TerraceObject,id:"slab"};
const opening: FloorOpeningObject = {
  id:"stair-cut", type:"floor-opening", openingType:"staircase", shape:"rectangle", x:2400,y:0,width:800,depth:1000,
  floorId:floor.id,name:"Stair void",rotation:0,elevationMm:0,height:0,layerId:"walls",visible:true,locked:false,
};
const build = (objects: Parameters<typeof deriveSceneModel>[0]["objects"]) =>
  deriveSceneModel({objects,layers:DEFAULT_LAYERS,floors:[floor],activeFloorId:floor.id});
function remainingArea(object: TerraceObject, cuts: {x:number;y:number}[][] = []) {
  const outline = clipPolygon(exteriorWorldOutline(object));
  const pieces = cuts.length ? clipping.difference(outline, ...cuts.map(clipPolygon)) : clipping.union(outline);
  return pieces.reduce((sum, [boundary,...holes]) => sum + Math.abs(signedPolygonArea(openRing(boundary))) - holes.reduce((a, hole) => a + Math.abs(signedPolygonArea(openRing(hole))),0),0) / 1e6;
}

test("extended slab leaves the wooden floor and a stair opening clear without changing the saved outline",()=>{
  const scene=build([room,opening,original]);
  const item=scene.exteriors.find(x=>x.object.id===original.id)!;
  expect(scene.rooms.some(x=>x.id===room.id&&x.floorSurfaceEnabled)).toBe(true);
  expect(item.slabCuts).toHaveLength(2);
  expect(remainingArea(original,item.slabCuts)).toBeCloseTo(19.2,6);
  expect(item.object).toEqual(original);
});

test("a slab at a different elevation remains independent",()=>{
  const raised={...original,elevationMm:2800};
  const item=build([room,opening,raised]).exteriors[0];
  expect(item.slabCuts).toEqual([]);
  expect(remainingArea(raised,item.slabCuts)).toBeCloseTo(36,6);
});

test("equal footprints and multiple coplanar slabs do not draw duplicate faces",()=>{
  const duplicate={...original,id:"duplicate"};
  const item=build([original,duplicate]).exteriors[1];
  expect(remainingArea(duplicate,item.slabCuts)).toBe(0);
  const sameAsRoom={...original,width:4000,depth:4000};
  expect(remainingArea(sameAsRoom,build([room,sameAsRoom]).exteriors[0].slabCuts)).toBe(0);
});

const walls: WallObject[] = [
  {x:0,y:-2100,rotation:0}, {x:2100,y:0,rotation:90},
  {x:0,y:2100,rotation:0}, {x:-2100,y:0,rotation:90},
].map((geometry,i)=>({...geometry,id:"wall-"+i,type:"wall",name:"Wall",layerId:"walls",floorId:floor.id,
  visible:true,locked:false,width:4200,depth:200,height:2700,elevationMm:0,material:"concrete"}));

test.each([0,100,-25,1200])("wall enclosure clips a slab at offset %i mm even with no floor material",offset=>{
  const slab={...original,elevationMm:offset};
  const scene=build([...walls,slab]);
  expect(scene.rooms.filter(room=>room.floorSurfaceEnabled)).toEqual([]);
  expect(scene.loopFloors).toEqual([]);
  expect(remainingArea(slab,scene.exteriors[0].slabCuts)).toBeCloseTo(20,6);
});

test("an above-ceiling canopy stays solid and is not cut by walls below it",()=>{
  const slab={...original,elevationMm:2850};
  expect(remainingArea(slab,build([...walls,slab]).exteriors[0].slabCuts)).toBeCloseTo(36,6);
});

test("a connected staircase cuts a slab even with no floor or stored opening",()=>{
  const lower={...floor,id:"ground",name:"Ground",elevationMm:0};
  const stair: StructureObject={id:"stairs",type:"stairs",name:"Stairs",layerId:"walls",floorId:lower.id,
    visible:true,locked:false,x:0,y:0,rotation:0,width:1000,depth:2000,height:3000,elevationMm:0,
    material:"concrete",stairShape:"straight",fromFloorId:lower.id,toFloorId:floor.id,openingAuto:true,
    openingClearanceMm:100};
  const slab={...original,elevationMm:75};
  const scene=deriveSceneModel({objects:[stair,slab],layers:DEFAULT_LAYERS,floors:[lower,floor],activeFloorId:floor.id});
  expect(scene.floorOpenings).toEqual([]);
  const footprint = polygonBounds(stairOpeningFootprintLocal(stair, 100));
  expect(scene.exteriors[0].slabCuts).toHaveLength(1);
  expect(polygonBounds(scene.exteriors[0].slabCuts![0])).toEqual(footprint);
  expect(remainingArea(slab,scene.exteriors[0].slabCuts)).toBeCloseTo(36 - footprint.width * footprint.depth / 1e6,5);
});

test("a manually placed opening survives a small slab elevation change with no floor",()=>{
  const slab={...original,elevationMm:50};
  expect(remainingArea(slab,build([opening,slab]).exteriors[0].slabCuts)).toBeCloseTo(35.2,6);
});
