import { archiveURL } from '../../support/archive-paths.mjs';
import {pathToFileURL} from 'node:url';const base=process.argv[2]?pathToFileURL(process.argv[2]+'/'):new URL('../../../',import.meta.url);const [T,{createTrack},{createTerrain},{installRegionDetails}]=await Promise.all(['vendor/three/build/three.module.js','src/world/track.mjs','src/world/terrain.mjs','assets/terrain/region-detail-v9.mjs'].map(n=>import(archiveURL(n,base))));
const scene=new T.Scene(),tr=createTrack(T,scene,{circuitId:'forest',quickArt:true}),land=createTerrain(T,scene,tr,{quickArt:true}),group=scene.getObjectByName('Alder Mill / regional landscape');
const f=installRegionDetails(T,group,{id:'forest',track:tr,groundY:land.groundY,datum:{near(x,z){return{d:Math.abs(tr.project(x,z).lateral)}}}});await f.ready;

const m=new T.Matrix4(),v=new T.Vector3(),errors=[],tri=new T.Vector3(),gp=land.renderedGroundY;let min=Infinity,max=-Infinity,n=0,leaves=0,embedded=0;
for(const o of f.group.children){if(!o.name.includes('sword fern'))continue;const p=o.geometry.attributes.position;leaves+=o.count*o.geometry.index.count/3;
 for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);v.setFromMatrixPosition(m);const diff=v.y-gp(v.x,v.z);if(diff>.05)errors.push(diff);if(diff<-.05)embedded++;min=Math.min(min,diff);max=Math.max(max,diff);n++;}
}

const plugs=[];let total=0,lowest=Infinity;for(const o of f.group.children){if(!o.name.endsWith(' / rod')||!o.name.includes('Creekbank'))continue;
 for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);const x=new T.Vector3(),q=new T.Quaternion(),S=new T.Vector3();m.decompose(x,q,S);if(S.y<5||S.x<.65)continue;const A=new T.Vector3(0,-.5,0).applyMatrix4(m),B=new T.Vector3(0,.5,0).applyMatrix4(m),slope=(B.y-A.y)/Math.hypot(B.x-A.x,B.z-A.z),rad=.5*S.x*Math.hypot(1,slope);let minGap=100,loGap,hiGap;
  for(let k=0;k<=20;k++){const w=k/20;v.lerpVectors(A,B,w);const gap=v.y-gp(v.x,v.z)-rad;minGap=Math.min(minGap,gap);if(k===0)loGap=gap;if(k===20)hiGap=gap;}
  plugs.push([minGap,loGap,hiGap]);total++;lowest=Math.min(lowest,minGap);
 }}
const maxMin=Math.max(...plugs.map(p=>p[0])),maxEnd=Math.max(...plugs.flatMap(p=>p.slice(1))),nearContact=plugs.filter(p=>p[0]<.05).length;
console.log(JSON.stringify({plants:n,triangles:leaves,over5cm:errors.length,under5cm:embedded,maxFernGap:max,minFern:min,logs:total,logWithSupport:nearContact,largestLogAirGap:maxMin,deepest:lowest,maxEnd}));
{if(!total||nearContact!==total||errors.length||embedded||min<-.025||max>.035||maxMin>.046||lowest<-.15)throw Error('Plant roots and fallen timber must contact rendered ground');}
