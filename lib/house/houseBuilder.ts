import { z } from "zod";
import type { OpeningObject, Point2D, RoofObject, RoomObject, StructureObject, TerraceObject, WallObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { wallGeometryFromEndpoints, computeOpeningWorldPose } from "@/lib/geometry/wall";
import { exteriorBoxPoints } from "@/lib/geometry/exterior";
import { createExteriorObject } from "@/lib/geometry/exteriorFactory";
import { createFurnitureFromLibrary, getFurnitureAssetById } from "@/lib/furniture/library";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";

export const HOUSE_STYLES = ["farmhouse", "modern"] as const;
export type HouseStyle = (typeof HOUSE_STYLES)[number];

const HouseOptionsSchema = z.object({
  style: z.enum(HOUSE_STYLES), widthM: z.number().min(11).max(26), depthM: z.number().min(8).max(17),
  storeyM: z.number().min(2.6).max(3.6), pitchDeg: z.number().min(0).max(45),
  projectionM: z.number().min(1.4).max(3.4),
  projection: z.boolean(), detail: z.boolean(), landscaping: z.boolean(),
}).superRefine((v, ctx) => {
  const [min, max] = v.style === "farmhouse" ? [25, 45] : [0, 14];
  if (v.pitchDeg < min || v.pitchDeg > max) ctx.addIssue({
    code: "custom", path: ["pitchDeg"], message: `Roof pitch for this style must be between ${min}° and ${max}°.`,
  });
});
export type HouseOptions = z.input<typeof HouseOptionsSchema>;

export function houseDefaults(style: HouseStyle): HouseOptions {
  return style === "farmhouse"
    ? { style, widthM: 17.2, depthM: 9.1, storeyM: 2.85, pitchDeg: 35, projectionM: 2.25, projection: true, detail: true, landscaping: true }
    : { style, widthM: 13.1, depthM: 8.8, storeyM: 2.95, pitchDeg: 5, projectionM: 1.9, projection: true, detail: true, landscaping: true };
}

type Bounds = [x0: number, y0: number, x1: number, y1: number];
const p = (x: number, y: number): Point2D => ({x,y});
const mm = (m: number) => Math.round(m * 1000);
const WARM_WHITE = "#F5F1E7";
const GRAPHITE = "#333638";
const PORCH_WHITE = "#EEEAE1";

export function buildHouse(input: HouseOptions) {
  const config = HouseOptionsSchema.parse(input);
  const { style, pitchDeg, landscaping } = config;
  const farm = style === "farmhouse";
  const w = mm(config.widthM), d = mm(config.depthM), h = mm(config.storeyM);
  const porchDepth = mm(config.projectionM);
  const datum = farm ? 420 : 150;
  const project = createBlankProject(farm ? "Country Porch Farmhouse" : "Stone & Glass Modern");
  const ground = project.floors[0];
  Object.assign(ground, { elevationMm: datum, floorToFloorHeightMm: h, defaultCeilingHeightMm: h-160, slabThicknessMm: datum });
  const upper: ProjectFloor = {
    ...ground, id: "floor-upper", name: farm ? "Loft" : "Upper Floor", parentFloorId: ground.id,
    elevationMm: datum + h, floorToFloorHeightMm: farm ? 2450 : h,
    defaultCeilingHeightMm: farm ? 850 : h-160, slabThicknessMm: 200,
  };
  project.floors.push(upper);
  const objects = project.objects;
  const base = (id: string, name: string, level: ProjectFloor, box: Bounds, height: number, elevationMm = 0) => {
    const [x0,y0,x1,y1]=box;
    return {
      id: `house-${id}`, name, floorId: level.id, x: (x0+x1)/2, y: (y0+y1)/2,
      width: x1-x0, depth: y1-y0, height, elevationMm, rotation: 0, layerId: "walls",
      locked: false, visible: true,
    };
  };
  const siding = farm ? "wood-white-board-and-batten" : null;
  function wall(
    id: string, name: string, level: ProjectFloor, a: Point2D, b: Point2D,
    height: number, tint = WARM_WHITE, texture: string | null = siding, elevationMm = 0,
  ): WallObject {
    const object: WallObject = {
      ...base(id,name,level,[0,0,1,200],height,elevationMm), ...wallGeometryFromEndpoints(a,b),
      type:"wall", depth: 200, material: "concrete",
      wallMaterial: {
        materialId: `house-${id}-finish`, textureAssetId: texture, materialType: texture ? "other" : "paint",
        scaleX: texture === siding ? .96 : 1.8, scaleY: 2.5, roughness: .89, colorTint: tint,
      },
    };
    objects.push(object);
    return object;
  }
  function opening(
    id: string, name: string, type: OpeningObject["type"], host: WallObject,
    width: number, height: number, sill: number, styleId: string, offset = 0,
  ) {
    const pose=computeOpeningWorldPose(host,offset,width);
    objects.push({
      ...base(id,name,project.floors.find(f=>f.id===host.floorId)!,[0,0,width,host.depth],height,sill),
      x:pose.x,y:pose.y,rotation:pose.rotation,layerId:"openings",type,hostWallId:host.id,
      offsetFromWallCenter:pose.clampedOffset,sillHeight:sill,doorSwing:"left-in",styleId,
    });
  }
  const window = (id: string, host: WallObject, width: number, height: number, sill: number, offset = 0, single = false) =>
    opening(id,"Black steel glazing","window",host,width,height,sill,single ? "window-steel-single" : "window-steel-gallery",offset);
  function slab(id: string, name: string, level: ProjectFloor, box: Bounds, color: string, opts: Partial<TerraceObject> = {}) {
    const obj=createExteriorObject("terrace",exteriorBoxPoints(p(box[0],box[1]),p(box[2],box[3])),level.id) as TerraceObject;
    objects.push({...obj,id:`house-${id}`,name,color,surfaceType:"terrace",railingStyle:"none",...opts});
  }
  function roof(
    id: string, name: string, level: ProjectFloor, box: Bounds,
    elevation: number, roofStyle: RoofObject["roofStyle"], pitch: number, color: string,
    opts: Partial<RoofObject> = {},
  ) {
    const obj=createExteriorObject("roof",exteriorBoxPoints(p(box[0],box[1]),p(box[2],box[3])),level.id) as RoofObject;
    const result: RoofObject = {
      ...obj,id:`house-${id}`,name,height:180,autoElevation:false,elevationMm:elevation,
      roofStyle,pitchDeg:pitch,overhangMm:0,color,edgeColor:color,finish:roofStyle==="gable"?"tiles":"metal",...opts,
    };
    objects.push(result);
    return result;
  }
  function room(id: string, name: string, level: ProjectFloor, box: Bounds, footprint?: Point2D[]) {
    const obj: RoomObject = {...base(id,name,level,box,level.defaultCeilingHeightMm),type:"room",layerId:"room-labels",
      roomCategory:"custom",floorMaterial:"wood",floorSurfaceEnabled:true,floorTextureId:"diagonal-parquet",
      fillColor:"#D7C9AA",showArea:true};
    obj.polygonPoints = footprint?.map(point=>p(point.x-obj.x,point.y-obj.y));
    objects.push(obj);
  }
  function post(id: string, name: string, level: ProjectFloor, x: number, y: number, width: number, height: number, color: string, elevation = 0, depth = width) {
    const obj: StructureObject = {...base(id,name,level,[x-width/2,y-depth/2,x+width/2,y+depth/2],height,elevation),
      type:"column",columnShape:"square",material:"concrete",fillColor:color};
    objects.push(obj);
  }
  function asset(id: string, assetId: string, x: number,y: number, scale: number, elevation = -datum,rotation = 0) {
    const picked = getFurnitureAssetById(assetId);
    if (!picked) return;
    const obj=createFurnitureFromLibrary(picked,x,y);
    objects.push({...obj,id:`house-${id}`,floorId:ground.id,elevationMm:elevation,rotation,
      width:obj.width*scale,depth:obj.depth*scale,height:obj.height*scale});
  }

  if (farm) {
    const left = Math.round(w*.185), right = w-left, wingSetback=950, wingEave=h-290;
    const outline=[p(0,wingSetback),p(left,wingSetback),p(left,0),p(right,0),p(right,wingSetback),p(w,wingSetback),p(w,d),p(0,d)];
    const frontWalls=outline.map((point,i)=>i===6?null:wall(`farm-wall-${i}`,["Left wing front","Porch return","Main front wall","Porch return","Right wing front","Right wing side","Rear wall","Left wing side"][i],
      ground,point,outline[(i+1)%outline.length],i===2||i===1||i===3?h:wingEave));
    // The central rear stays full-height; the raised roof seats only on its own loft walls.
    wall("farm-back-left","Left wing rear",ground,p(w,d),p(right,d),wingEave);
    wall("farm-back-main","Main rear wall",ground,p(right,d),p(left,d),h);
    wall("farm-back-right","Right wing rear",ground,p(left,d),p(0,d),wingEave);
    opening("farm-entry","Glazed double entry","door",frontWalls[2]!,1580,2180,0,"door-glazed-black-double");
    const delta = Math.round((right-left)*.276);
    window("farm-front-left",frontWalls[2]!,1450,1590,520,-delta);
    window("farm-front-right",frontWalls[2]!,1450,1590,520,delta);
    window("farm-wing-left",frontWalls[0]!,1080,1590,530,0,true);
    window("farm-wing-right",frontWalls[4]!,1080,1590,530,0,true);
    window("farm-side-left",frontWalls[7]!,1500,1400,680);
    window("farm-side-right",frontWalls[5]!,1500,1400,680);
    room("farm-ground","Ground-floor shell",ground,[0,0,w,d],outline);
    room("loft","Open loft shell",upper,[left,0,right,d]);
    const top = 860;
    const loft=[p(left,0),p(right,0),p(right,d),p(left,d)];
    loft.forEach((point,i)=>wall(`loft-wall-${i}`,"Loft knee wall",upper,point,loft[(i+1)%loft.length],top));
    const main = roof("main-gable","Main charcoal gable",upper,[left-360,-420,right+360,d+330],top+150,"gable",pitchDeg,GRAPHITE,{ridgeAxis:"x"});
    const wingPitch=Math.min(24,Math.round(pitchDeg*.56));
    roof("wing-left","Left wing gable",ground,[-330,wingSetback-315,left+450,d+300],wingEave+145,"gable",wingPitch,GRAPHITE,{ridgeAxis:"x"});
    roof("wing-right","Right wing gable",ground,[right-450,wingSetback-315,w+330,d+300],wingEave+145,"gable",wingPitch,GRAPHITE,{ridgeAxis:"x"});
    if (config.detail) {
      const cx=w/2, half=Math.min((right-left)*.19,1550), y0=Math.max(510,Math.min(815,d*.086)), y1=y0+Math.min(d*.146,1540);
      const x0=cx-half, x1=cx+half;
      const riseAt=(y:number)=>main.elevationMm+(y+420)*Math.tan(pitchDeg*Math.PI/180);
      const bottom=riseAt(y0)-160, cap=Math.max(bottom+1490,riseAt(y1)+170);
      const frontDormer=wall("dormer-front","Dormer front",upper,p(x0,y0),p(x1,y0),cap-bottom,WARM_WHITE,siding,bottom);
      wall("dormer-left","Dormer cheek",upper,p(x0,y1),p(x0,y0),cap-bottom,WARM_WHITE,siding,bottom);
      wall("dormer-right","Dormer cheek",upper,p(x1,y0),p(x1,y1),cap-bottom,WARM_WHITE,siding,bottom);
      const backBase=riseAt(y1)-135;
      wall("dormer-back","Dormer back",upper,p(x1,y1),p(x0,y1),cap-backBase,WARM_WHITE,siding,backBase);
      window("dormer-window",frontDormer,Math.min(2180,Math.round(half*1.55)),930,245);
      roof("dormer-cap","Standing-seam dormer roof",upper,[x0-135,y0-150,x1+135,y1+150],cap+105,"shed",9,"#9EA2A6",{edgeColor:PORCH_WHITE,height:105});
      main.cutout = exteriorBoxPoints(p(x0+46,y0+46),p(x1-46,y1-46)).map(pt=>p((pt.x-main.x)/main.width,(pt.y-main.y)/main.depth));
    }
    if (config.projection) {
      const x0=left-280,x1=right+280,far=-porchDepth;
      slab("front-porch","Front porch slab",ground,[x0,far,x1,80],"#CFC0A7",{height:210,floorTextureId:"floor-tiles-02"});
      const pitch=8, low=h-300;
      roof("porch-roof","Standing-seam porch canopy",ground,[x0-460,far-355,x1+460,170],low+165,"shed",pitch,"#9CA1A4",{height:165,edgeColor:PORCH_WHITE});
      for(const [i,ratio] of [0,.23,.40,.60,.77,1].entries()){
        const x=x0+190+(x1-x0-380)*ratio, y=far+170;
        post(`porch-post-${i}`,"Porch column",ground,x,y,240,low+60,PORCH_WHITE);
        post(`porch-base-${i}`,"Porch column plinth",ground,x,y,320,190,PORCH_WHITE);
        post(`porch-cap-${i}`,"Porch column capital",ground,x,y,315,135,PORCH_WHITE,low-55);
      }
      for(let i=0;i<3;i++) slab(`entry-step-${i}`,"Entry step",ground,[w/2-1150-i*80,far-290*(i+1),w/2+1150+i*80,far+70],
        "#BDAF97",{height:145,elevationMm:-105*(i+1)});
    }
  } else {
    // The garage bay, warm entry and stone spine are separate native wall segments.
    const divisions=[0,.44*w,.56*w,.69*w,w].map(Math.round);
    const stone="stone-stacked-slate", timber="wood-warm-slats";
    const front=divisions.slice(0,-1).map((x,i)=>wall(`modern-front-${i}`,["Garage front","Timber entry","Stone spine","Living room front"][i],ground,p(x,0),p(divisions[i+1],0),h,
      [WARM_WHITE,"#F5EADC","#E3E6E7",WARM_WHITE][i],[null,timber,stone,null][i]));
    wall("modern-right","Ground east wall",ground,p(w,0),p(w,d),h,WARM_WHITE,null);
    wall("modern-rear","Ground rear wall",ground,p(w,d),p(0,d),h,WARM_WHITE,null);
    wall("modern-left","Ground west wall",ground,p(0,d),p(0,0),h,WARM_WHITE,null);
    if (config.detail) opening("garage","Sectional garage door","door",front[0],Math.round(divisions[1]*.83),Math.min(2300,h-250),0,"door-sectional-garage");
    else window("front-west-window",front[0],Math.round(divisions[1]*.71),1710,450);
    opening("modern-entry","Glazed entry","door",front[1],Math.min(1420,divisions[2]-divisions[1]-210),2180,0,"door-glazed-black-double");
    window("modern-ground-window",front[3],Math.round((w-divisions[3])*.80),Math.min(2140,h-320),240);
    room("modern-ground-room","Ground-floor shell",ground,[0,0,w,d]);
    const x0=420, x1=w-420, y0=920, y1=d-350;
    const split=divisions[2], stoneEnd=divisions[3];
    const pieces=[
      wall("modern-upper-left","Upper timber façade",upper,p(x0,y0),p(split,y0),h,"#F3DFCB",timber),
      wall("modern-upper-spine","Upper stone spine",upper,p(split,y0),p(stoneEnd,y0),h,"#E3E6E7",stone),
      wall("modern-upper-right","Upper balcony glazing wall",upper,p(stoneEnd,y0),p(x1,y0),h,"#EFE8DA",timber),
    ];
    window("modern-upper-window",pieces[0],Math.round((split-x0)*.79),2190,165);
    if(config.projection) opening("modern-balcony-door","Glazed balcony access","door",pieces[2],Math.round((x1-stoneEnd)*.79),2190,0,"door-glazed-black-double");
    else window("modern-upper-east-glazing",pieces[2],Math.round((x1-stoneEnd)*.79),2000,250);
    wall("modern-upper-east","Upper east wall",upper,p(x1,y0),p(x1,y1),h,WARM_WHITE,null);
    wall("modern-upper-rear","Upper rear wall",upper,p(x1,y1),p(x0,y1),h,WARM_WHITE,null);
    wall("modern-upper-west","Upper west wall",upper,p(x0,y1),p(x0,y0),h,WARM_WHITE,null);
    room("modern-upper-room","Upper-floor shell",upper,[x0,y0,x1,y1]);
    const wingRoofStyle = pitchDeg===0?"flat-concrete":"shed";
    roof("modern-west-roof","Low-slope west roof",upper,[x0-650,y0-1130,split+360,y1+650],h+190,wingRoofStyle,pitchDeg,"#3A4043",{height:190,edgeColor:"#25292C"});
    const rightX1=x1+710;
    roof("modern-east-roof","Raised east canopy",upper,[split-30,y0-1250,rightX1,y1+680],h+535,wingRoofStyle,pitchDeg,"#303639",{height:210,edgeColor:"#23272A"});
    // Clerestory band fills the difference between the two eave levels.
    wall("modern-high-header","Timber soffit band",upper,p(split,y0),p(x1,y0),330,"#E7CDB1",timber,h);
    wall("modern-high-east","East soffit band",upper,p(x1,y0),p(x1,y1),330,"#E7CDB1",timber,h);
    wall("modern-high-rear","Rear soffit band",upper,p(x1,y1),p(split,y1),330,"#E7CDB1",timber,h);
    roof("modern-porch-band","Ground-floor entry canopy",ground,[-400,-635,w+400,1020],h+45,"flat-concrete",0,"#BDBAB1",{height:240,finish:"concrete"});
    if(config.projection) {
      const near=y0-porchDepth, x=split-165;
      slab("modern-balcony","Upper glass balcony",upper,[x,near,rightX1,y0+48],"#C9C5BB",{height:250,surfaceType:"balcony",railingStyle:"glass",railingEdges:[true,true,false,true],railingHeightMm:1050});
      post("modern-balcony-post","Balcony canopy post",upper,rightX1-245,y0-990,150,h+290,"#34393B");
    }
  }
  if (landscaping) {
    const front=farm?(config.projection?-porchDepth:0):-650, entryX=farm?w/2:Math.round(w*.50);
    slab("yard","Site lawn",ground,[-1100,front-4900,w+1100,d+1300],"#81956A",{height:85,elevationMm:-datum-38});
    slab("entry-path","Front approach",ground,[entryX-740,front-4900,entryX+740,front+50],"#BEB4A2",{height:75,elevationMm:-datum+6,floorTextureId:"checkered-pavement-tiles"});
    for(const [i,x] of [680,w-645].entries()) {
      slab(`planting-bed-${i}`,"Front planting bed",ground,[x-580,front-1050,x+580,front-250],"#685341",{height:90,elevationMm:-datum+18,floorTextureId:"farm-soil"});
      asset(`plant-${i}`,"rhyzome-plant",x,front-620,.66,-datum+23,38*i);
    }
    if(!farm&&config.detail) {
      const garageCenter=w*.22, drivewayWidth=w*.42;
      slab("driveway","Garage driveway",ground,[garageCenter-drivewayWidth/2,-5200,garageCenter+drivewayWidth/2,0],"#A6A49E",{height:95,elevationMm:-datum+7});
      asset("driveway-car","european-car",garageCenter,-2670,1,-datum+8,0);
    }
  }
  return ProjectDataSchema.parse(project);
}
