import { getElectricalCatalogItem } from "@/lib/electrical/catalog";
import { snapElectricalPoint } from "@/lib/electrical/planning";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { computeOpeningWorldPose, syncWallGeometryFields, wallGeometryFromEndpoints } from "@/lib/geometry/wall";
import type { ElectricalObject, ElectricalVariant, FurnitureObject, OpeningObject, RoomObject, WallObject } from "@/types/objects";
import { createBlankProject } from "./sampleProject";

export const NAVY_BALCONY_STARTER_NAME = "Navy Balcony Apartment";

type Pixel = readonly [number, number];
const SCALE = 40; // Estimated mm per reference pixel; no scale was supplied.
const HEIGHT = 2700;
const xy = ([x, y]: Pixel) => ({ x: (x - 300) * SCALE, y: (y - 230) * SCALE });
const rect = (x1: number, y1: number, x2: number, y2: number): Pixel[] =>
  [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
const oak = "laminate-floor-02";
const tile = "floor-tiles-02";
const navy = "#293e59";
const cream = "#c6c6bb";

export function createNavyBalconyApartment() {
  const project = createBlankProject(NAVY_BALCONY_STARTER_NAME);
  project.settings.showWallDimensions = false;
  const floorId = project.activeFloorId;
  project.floors[0] = { ...project.floors[0], name: "Apartment", defaultCeilingHeightMm: HEIGHT, slabInsetMm: 0, autoWallLoopFloors: false };
  const walls: WallObject[] = [];
  const { objects } = project;

  function wall(id: string, start: Pixel, end: Pixel, outer = false, color = outer ? navy : cream) {
    const name = id.replaceAll("-", " ");
    const result: WallObject = syncWallGeometryFields({
      ...wallGeometryFromEndpoints(xy(start), xy(end)), id, name, floorId, type: "wall",
      layerId: "walls", visible: true, locked: false, elevationMm: 0, height: HEIGHT,
      depth: outer ? 200 : 125, material: "concrete", color,
      wallMaterial: { materialId: id, materialType: "paint", textureAssetId: null, colorTint: color, scaleX: 1, scaleY: 1, roughness: 0.9 },
    });
    walls.push(result);
    objects.push(result);
    return result;
  }

  function opening(id: string, host: WallObject, center: Pixel, lengthPx: number, type: OpeningObject["type"], swing: OpeningObject["doorSwing"] = "left-in") {
    const pos = xy(center);
    const rad = (host.rotation * Math.PI) / 180;
    const offset = (pos.x - host.x) * Math.cos(rad) + (pos.y - host.y) * Math.sin(rad);
    const width = lengthPx * SCALE;
    const pose = computeOpeningWorldPose(host, offset, width);
    const window = type === "window";
    const sillHeight = window ? 780 : 0;
    objects.push({
      id, name: id.replaceAll("-", " "), hostWallId: host.id, floorId, type,
      x: pose.x, y: pose.y, width, depth: host.depth, height: window ? 1550 : 2130,
      elevationMm: sillHeight, rotation: pose.rotation, offsetFromWallCenter: pose.clampedOffset,
      layerId: "openings", visible: true, locked: false, sillHeight, doorSwing: swing,
      styleId: window ? "window-twin-casement" : type === "sliding-door" ? "door-sliding-black-frame" : type === "door" ? "door-wooden-model" : undefined,
    } satisfies OpeningObject);
  }

  // Trace wall centerlines from the picture. All doors and windows have real wall hosts.
  const outline: Pixel[] = [[38,25],[537,25],[537,272],[543,272],[543,435],[30,435],[30,324],[34,324],[34,161],[38,161]];
  const shell = outline.map((point,i) => wall(`shell-${i+1}`,point,outline[(i+1)%outline.length],true));
  const o = opening;
  const w = wall;
  for (const [i,x,span] of [[1,102,23],[2,245,25],[3,349,24],[4,426,24]]) o(`north-window-${i}`,shell[0],[x,25],span,"window");
  o("east-bath-window",shell[1],[537,93],24,"window");
  o("east-entry-door",shell[3],[543,290],27,"door","right-out");
  o("utility-bottom-window",shell[4],[501,435],24,"window");
  o("living-balcony-slider",shell[4],[244,435],71,"sliding-door");
  o("dining-balcony-slider",shell[4],[392,435],48,"sliding-door");
  o("south-west-bedroom-window",shell[4],[88,435],24,"window");
  o("south-west-side-window",shell[5],[30,376],22,"window");
  o("west-side-bedroom-window",shell[7],[34,217],21,"window");
  o("north-west-side-window",shell[9],[38,81],20,"window");

  w("north-west-bath-divider",[149,25],[149,126],false,navy);
  w("north-middle-bath-divider",[195,25],[195,126],false,navy);
  w("north-middle-suite-divider",[317,25],[317,126],false,navy);
  w("main-suite-east",[459,25],[459,160],false,navy);
  w("main-suite-east-lower",[459,160],[459,215],false,navy);
  o("north-west-bedroom-door",w("north-west-bedroom-south",[38,126],[149,126],false,navy),[133,126],21,"door","right-in");
  o("north-bath-door",w("north-bath-south",[149,126],[195,126],false,navy),[168,126],19,"door");
  o("north-middle-bedroom-door",w("north-middle-bedroom-south",[195,126],[317,126],false,navy),[208,126],21,"door");
  o("main-suite-door",w("main-suite-south",[317,160],[459,160],false,navy),[327,160],20,"door","right-in");
  o("suite-bath-door",w("suite-bath-south",[459,129],[537,129],false,navy),[505,129],22,"door","right-in");
  o("suite-closet-door",w("suite-closet-south",[459,215],[537,215],false,navy),[473,215],20,"door");
  w("suite-corridor-return",[317,126],[317,160],false,navy);
  w("northwest-closet-divider",[89,126],[89,161],false,navy);
  w("northwest-closet-east",[114,126],[114,161],false,navy);
  o("west-bedroom-door",w("west-bedroom-north",[38,161],[147,161],false,navy),[133,161],21,"door","right-in");
  w("west-bedroom-east",[147,161],[147,277],false,navy);
  o("west-wardrobe-door",w("west-bedroom-south",[34,277],[148,277],false,navy),[61,277],20,"door","right-in");
  w("south-closet-divider",[89,277],[89,322],false,navy);
  w("south-closet-east",[147,277],[147,322],false,navy);
  o("southwest-bedroom-door",w("southwest-bedroom-north",[34,322],[147,322],false,navy),[123,322],21,"door");
  w("southwest-bedroom-east",[147,322],[147,435],false,navy);
  o("hall-bath-door",w("hall-bath-north",[147,161],[224,161],false,navy),[165,161],20,"door");
  w("hall-bath-east",[224,161],[224,205],false,navy);
  w("hall-bath-south",[224,205],[147,205],false,navy);
  o("pantry-door",w("pantry-west",[260,160],[260,204],false,navy),[260,181],21,"door","right-in");
  w("pantry-north",[260,160],[317,160],false,navy);
  w("pantry-east",[317,160],[317,204],false,navy);
  w("pantry-south",[317,204],[260,204],false,navy);
  o("entry-hall-opening",w("lounge-entry-divider",[459,215],[461,338],false,navy),[460,300],29,"opening");
  o("utility-inner-door",w("utility-west",[461,338],[461,435],false,navy),[461,357],21,"door");
  w("utility-entry-divider",[461,338],[543,338],false,navy);
  const surface = (id: string, name: string, plan: Pixel[], roomCategory: RoomObject["roomCategory"], texture = oak) => {
    const points = plan.map(xy);
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    objects.push({
      id, name, x, y, width: Math.max(...xs)-Math.min(...xs), depth: Math.max(...ys)-Math.min(...ys),
      elevationMm: 0, height: HEIGHT, rotation: 0, type: "room", floorId, visible: true, locked: false, layerId: "room-labels",
      roomCategory, polygonPoints: points.map((p) => ({ x:p.x-x, y:p.y-y })), floorSurfaceEnabled: true,
      floorMaterial: texture === tile ? "tile" : "wood", floorTextureId: texture,
      fillColor: texture === tile ? "#727775" : "#c8b798", showArea: false,
    } satisfies RoomObject);
  };
  surface("bedroom-1","Bedroom 1 · Northwest",rect(38,25,149,126),"bedroom");
  surface("bedroom-2","Bedroom 2 · North",rect(195,25,317,126),"bedroom");
  surface("bedroom-3","Bedroom 3 · Main suite",[[317,25],[459,25],[459,129],[537,129],[537,215],[459,215],[459,160],[317,160]],"bedroom");
  surface("bedroom-4","Bedroom 4 · West",rect(34,161,147,277),"bedroom");
  surface("bedroom-5","Bedroom 5 · Southwest",[[34,322],[147,322],[147,435],[30,435],[30,324],[34,324]],"bedroom");
  surface("north-bath","North bathroom",rect(149,25,195,126),"bathroom",tile);
  surface("suite-bath","Suite bathroom",rect(459,25,537,129),"bathroom",tile);
  surface("hall-bath","Hall bathroom",rect(147,161,224,205),"bathroom",tile);
  surface("north-closets","North wardrobes",rect(38,126,114,161),"custom");
  surface("west-closets","West wardrobes",rect(34,277,147,322),"custom");
  surface("pantry","Kitchen pantry",rect(260,160,317,204),"custom");
  surface("entry","East entrance",[[459,215],[537,215],[537,272],[543,272],[543,338],[461,338]],"hall");
  surface("utility","Tiled utility room",rect(461,338,543,435),"custom",tile);
  surface("day-space","Living, kitchen and dining",[[114,126],[317,126],[317,157],[260,160],[260,204],[317,204],[317,160],[459,160],[459,215],[461,338],[461,435],[147,435],[147,205],[224,205],[224,161],[114,161]],"living");
  const balcony = createExteriorObject("terrace",rect(146,435,463,507).map(xy),floorId);
  if (balcony.type !== "terrace") throw new Error("Expected a terrace");
  objects.push({ ...balcony,id:"south-balcony",name:"South balcony",height:140,surfaceType:"terrace",
    color:"#a5aeb8",railingStyle:"glass",railingColor:"#5f6970",
    railingEdges:[false,true,true,true] });
  const model = (id: string, assetId: string, x: number, y: number, rotation = 0, options: Partial<FurnitureObject> = {}) => {
    const asset = getFurnitureAssetById(assetId);
    if (!asset) throw new Error(`Missing apartment asset ${assetId}`);
    objects.push({ ...createFurnitureFromLibrary(asset,xy([x,y]).x,xy([x,y]).y), id, floorId, rotation, ...options });
  };
  const piece = (id: string, type: FurnitureObject["type"], x: number, y: number, width: number, depth: number, height: number, color: string, rotation = 0, shape: FurnitureObject["shape"] = "rectangle", elevationMm=0) => {
    objects.push({ id,name:id.replaceAll("-"," "),floorId,type,...xy([x,y]),width,depth,height,rotation,elevationMm,shape,color,
      layerId:"furniture",visible:true,locked:false,material:type === "sofa" ? "fabric" : "wood" } satisfies FurnitureObject);
  };
  // A furniture symbol has its back on plan -Y at zero rotation.
  const fromTo = (dx:number,dy:number) => (Math.atan2(-dx,dy)*180/Math.PI+360)%360;
  const beds: [number,number,number,number,number][] = [[1,57,64,0,1010],[2,228,51,270,1000],[3,387,63,0,1810],[4,84,198,0,1610],[5,70,340,270,1030]];
  for (const [i,x,y,rotation,width] of beds) {
    model(`bed-${i}`,"oak-platform-bed",x,y,rotation,{width,depth:2100,height:940});
  }
  for (const [i,x,y] of [[1,80,42],[2,208,69],[3,353,41],[4,421,41],[5,55,174],[6,114,174],[7,45,360]]) {
    model(`nightstand-${i}`,"oak-nightstand",x,y,180,{width:400,depth:382});
  }
  for (const [i,x,y,r] of [[1,132,47,0],[2,278,115,180],[3,132,263,180],[4,53,415,180]]) {
    piece(`writing-desk-${i}`,"table",x,y,950,435,760,"#d1c9b8",r);
    model(`desk-chair-${i}`,"cane-lounge-chair",x,y+(r===180?-12:12),r===180?0:180,{width:420,depth:425,height:740});
  }
  for (const [i,x,y] of [[1,62,139],[2,107,139],[3,55,295],[4,124,305],[5,509,178]]) {
    piece(`wardrobe-${i}`,"wardrobe",x,y,1250,440,2240,"#d6d0c3");
  }
  model("living-rug","washed-rug",247,340,0,{width:3760,depth:4380});
  model("living-back-sofa","linen-sofa",248,296,0,{width:2930,depth:850,height:780});
  model("living-return-sofa","linen-sofa",277,339,90,{width:2440,depth:850,height:780});
  piece("living-coffee-table","table",247,336,1450,760,420,"#725135",90);
  model("living-armchair","ivory-barrel-chair",247,379,180,{width:785,depth:760});
  model("reading-chair","ivory-barrel-chair",170,234,45,{width:775,depth:747});
  model("suite-chair","ivory-barrel-chair",436,147,135,{width:760,depth:720});
  piece("living-media-unit","wardrobe",154,346,1580,345,540,"#c9c0ac",90);

  // Separate worktop modules meet edge-to-edge. The fixture module owns its sink and cabinet.
  piece("kitchen-back-counter","kitchen",345,172,2080,650,915,"#645b51");
  model("kitchen-range","induction-range",382,172,180,{width:860,depth:650,height:915});
  piece("kitchen-back-return","kitchen",416,172,1860,650,915,"#645b51");
  piece("kitchen-corner-counter","kitchen",447.625,172,670,650,915,"#645b51");
  piece("kitchen-east-return","kitchen",448,219,3080,650,915,"#645b51",90);
  model("kitchen-fridge","french-door-fridge",450,267,270,{width:760,depth:690,height:1760});
  piece("kitchen-island","kitchen",350,251,1690,785,925,"#8d8173",42);
  for (const [i,x,y] of [[1,365,267],[2,376,257]]) model(`kitchen-stool-${i}`,"cane-lounge-chair",x,y,fromTo(350-x,251-y),{width:465,depth:455,height:835});
  piece("dining-table","table",390,381,2720,1000,760,"#343331",90);
  const chair = (id:string,x:number,y:number,tx:number,ty:number) => model(id,"cane-lounge-chair",x,y,fromTo(tx-x,ty-y),{width:445,depth:465,height:785});
  for (const [i,y] of [351,365,379,393,407].entries()) {
    chair(`dining-west-${i}`,372,y,390,y);
    chair(`dining-east-${i}`,408,y,390,y);
  }
  piece("balcony-table","table",323,467,2140,990,735,"#a0774e");
  for (const [i,x] of [306,323,340].entries()) {
    chair(`balcony-north-${i}`,x,450,x,467);
    chair(`balcony-south-${i}`,x,484,x,467);
  }
  model("balcony-west-chair","ivory-barrel-chair",176,457,135,{width:620,depth:595});
  model("balcony-east-chair","ivory-barrel-chair",435,459,225,{width:620,depth:595});
  for (const [i,x,y] of [[1,333,54],[2,159,386],[3,324,418],[4,449,421],[5,153,465],[6,456,478]]) {
    model(`potted-greenery-${i}`,"pothos-plant",x,y,0,{width:540,depth:540,height:770});
  }

  for (const [tag,x,y,rot] of [["north",173,49,0],["suite",479,49,0],["hall",213,185,90]] as const) {
    model(`${tag}-bath-tub`,"freestanding-soaking-tub",x,y,rot,{width:1450,depth:685});
  }
  for (const [tag,tx,ty,tr,vx,vy,vr] of [["north",181,84,270,169,117,0],["suite",511,43,180,524,108,270],["hall",158,181,90,173,195,0]] as const) {
    model(`${tag}-toilet`,"rimless-close-coupled-toilet",tx,ty,tr);
    model(`${tag}-vanity`,"floating-oak-vanity",vx,vy,vr,{width:785,depth:430});
  }
  model("utility-sink","farmhouse-sink-cabinet",529,391,270,{width:820,depth:560,height:1020});
  piece("utility-lower-counter","kitchen",529,416,1180,560,905,"#777d80",90);
  piece("utility-upper-counter","kitchen",529,369,920,560,905,"#777d80",90);
  piece("entry-console","wardrobe",531,253,1240,390,765,"#c5c2b9",90);
  function electrical(id: string, variant: ElectricalVariant, p: Pixel, links?: string[]) {
    const spec = getElectricalCatalogItem(variant);
    if (!spec) throw new Error(`Missing electrical item ${variant}`);
    const point = xy(p);
    const mount = spec.mount === "wall" ? snapElectricalPoint(point,walls,0.035) : undefined;
    objects.push({
      id,name:id.replaceAll("-"," "),type:spec.tool,variant,floorId,layerId:"electrical",visible:true,locked:false,
      x:mount?.x ?? point.x,y:mount?.y ?? point.y,rotation:mount?.rotation ?? 0,
      width:spec.width,depth:spec.depth,height:spec.height,color:spec.color,
      elevationMm:spec.mount === "ceiling" ? HEIGHT : spec.elevationMm,linkedLightIds:links,
    } satisfies ElectricalObject);
  }
  const groups: Array<[string,Pixel,ElectricalVariant,Pixel]> = [
    ["northwest-bed",[144,123],"ceiling-light",[92,75]],["north-bed",[217,123],"ceiling-light",[255,75]],
    ["suite",[342,155],"ceiling-light",[385,102]],["west-bed",[144,172],"ceiling-light",[90,218]],
    ["southwest-bed",[143,342],"ceiling-light",[89,379]],["north-bath",[189,122],"recessed-light",[171,86]],
    ["suite-bath",[518,126],"recessed-light",[498,97]],["hall-bath",[181,164],"recessed-light",[188,181]],
    ["living",[150,244],"ceiling-light",[243,327]],["dining",[459,325],"pendant-light",[390,381]],
    ["kitchen",[320,201],"linear-light",[377,200]],["utility",[466,370],"recessed-light",[500,389]],
    ["entry",[533,277],"ceiling-light",[498,290]],
  ];
  for (const [name,sw,variant,at] of groups) {
    electrical(`${name}-fixture`,variant,at);
    electrical(`${name}-switch`,"single-switch",sw,[`${name}-fixture`]);
  }
  electrical("living-smoke-alarm","smoke-alarm",[301,290]);
  electrical("hall-smoke-alarm","smoke-alarm",[231,143]);
  electrical("dining-outlet","duplex-outlet",[458,395]);
  electrical("kitchen-outlet","duplex-outlet",[355,164]);
  electrical("utility-outlet","gfci-outlet",[539,395]);
  electrical("balcony-outlet","weatherproof-outlet",[339,438]);
  return project;
}
