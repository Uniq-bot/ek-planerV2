import { computeOpeningWorldPose, syncWallGeometryFields, wallGeometryFromEndpoints } from "@/lib/geometry/wall";
import { getWallArcPoints } from "@/lib/geometry/wallArc";
import { computeWallTopology, isPointInsidePolygon } from "@/lib/geometry/wallJoins";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { createMeasurementDimension } from "@/lib/geometry/objectFactory";
import { getElectricalCatalogItem } from "@/lib/electrical/catalog";
import type { ElectricalObject, ElectricalVariant, FurnitureObject, OpeningObject, Point2D, RoomObject, StructureObject, WallObject } from "@/types/objects";
import { createBlankProject } from "./sampleProject";

export const CURVE_COURTYARD_HOUSE_NAME = "Curve Courtyard House";
const P = (x: number, y: number) => ({ x, y });
const rect = (x: number, y: number, xx: number, yy: number) => [P(x, y), P(xx, y), P(xx, yy), P(x, yy)];
const W = 11800, D = 9000, H = 2900;
const OAK = "laminate-floor-02", TILE = "floor-tiles-02", SLATE = "slate-floor-03";

export function createCurveCourtyardHouse() {
  const plan = createBlankProject(CURVE_COURTYARD_HOUSE_NAME);
  const floorId = plan.activeFloorId;
  Object.assign(plan.settings, { unit: "m", showRoomNames: true, showRoomAreas: true, showWallDimensions: false });
  Object.assign(plan.floors[0], { defaultCeilingHeightMm: H, floorToFloorHeightMm: H + 150, slabInsetMm: 0, autoWallLoopFloors: false });
  const walls: WallObject[] = [];
  const objects = plan.objects;
  const common = { floorId, visible: true, locked: false, elevationMm: 0 };
  function wall(id: string, a: Point2D, b: Point2D, shell = false, arcSagittaMm = 0, color = shell ? "#bab09d" : "#e7e1d8") {
    const w: WallObject = syncWallGeometryFields({
      ...common, ...wallGeometryFromEndpoints(a, b), id, name: id.replaceAll("-", " "), type: "wall",
      layerId: "walls", material: "concrete", color, height: H, depth: shell ? 200 : 125, arcSagittaMm,
      wallMaterial: { materialId: id, materialType: "paint", textureAssetId: null, colorTint: color, scaleX: 1, scaleY: 1, roughness: 0.9 },
    });
    walls.push(w); objects.push(w); return w;
  }

  // All centerlines are stated in millimetres; physical endpoints meet at the room boundaries.
  const shell = [
    wall("primary-north-bay",P(0,0),P(4200,0),true,-640),
    wall("bath-north",P(4200,0),P(7300,0),true),
    wall("guest-north",P(7300,0),P(W,0),true),
    wall("east-bedroom",P(W,0),P(W,3450),true),
    wall("east-hall",P(W,3450),P(W,5050),true),
    wall("east-kitchen",P(W,5050),P(W,D),true),
    wall("south-breakfast-bay",P(W,D),P(5800,D),true,-580),
    wall("south-living",P(5800,D),P(0,D),true),
    wall("lounge-west-bay",P(0,D),P(0,5050),true,-975),
    wall("west-entry",P(0,5050),P(0,3450),true),
    wall("west-bedroom",P(0,3450),P(0,0),true),
  ];
  const primaryHall = wall("primary-hall-wall",P(0,3450),P(4200,3450));
  const bathHall = wall("bath-hall-wall",P(4200,3450),P(7300,3450));
  const guestHall = wall("guest-hall-wall",P(7300,3450),P(W,3450));
  const livingHall = wall("living-hall-wall",P(0,5050),P(5800,5050),false,0,"#c3c9b5");
  const kitchenHall = wall("kitchen-hall-wall",P(5800,5050),P(W,5050));
  wall("primary-bath-partition",P(4200,0),P(4200,3450));
  wall("bath-guest-partition",P(7300,0),P(7300,3450));
  wall("living-kitchen-partition",P(5800,5050),P(5800,D),false,0,"#c3c9b5");

  function opening(id: string, host: WallObject, along: number, width: number, type: OpeningObject["type"],
      swing: OpeningObject["doorSwing"] = "left-in") {
    const pose = computeOpeningWorldPose(host, along, width);
    const window = type === "window";
    const sillHeight = window ? (id === "bath-window" ? 1550 : 780) : 0;
    objects.push({
      ...common, ...pose, id, name: id.replaceAll("-", " "), hostWallId: host.id, type,
      offsetFromWallCenter: pose.clampedOffset, layerId:"openings", width, height: window ? (id === "bath-window" ? 750 : 1560) : 2180,
      sillHeight, elevationMm: sillHeight, doorSwing: swing,
      styleId: window ? "window-twin-casement" : type === "sliding-door" ? "door-sliding-black-frame"
        : type === "door" ? "door-wooden-model" : undefined,
    } satisfies OpeningObject);
  }
  opening("primary-door",primaryHall,1220,920,"door","right-out");
  opening("bath-door",bathHall,330,900,"door","left-out");
  opening("guest-door",guestHall,-1050,920,"door","left-out");
  opening("living-passage",livingHall,1375,1250,"opening");
  opening("kitchen-passage",kitchenHall,-1430,1250,"opening");
  opening("front-entry",shell[9],0,1050,"door","right-in");
  opening("hall-end-window",shell[4],0,750,"window");
  opening("primary-curved-window",shell[0],-550,1800,"window");
  opening("bath-window",shell[1],200,1000,"window");
  opening("guest-window",shell[2],0,2100,"window");
  opening("kitchen-bay-window",shell[6],1500,1700,"window");
  opening("living-curved-window",shell[8],250,1950,"window");
  opening("terrace-slider",shell[5],720,1750,"sliding-door");

  const loops = computeWallTopology(walls).loops;
  function room(id: string, name: string, center: Point2D, roomCategory: RoomObject["roomCategory"], floorTextureId: string) {
    const loop = loops.find(({innerPolygon}) => isPointInsidePolygon(center, innerPolygon));
    if (!loop) throw new Error(`Room ${name} is not enclosed`);
    const points = loop.innerPolygon;
    const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
    const x = (Math.max(...xs) + Math.min(...xs))/2, y = (Math.max(...ys) + Math.min(...ys))/2;
    objects.push({
      ...common, id, name, type: "room", layerId: "room-labels", x, y,
      width: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys),
      height: H, rotation: 0, roomCategory, polygonPoints: points.map(p=>P(p.x-x,p.y-y)),
      floorSurfaceEnabled: true, floorTextureId, floorMaterial: floorTextureId === OAK ? "wood" : "tile",
      fillColor: floorTextureId === OAK ? "#d8cbb3" : "#c5c5b9", showArea: true,
    } satisfies RoomObject);
  }
  room("primary","Primary bedroom",P(2200,1700),"bedroom",OAK);
  room("bath","Bathroom",P(5600,1450),"bathroom",SLATE);
  room("guest","Bedroom 2",P(9400,1450),"bedroom",OAK);
  room("living","Curved living room",P(2600,7000),"living",OAK);
  room("kitchen","Kitchen & dining",P(8700,7000),"kitchen",TILE);
  room("entry-hall","Entry hall",P(5500,4230),"hall",OAK);

  function model(id: string, assetId: string, x: number, y: number, rotation = 0, options: Partial<FurnitureObject> = {}) {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing house asset ${assetId}`);
    objects.push({ ...createFurnitureFromLibrary(asset,x,y), id, floorId, rotation, ...options });
  }
  function casework(id: string, type: FurnitureObject["type"], x: number, y: number, width: number, depth: number, height: number, color: string, rotation = 0) {
    objects.push({ ...common,id,name:id.replaceAll("-"," "),type,x,y,width,depth,height,rotation,
      shape:"rectangle",material:"wood",layerId:"furniture",color } satisfies FurnitureObject);
  }

  model("primary-bed","oak-platform-bed",1750,1430,0,{ width:1650,depth:2070 });
  model("primary-nightstand-left","oak-nightstand",640,685);
  model("primary-nightstand-right","oak-nightstand",2860,685);
  casework("primary-wardrobe","wardrobe",3835,1470,1820,520,2240,"#b3a38d",90);
  model("primary-reading-chair","ivory-barrel-chair",715,2790,135,{width:695,depth:690});
  model("guest-bed","oak-platform-bed",9740,1320,0,{width:1450,depth:2050});
  model("guest-nightstand","oak-nightstand",10800,665);
  casework("guest-wardrobe","wardrobe",11430,1840,1700,540,2200,"#b3a38d",90);
  casework("guest-desk","table",7720,1390,1000,530,740,"#a58d6e",90);
  model("guest-desk-chair","cane-lounge-chair",8300,1390,90,{width:435,depth:435});

  model("walk-in-shower","frameless-corner-shower",6650,730,0,{width:990,depth:980});
  model("oak-bath-vanity","floating-oak-vanity",4850,1050,90,{width:1040,depth:515});
  model("bath-toilet","rimless-close-coupled-toilet",6850,2360,270,{width:400,depth:670});
  model("bath-towel-rail","heated-towel-ladder",4750,2590,90);

  model("lounge-rug","washed-rug",2540,7300,0,{width:3100,depth:2500});
  model("lounge-sofa","linen-sofa",2330,5830,0,{width:2620,depth:845});
  casework("lounge-coffee-table","table",2450,7080,1210,575,400,"#7c5d43");
  model("lounge-chair-window","ivory-barrel-chair",440,7000,290,{width:720,depth:725});
  model("lounge-chair-garden","ivory-barrel-chair",850,8050,220,{width:720,depth:725});
  casework("lounge-media-unit","wardrobe",2500,8590,2140,430,570,"#c7b697");
  model("lounge-plant","pothos-plant",4550,8330);
  casework("kitchen-north-counter","kitchen",10225,5465,1640,620,915,"#5c695b");
  model("kitchen-sink","farmhouse-sink-cabinet",8955,5465,180,{width:900,depth:620});
  model("kitchen-fridge","french-door-fridge",11370,5505,0,{width:650,depth:705});
  casework("kitchen-west-upper","kitchen",6195,6135,830,620,915,"#5c695b",90);
  casework("kitchen-west-lower","kitchen",6195,7760,820,620,915,"#5c695b",90);
  model("kitchen-hob","induction-range",6195,6950,90,{width:800,depth:620});
  casework("dining-table","table",8980,7915,1590,850,740,"#8f6b4c");
  for (const dx of [-520,520]) for (const dy of [-740,740]) {
    model(`dining-chair-${dx}-${dy}`,"cane-lounge-chair",8980+dx,7915+dy,dy>0?180:0,{width:450,depth:465});
  }

  function column(id: string, x: number, y: number, width: number, round: boolean, color = "#887562") {
    objects.push({ ...common,id,name:id.replaceAll("-"," "),type:"column",layerId:"walls",
      x,y,width,depth:width,height:H,rotation:0,material:"concrete",columnShape:round?"round":"square",
      columnFinish:{materialId:id,materialType:"paint",textureAssetId:null,colorTint:color,scaleX:1,scaleY:1,roughness:0.9},
    } satisfies StructureObject);
  }
  column("porch-column-north",-1530,3480,270,true);
  column("porch-column-south",-1530,4930,270,true);
  column("lounge-bay-jamb-north",120,5280,230,true);
  column("lounge-bay-jamb-south",120,8750,230,true);

  const roofOutline = shell.flatMap(w=>getWallArcPoints(w).slice(0,-1));
  const roof = createExteriorObject("roof",roofOutline,floorId);
  if (roof.type !== "roof") throw new Error("roof");
  objects.push({ ...roof,id:"main-roof",name:"Curved flat roof",roofStyle:"flat-concrete",finish:"concrete",
    height:180,elevationMm:H,autoElevation:false,overhangMm:0,pitchDeg:0,color:"#6d6b5b",edgeColor:"#625d46" });
  const canopy = createExteriorObject("roof",rect(-1780,3310,0,5110),floorId);
  if (canopy.type !== "roof") throw new Error("roof");
  objects.push({ ...canopy,id:"entrance-canopy",name:"Entry canopy",roofStyle:"flat-concrete",finish:"concrete",
    height:140,elevationMm:H,autoElevation:false,overhangMm:0,pitchDeg:0,color:"#9a876f",edgeColor:"#6e6251" });
  for (const [id, pts] of [["entry-porch",rect(-1780,3310,0,5110)],["east-patio",rect(W,6050,14250,8750)]] as const) {
    const terrace = createExteriorObject("terrace",pts,floorId);
    if (terrace.type !== "terrace") throw new Error("terrace");
    objects.push({ ...terrace,id,name:id.replaceAll("-"," "),surfaceType:"terrace",height:145,color:"#a89780",railingEdges:[false,false,false,false] });
  }
  model("patio-planter","pothos-plant",13750,8280,0,{width:680,depth:680,height:920});
  model("patio-chair","ivory-barrel-chair",13450,6840,90,{width:690,depth:680});

  function light(id: string, variant: ElectricalVariant, x: number, y: number) {
    const spec = getElectricalCatalogItem(variant);
    if (!spec) throw new Error(`Missing light ${variant}`);
    objects.push({ ...common,id,name:id.replaceAll("-"," "),type:spec.tool,variant,x,y,rotation:0,layerId:"electrical",
      width:spec.width,depth:spec.depth,height:spec.height,elevationMm:H,color:spec.color } satisfies ElectricalObject);
  }
  light("primary-ceiling-light","recessed-light",2040,1770);
  light("guest-ceiling-light","recessed-light",9730,1780);
  light("bath-ceiling-light","recessed-light",5740,1725);
  light("hall-light-west","recessed-light",2450,4250);
  light("hall-light-east","recessed-light",8750,4250);
  light("living-pendant","pendant-light",2500,7150);
  light("living-window-light","recessed-light",850,7350);
  light("dining-pendant","pendant-light",8980,7915);
  light("kitchen-task-light","recessed-light",9770,6210);

  function dimension(id: string,a:Point2D,b:Point2D,offsetMm:number) {
    objects.push({...createMeasurementDimension("aligned-dimension",a,b),id,floorId,name:id.replaceAll("-"," "),offsetMm,color:"#374b54"});
  }
  dimension("overall-centerline-width",P(0,0),P(W,0),-1100);
  dimension("overall-centerline-depth",P(W,0),P(W,D),-2860);
  dimension("hall-clear-width",P(10000,3512.5),P(10000,4987.5),220);
  dimension("primary-clear-width",P(100,2610),P(4137.5,2610),480);
  dimension("guest-clear-width",P(7362.5,2200),P(11700,2200),630);
  const livingBoundary = loops.find(({innerPolygon}) => isPointInsidePolygon(P(2600,7000), innerPolygon))!.innerPolygon;
  const acrossLiving = livingBoundary.flatMap((p, i) => {
    const q = livingBoundary[(i + 1) % livingBoundary.length];
    return (p.y > 8700) !== (q.y > 8700)
      ? [p.x + (q.x - p.x) * (8700 - p.y) / (q.y - p.y)] : [];
  });
  dimension("living-clear-width",P(Math.min(...acrossLiving),8700),P(Math.max(...acrossLiving),8700),750);
  dimension("kitchen-clear-width",P(5862.5,5860),P(11700,5860),390);
  return plan;
}
