import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

// Use the real ESM Three.js geometry engine; its current release no longer runs inside Jest's CJS runtime.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const cache=path.join(root,"node_modules/.cache");fs.mkdirSync(cache,{recursive:true});
const temp=fs.mkdtempSync(path.join(cache,"exterior-geometry-"));
const compiled=new Map();
function compile(relative) {
  if(compiled.has(relative)) return compiled.get(relative);
  const output=path.join(temp,`${compiled.size}.mjs`);compiled.set(relative,output);
  let source=ts.transpileModule(fs.readFileSync(path.join(root,relative),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  source=source.replace(/from ["']([^"']+)["']/g,(match,specifier)=>{
    if(!specifier.startsWith("@/") && !specifier.startsWith(".")) return match;
    const dependency=(specifier.startsWith("@/")?specifier.slice(2):path.join(path.dirname(relative),specifier))+".ts";
    return `from ${JSON.stringify(pathToFileURL(compile(dependency)).href)}`;
  });
  fs.writeFileSync(output,source);return output;
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} should equal ${b}`);
try {
  const {createExteriorObject}=await import(pathToFileURL(compile("lib/geometry/exteriorFactory.ts")).href);
  const {exteriorBoxPoints}=await import(pathToFileURL(compile("lib/geometry/exterior.ts")).href);
  const {polygonAreaMm2}=await import(pathToFileURL(compile("lib/geometry/math.ts")).href);
  const {roofSurfaceFacets,roofProfile,createRoofSurfaceGeometry,createRoofEdgeGeometry,pergolaSlats}=await import(pathToFileURL(compile("lib/3d/roofGeometry.ts")).href);
  const roof={...createExteriorObject("roof",exteriorBoxPoints({x:0,y:0},{x:6000,y:4000}),"ground"),pitchDeg:45,overhangMm:0};
  const area=(object)=>roofSurfaceFacets(object).reduce((sum,t)=>sum+polygonAreaMm2(t),0);
  close(area(roof),24e6);
  close(Math.max(...roofSurfaceFacets(roof).flat().map((p)=>p.height)),2000);
  close(roofProfile({...roof,roofStyle:"gable"}).heightAt({x:-3000,y:0}),2000);
  close(area({...roof,roofStyle:"gable"}),24e6);
  close(roofProfile({...roof,roofStyle:"shed"}).heightAt({x:0,y:2000}),4000);
  const expanded={...roof,overhangMm:300};
  close(polygonAreaMm2(roofProfile(expanded).perimeter),6600*4600);
  for(const roofStyle of ["hip","gable","shed","flat-concrete","timber-deck","metal-sheet"]) {
    const object={...expanded,roofStyle};
    for(const geometry of [createRoofSurfaceGeometry(object),createRoofEdgeGeometry(object)]) {
      assert.ok(geometry.getAttribute("position").count>0);
      assert.ok([...geometry.getAttribute("position").array].every(Number.isFinite));geometry.dispose();
    }
  }
  for(const roofStyle of ["flat-concrete","timber-deck","pergola"]) assert.ok(roofSurfaceFacets({...roof,roofStyle}).flat().every((p)=>p.height===0));
  const {buildHouse,houseDefaults}=await import(pathToFileURL(compile("lib/house/houseBuilder.ts")).href);
  const {roofLocalCutout,exteriorLocalOutline}=await import(pathToFileURL(compile("lib/geometry/exterior.ts")).href);
  const houseRoof=buildHouse(houseDefaults("farmhouse")).objects.find(o=>o.id==="house-main-gable");
  assert.equal(houseRoof.ridgeAxis,"x");
  assert.equal(houseRoof.cutout.length,4);
  close(area(houseRoof), polygonAreaMm2(exteriorLocalOutline(houseRoof))-polygonAreaMm2(roofLocalCutout(houseRoof)));
  const deep=roofProfile({...houseRoof,width:3000,depth:9000});
  assert.ok(deep.heightAt({x:0,y:0})>deep.heightAt({x:0,y:3000}));
  const triangle={...createExteriorObject("roof",[{x:0,y:0},{x:6000,y:0},{x:3000,y:4000}],"ground"),overhangMm:0};
  close(area(triangle),12e6);
  const concave={...createExteriorObject("roof",[{x:0,y:0},{x:6000,y:0},{x:6000,y:2000},{x:2000,y:2000},{x:2000,y:5000},{x:0,y:5000}],"ground"),overhangMm:0};
  close(area(concave),18e6);
  for(const face of roofSurfaceFacets(concave)) {
    const center={x:face.reduce((s,p)=>s+p.x,0)/3,y:face.reduce((s,p)=>s+p.y,0)/3};
    assert.ok(center.x>=-3000 && center.x<=3000 && center.y>=-2500 && center.y<=2500);
    assert.ok(center.y<=-500 || center.x<=-1000, "Concave roof must not bridge the missing corner");
    assert.ok(face.every((p)=>Number.isFinite(p.height) && p.height>=0));
  }
  const slats=pergolaSlats({...concave,roofStyle:"pergola"});assert.ok(slats.length>10);
  // In this centered L outline, the upper leg occupies only the leftmost 2 metres.
  for(const [a,b] of slats) if(a.y > -500) assert.ok(b.x<=-1000.001+0.01);
  console.log("Exterior geometry passed: exact hip/gable ridges, shed slope, overhang, six roof meshes, flat styles, triangular and concave outlines, and clipped pergola slats.");
} finally { fs.rmSync(temp,{recursive:true,force:true}); }
