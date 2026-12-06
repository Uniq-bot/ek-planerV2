// Rebuild the original GLBs and plan-card illustrations for the room collection.
import { mkdir, writeFile } from 'node:fs/promises';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();}); }
};
const cream='#e9e2d3', ivory='#f2ede3', oak='#b98756', walnut='#97603a', black='#222526';
let group;
function mesh(g, color, x, y, z, rx=0, ry=0, rz=0) {
  const m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.86}));
  m.position.set(x,y,z);m.rotation.set(rx,ry,rz);group.add(m);return m;
}
function box(x,y,z,w,h,d,c,r=.02,rx=0,ry=0,rz=0) {
  return mesh(r ? new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2,h/2,d/2)) : new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
}
function cylinder(x,y,z,top,base,h,c,n=24) {return mesh(new T.CylinderGeometry(top,base,h,n),c,x,y,z);}
function stem(a,b,r,c,r2=r) {
  const p=new T.Vector3(...a), v=new T.Vector3(...b).sub(p);
  mesh(new T.CylinderGeometry(r2,r,v.length(),8),c,...p.addScaledVector(v,.5).toArray())
    .quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
}
function curvedShell() {
  // Beveled semi-circular upholstered shell, with an opening across the front.
  const shape=new T.Shape();
  shape.absarc(0,0,.355,.12,Math.PI-.12,false);
  shape.absarc(0,0,.263,Math.PI-.12,.12,true);
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{depth:.206,bevelEnabled:true,bevelThickness:.030,bevelSize:.029,bevelSegments:3,curveSegments:26,steps:1});
}
const builders={
  'juniper-library':()=>{
    const frame='#704632', accent='#875940', interior='#563c30', brass='#b58a54';
    const spines=['#d4b47d','#3c5350','#ac664e','#a69b86','#4e3e36','#c7bdaa','#7b7466'];
    for(const x of [-1.263,1.263])box(x,1.11,0,.06,2.22,.39,frame,.008);
    box(0,1.134,-.173,2.49,2.11,.028,interior,0);
    for(const y of [.09,.48,.884,1.28,1.67,2.20])box(0,y,0,2.48,.036,.392,accent,.005);
    for(const x of [-.414,.414])box(x,1.116,.002,.043,2.13,.347,frame,.004);
    for(const x of [-.827,0,.827]) {
      box(x,.283,.191,.76,.333,.027,frame,.012);
      box(x,.284,.207,.725,.298,.011,accent,.008);
      box(x,.442,.221,.096,.012,.017,brass,.004);
    }
    for(let row=0;row<4;row++)for(let bay=0;bay<3;bay++){
      if((row+bay)%4===2)continue;
      const low=[.499,.903,1.299,1.689][row];
      let left=-1.172+bay*.826+((row*3+bay*4)%5)*.026;
      for(let j=0;j<7+(bay%2);j++){
        const k=row*17+bay*11+j, w=.033+(k%4)*.009, h=.137+(k%6)*.024;
        box(left+w/2,low+h/2,.064,w,h,.206+(k%3)*.01,spines[k%spines.length],0);
        if(k%3===0)box(left+w/2,low+h*.74,.175,w*.72,.009,.004,brass,0);
        left+=w+.006;
      }
    }
    for(const [x,y,c] of [[.876,.499,'#c9bca4'],[-.847,.903,'#b77b5c'],[0,1.689,'#889684']]){
      const profile=[[0,0],[.047,0],[.078,.048],[.071,.118],[.035,.153],[.032,.174],[.026,.174],[.026,.145]].map(p=>new T.Vector2(...p));
      mesh(new T.LatheGeometry(profile,18),c,x,y,.045);
    }
  },
  'ember-reading-chair':()=>{
    const dark='#5d3c2d', woven='#a85843', piping='#b76d54', pillow='#d1bda1';
    box(0,.272,0,.749,.155,.748,dark,.035);
    for(const x of [-.302,.302])for(const z of [-.287,.291])box(x,.123,z,.063,.246,.063,dark,.009,0,0,x*.12);
    box(0,.412,.088,.699,.166,.668,woven,.07);
    box(0,.645,-.274,.741,.533,.176,woven,.073,-.13);
    for(const x of [-.37,.37]){
      box(x,.486,.015,.135,.344,.78,woven,.053);
      box(x,.646,.038,.128,.071,.725,piping,.037);
    }
    box(.109,.562,-.147,.345,.272,.099,pillow,.045,-.22,0,-.12);
  },
  'gallery-sofa':()=>{
    const pale='#c9c8c0', gray='#acada6';
    box(0,.235,0,3.04,.28,.96,gray,.065);
    box(0,.391,.03,2.78,.17,.72,pale,.075);
    for(const x of [-.91,0,.91])box(x,.655,-.31,.91,.51,.185,gray,.077,-.115);
    for(const x of [-1.45,1.45]){
      box(x,.458,-.017,.165,.46,.925,pale,.066);
      for(const z of [-.33,.35])box(x*.91,.052,z,.059,.104,.066,black,.006);
    }
    box(-.91,.59,-.116,.52,.27,.129,ivory,.05,-.17,0,.09);
    box(.62,.56,-.093,.56,.27,.121,'#d8d5c9',.049,-.19,0,-.05);
  },
  'ivory-barrel-chair':()=>{
    box(0,.394,.002,.57,.105,.565,ivory,.07);
    mesh(curvedShell(),cream,0,.55,.084,-Math.PI/2);
    for(const x of [-.277,.277]){
      box(x,.267,.201,.097,.534,.107,cream,.039, .067,0,x*.14);
      box(x*.82,.215,-.221,.073,.43,.079,cream,.025,-.12,0,x*.12);
    }
    box(0,.523,-.19,.51,.18,.095,cream,.044,-.16);
  },
  'walnut-plinth-table':()=>{
    box(0,.396,0,1.72,.055,.79,walnut,.022);
    for(const x of [-.50,.50])box(x,.182,.015,.122,.367,.55,'#a56439',.016);
    for(const z of [-.14,.06,.24])box(0,.426,z,1.68,.004,.008,'#ac734a',0);
    box(.41,.445,.06,.405,.031,.255,'#d8cbb8',.006);
    box(.39,.476,.06,.365,.029,.232,'#b6ab9c',.004,0,-.05);
    box(.51,.515,.052,.103,.057,.088,'#bda483',.009);
    const profile=[[0,0],[.064,0],[.092,.036],[.086,.143],[.041,.202],[.043,.226]].map(p=>new T.Vector2(...p));
    mesh(new T.LatheGeometry(profile,28),'#c6a182',-.36,.425,-.03);
    for(let j=0;j<5;j++){
      const side=j%2?1:-1, height=.905+j*.035, x=-.36+side*(.22+.021*j), z=-.02+(j-2)*.038;
      stem([-.36,.61,-.03],[x,height,z],.005,'#94724b',.002);
      for(let k=0;k<8;k++){
        const t=k/8,xx=x-side*.12*(1-t), yy=height-.125*(1-t);
        const leaf=mesh(new T.SphereGeometry(.031,7,5),'#bc9a71',xx,yy,z+.004*Math.sin(k));
        leaf.scale.set(.71,1.9,.28);leaf.rotation.z=side*-.6;
      }
    }
  },
  'gallery-abstract':()=>{
    box(0,.511,.003,1.59,1.02,.05,'#7e5b3e',.007);
    box(0,.511,.030,1.548,.978,.010,'#e4d9c5',0);
    const patch=(coords,color,z)=>{
      const s=new T.Shape();
      coords.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();
      mesh(new T.ShapeGeometry(s),color,0,0,z);
    };
    patch([[-.77,.999],[-.38,.999],[-.36,.72],[-.76,.70]],'#b6a088',.036);
    patch([[-.36,.99],[.76,.99],[.76,.54],[.32,.54],[.32,.71],[-.35,.74]],'#eae4d5',.037);
    patch([[-.37,.57],[-.37,.47],[-.08,.52],[.76,.50],[.76,.58],[.16,.56]],'#987159',.039);
    patch([[.15,.025],[.766,.025],[.766,.383],[.59,.356],[.31,.372],[.15,.33]],'#384b55',.042);
  },
  'black-reading-lamp':()=>{
    cylinder(0,.020,0,.126,.14,.040,black);
    stem([0,.022,0],[0,1.49,0],.010,black);
    stem([0,1.49,0],[-.126,1.49,0],.009,black);
    const shade=cylinder(-.146,1.443,.006,.077,.052,.125,black);
    shade.rotation.z=.53;
    const diffuser=cylinder(-.178,1.394,.006,.062,.062,.012,'#e0c898');
    diffuser.rotation.z=.53;
  },
  'oak-platform-bed':()=>{
    for(const x of [-.84,.84])for(const z of [-.96,.91])box(x,.105,z,.089,.215,.089,oak,.012);
    box(0,.233,0,1.96,.22,2.20,oak,.028);
    box(0,.399,.01,1.89,.255,2.10,ivory,.061);
    box(0,.59,-1.068,2.05,.97,.075,oak,.026);
    for(let i=0;i<24;i++) box(-.926+i*.081,.658,-1.021,.038,.797,.027,i%3?'#bd8d5e':'#c49768',.007);
    for(const x of [-.46,.46]){
      box(x,.626,-.751,.77,.153,.43,ivory,.072,.25,0,x*.13);
      box(x*.87,.644,-.515,.55,.138,.35,'#cbbba4',.05,.33,0,-x*.18);
    }
    box(0,.533,.306,1.86,.10,1.36,'#f0e4d1',.044);
    box(0,.574,.666,1.91,.073,.599,'#9c705a',.023);
    box(-.945,.425,.666,.045,.34,.595,'#9c705a',.019);
    for(let i=0;i<14;i++)stem([-.976,.261,.39+i*.04],[-.976,.219,.39+i*.04],.002,'#b0856b');
  },
  'oak-nightstand':()=>{
    for(const x of [-.197,.197])for(const z of [-.171,.171])box(x,.091,z,.051,.183,.055,oak,.009);
    box(0,.319,0,.52,.294,.431,'#b78455',.02);
    box(0,.348,.214,.475,.14,.022,'#c29161',.01);
    box(0,.244,.214,.471,.045,.024,'#ac7646',.007);
    box(0,.351,.234,.120,.013,.019,'#78543a',.006);
  },
};
const icons={
 'juniper-library':'<rect x="23" y="12" width="74" height="54" rx="2"/><path d="M23 25h74m-74 14h74m-74 14h74m-49-41v54m24-54v54M30 17v8m6-11v11m22 7v7m7-11v11m14 3v11m6-8v8M32 59h8m16 0h8m16 0h8"/>',
 'ember-reading-chair':'<path d="M28 60V43q0-5 7-5h5V24q0-7 7-7h26q7 0 7 7v14h5q7 0 7 5v17H28zm12-8V38m40 14V38M40 52h40m-44 8v7m48-7v7"/>',
 'gallery-sofa':'<rect x="16" y="22" width="88" height="40" rx="8"/><path d="M16 46h88M45 24v18m30-18v18M25 62v4m70-4v4"/>',
 'ivory-barrel-chair':'<path d="M34 59V38a26 19 0 0 1 52 0v21M34 43q26-16 52 0M43 56v9m34-9v9"/>',
 'walnut-plinth-table':'<path d="M20 33h80v7H20zM38 40v21m44-21v21m-32-29 2-10 5 2 3 8m-6-10-5-8m5 8 5-9"/>',
 'gallery-abstract':'<rect x="24" y="16" width="72" height="47" rx="2"/><path d="M27 39l19-10 13 10 34-4m-38 25V49h38M27 26h13V18"/>',
 'black-reading-lamp':'<path d="M63 64h22m-11 0V27q0-12-15-12m-8 1 12 9-8 11-14-9z"/>',
 'oak-platform-bed':'<rect x="26" y="18" width="68" height="44" rx="5"/><rect x="33" y="23" width="24" height="11" rx="3"/><rect x="63" y="23" width="24" height="11" rx="3"/><path d="M27 40h66M27 53h66"/>',
 'oak-nightstand':'<rect x="39" y="20" width="42" height="35" rx="3"/><path d="M40 38h40M55 32h10M43 55v7m34-7v7"/>',
};
const output=new URL('../public/models/furniture/room-collection/',import.meta.url);
const previews=new URL('../public/models/furniture/previews/',import.meta.url);
await mkdir(output,{recursive:true});
await mkdir(previews,{recursive:true});
const requested = process.argv.slice(2);
if (requested.some(id => !Object.hasOwn(builders, id))) throw new Error('Unknown room collection model.');
if (!requested.length) await writeFile(new URL('license.txt',output),'Original procedural geometry created for EK Planner. No third-party source models or images are included.\n');
for(const [id,build] of Object.entries(builders)){
  if(requested.length && !requested.includes(id))continue;
  group=new T.Group();build();group.updateMatrixWorld(true);
  const materials=new Map();
  for(const obj of group.children){
    const key=obj.material.color.getHexString();
    const g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();g.applyMatrix4(obj.matrixWorld);
    if(!materials.has(key))materials.set(key,{material:obj.material,parts:[]});
    materials.get(key).parts.push(g);
  }
  const model=new T.Group();model.name=id;
  for(const {material,parts} of materials.values())model.add(new T.Mesh(mergeGeometries(parts),material));
  const data=await new GLTFExporter().parseAsync(model,{binary:true});
  await writeFile(new URL(id+'.glb',output),Buffer.from(data));
  await writeFile(new URL(id+'.svg',previews),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><rect width="120" height="80" rx="9" fill="#ede6da"/><g fill="none" stroke="#766653" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</g></svg>\n`);
}

