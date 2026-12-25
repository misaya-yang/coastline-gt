import { archiveURL } from '../support/archive-paths.mjs';
// Source test: node test-road-dressing.mjs [separate current terrain source directory]
// Independent rendered-triangle checks, real road/gutter/query parity and single-draw dressing.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';import path from 'node:path';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {dressingProfile,surveyBraking} from '../../assets/track/road-finish.mjs';
const root=process.argv[2]?pathToFileURL(path.resolve(process.argv[2])+'/'):new URL('../../',import.meta.url),{createTerrain}=await import(archiveURL('src/world/terrain.mjs',root));
let ids=process.env.CIRCUIT_SET?.split(',')??['ginestre','alpine','desert','city','forest','akina','bayin'],total=0,regular=0,styles=new Set();
const down=new T.Vector3(0,-1,0),eye=new T.Vector3(),ray=new T.Raycaster(),round=x=>+x.toFixed(4);
const rgbDot=(attr,i)=>.2126*attr.getX(i)+.7152*attr.getY(i)+.0722*attr.getZ(i),rad=(n)=>Math.atan2(Math.sin(n),Math.cos(n));
const floorsRe=/Stratified coastal|Harbour apron and dredged basin|Creek valley and wooded ridgelines|Snowline \/ exposed ridges and scree|Sedimentary benches|Volcanic cedar ridge|Tianshan uplands/;
globalThis.window={};globalThis.requestAnimationFrame=()=>0;
for(const id of ids){
 const scene=new T.Scene(),t=createTrack(T,scene,{quickArt:true,circuitId:id}),terrain=createTerrain(T,scene,t,{quickArt:true,photographicSky:true});
 assert.equal(typeof terrain.renderedGroundY,'function','supply current integrated terrain exporter');assert.equal(typeof terrain.groundVertexAt,'function','supply current integrated terrain RGB exporter');
 const skirt=t.root.children.find(o=>o.userData.verge),road=t.root.children.filter(o=>o.userData.drivingSurface),deposit=t.root.children.find(o=>o.userData.deposits),floors=[];scene.traverse(o=>{if(floorsRe.test(o.name)&&o.isMesh)floors.push(o);});
 const a=skirt.geometry.attributes,pos=a.position,co=a.color,band=a.vergeBand,n=pos.count/26-1,L=t.length,brakes=surveyBraking(t),style=dressingProfile(id);assert.equal(t.roadMarkingStyle,style.style);assert(!styles.has(style.style));styles.add(style.style);
 const initial=pos.array.slice(),sts=performance.now(),hits={center:0,shoulder:0,ankle:0,toe:0,rail:0},outsideProbe=[2,.25,0];
 assert(t.conformShoulderToGround(terrain.renderedGroundY,terrain));const conformMs=performance.now()-sts;assert.equal(t.conformShoulderToGround(terrain.renderedGroundY,terrain),false);
 assert(a.normal.array.every(Number.isFinite)&&pos.array.every(Number.isFinite));scene.updateMatrixWorld(true);
 let maxP=0,maxFoot=0,maxSeam=0,minWide=Infinity,maxWide=0,max0=-Infinity,railDark=0,railSides=0,groundAgreement=0,maxFill=-Infinity;
 // Exact same denominator/culling/winding/intersection as T.Mesh.raycast; index
 // projected triangles once rather than raycasting every full 50k-triangle route.
 const cache=new WeakMap(),cell=30,key=(x,z)=>x*65536+z,v0=new T.Vector3(),v1=new T.Vector3(),v2=new T.Vector3(),vh=new T.Vector3();
 function grid(m){let cells=cache.get(m);if(cells)return cells;cells=new Map();const g=m.geometry,p=g.attributes.position,I=g.index.array;
  for(let i=0;i<I.length;i+=3){v0.fromBufferAttribute(p,I[i]);v1.fromBufferAttribute(p,I[i+1]);v2.fromBufferAttribute(p,I[i+2]);
   const a=Math.floor(Math.min(v0.x,v1.x,v2.x)/cell),b=Math.floor(Math.max(v0.x,v1.x,v2.x)/cell),c=Math.floor(Math.min(v0.z,v1.z,v2.z)/cell),d=Math.floor(Math.max(v0.z,v1.z,v2.z)/cell);
   for(let x=a;x<=b;x++)for(let z=c;z<=d;z++){const k=key(x,z);let arr=cells.get(k);if(!arr){arr=[];cells.set(k,arr);}arr.push(i);}}
  cache.set(m,cells);return cells;}
 const shoot=(meshes,x,y,z)=>{ray.set(eye.set(x,y+60,z),down);let best=-Infinity,object=null,k=key(Math.floor(x/cell),Math.floor(z/cell));for(const m of meshes){
  const arr=grid(m).get(k);if(!arr)continue;const p=m.geometry.attributes.position,I=m.geometry.index.array;
  for(const i of arr){v0.fromBufferAttribute(p,I[i]);v1.fromBufferAttribute(p,I[i+1]);v2.fromBufferAttribute(p,I[i+2]);
   if(ray.ray.intersectTriangle(v0,v1,v2,true,vh)&&vh.y>best){best=vh.y;object=m;}}}
  return object?{point:{x,y:best,z},object}:null;};
 const rel=(u,z)=>[u.x+Math.cos(u.yaw)*z,u.z-Math.sin(u.yaw)*z];
 for(let i=0;i<n;i+=Math.max(1,Math.floor(n/48))){const s=i*L/n,p=t.sample(s),cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),q=t.gutterAt?.(s);
  for(const d of [-5.75,-2.7,0,2.7,5.75,...(q?[q.center]:[])]){const [x,z]=rel(p,d),h=shoot(road,x,p.y,z);assert(h,id+' road ray missing');maxP=Math.max(maxP,Math.abs(h.point.y-t.surfaceY(s,d)));hits.center++;}
  for(let si=0;si<2;si++){const sign=si?1:-1,ix0=(si*(n+1)+i)*13,ix=ix0+(si?12:0),dx=pos.getX(ix)-p.x,dz=pos.getZ(ix)-p.z,toe=sign*(dx*cy-dz*sy),extra=toe-t.width-1.95;
   minWide=Math.min(minWide,extra);maxWide=Math.max(maxWide,extra);
   const x=pos.getX(ix),z=pos.getZ(ix),h=shoot(floors,x,p.y,z);assert(h,id+' actual drawn terrain toe');hits.toe++;groundAgreement=Math.max(groundAgreement,Math.abs(terrain.renderedGroundY(x,z)-h.point.y));
   if(id!=='bayin'||Math.abs(s-.171*L)>23){const site=terrain.groundVertexAt(x,z,{});assert(Math.max(Math.abs(site.r-co.getX(ix)),Math.abs(site.g-co.getY(ix)),Math.abs(site.b-co.getZ(ix)))<.00000015,'soil linear color must match local terrain triangle');if(a.vergeHabitat)assert(Math.abs(a.vergeHabitat.getX(ix)-site.hab)<=.5/255+.000001);const err=pos.getY(ix)-h.point.y;assert(err<-.039&&err>-.057,id+' outer row should bury 48mm, not float: '+err);maxSeam=Math.max(maxSeam,Math.abs(err+.048));}else{maxFill=Math.max(maxFill,pos.getY(ix)-h.point.y);}
   for(const d0 of [t.width+.22,t.width+1.08,t.width+1.82]){const d=sign*d0,[x,z]=rel(p,d),h=shoot([skirt],x,p.y,z);assert(h);maxFoot=Math.max(maxFoot,Math.abs(h.point.y-t.surfaceY(s,d)));hits.shoulder++;}
   for(const d0 of [t.width+2.14,t.width+2.74,t.width+3.55]){const [x,z]=rel(p,d0*sign),h=shoot([skirt],x,p.y,z);assert(h);hits.ankle++;}
   const f=t.barrierFaces(s).find(k=>k.type==='rail'&&k.side===sign&&Math.abs(k.mid-8.03)<.015);
   if(f){let ctr=-1,near=-1,far=-1,best=[100,100,100];for(let j=0;j<13;j++){const ii=ix0+j,m=band.getX(ii),targets=[f.mid-t.width,f.mid-t.width-.40,f.mid-t.width+.4];for(let k=0;k<3;k++)if(Math.abs(m-targets[k])<best[k]){best[k]=Math.abs(m-targets[k]);if(k===0)ctr=ii;else if(k===1)near=ii;else far=ii;}}
    const m=rgbDot(co,ctr),edge=.5*(rgbDot(co,near)+rgbDot(co,far));if(m<edge*.97)railDark++;railSides++;hits.rail++;}
   for(let j=0;j<13;j++)if(band.getX(ix0+j)<=1.951){max0=Math.max(max0,Math.abs(pos.getY(ix0+j)-initial[(ix0+j)*3+1]));}
  }
 }
 assert(minWide>=1.998 && maxWide<=2.502,'extended buttress widths '+[minWide,maxWide]);assert(max0<1e-5,id+' must not move original drivable shoulder');assert(maxP<.044&&maxFoot<.043);assert(groundAgreement<.002);assert(railSides>15&&railDark/railSides>.84,'AO directly under actual rail station '+[railDark,railSides]);
 if(id==='bayin'){
  // Designed crossing: do not grow a soil dam across visible water under the span.
  const s=.171*L,p=t.sample(s);for(const side of [-1,1]){const [x,z]=rel(p,side*(t.width+3.9)),h=shoot([skirt],x,p.y,z);assert(h&&h.point.y>p.y-.83);}}
 assert(deposit.userData.deposits.length>=3&&deposit.geometry.attributes.color.itemSize===4&&!deposit.material.depthWrite&&!deposit.castShadow);
 let alpha=0;for(const i of deposit.geometry.attributes.color.array.filter((_,j)=>j%4===3))alpha=Math.max(alpha,i);assert(alpha>.075&&alpha<.50);
 for(const run of deposit.userData.deposits){assert(run.entry<run.station&&run.exit>run.station&&run.curvature*run.side>0);const k=rad(t.sample(run.station+12).yaw-t.sample(run.station-12).yaw)/24;assert(Math.abs(k-run.curvature)<1e-7&&Math.abs(k)>.01);}
 const hard=road.find(o=>o.userData.drivingSurface==='asphalt').material,rf=road[0].geometry.attributes.roadFinish;assert(hard.roughness>=.86&&hard.roughnessMap===null&&hard.metalness===0&&rf.normalized);
 let mn=255,mx=0;for(const k of rf.array){mn=Math.min(mn,k);mx=Math.max(mx,k);}assert(mx-mn>100&&hard.roughness*(.962+.086*mn/255)>.82);
 // Validate composite material hooks against real Three chunks, not a mocked shader string.
 for(const o of [road[0],skirt]){const sh={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};o.material.onBeforeCompile(sh,null);assert(sh.vertexShader.includes(o===skirt?'varying vec2 vergeMix':'varying float roadFP'));}
 const summary={id,style:style.style,marking:style.locale,brakes:brakes.length,depositPairs:deposit.userData.deposits.length,aoConfirmed:railDark,railChecks:railSides,width:[round(minWide),round(maxWide)],footErr:round(maxFoot),roadErr:round(maxP),toeError:round(maxSeam),maxTerrainVsRay:round(groundAgreement),dryRoughnessRange:[round(hard.roughness*(.962+.086*mn/255)),round(Math.min(1,hard.roughness*(.962+.086*mx/255)))],hits,conformMs:round(conformMs)};console.log(JSON.stringify(summary));regular+=railDark;total+=Object.values(hits).reduce((a,b)=>a+b);
}
console.log('PASS:',ids.length,'route surface designs,',total,'geometry/rail checks,',regular,'rail AO footprints; no changed contact profiles.');
