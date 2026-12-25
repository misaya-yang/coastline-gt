// Production entry modules, actual indexed meshes. Counts are scene-side, not a claim about hardware FPS.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
const result={};
for(const id of ['city','ginestre']){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true});
 const terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:true});await terrain.scansReady;scene.updateMatrixWorld(true);
 const art=[];scene.traverse(o=>{if(o.name==='Meridian / tideworks transfer roofs'||o.name==='Ginestre / gozzo on keel blocks and net loft')art.push(o);});assert(art.length);
 const count=art.reduce((n,m)=>n+m.geometry.index.count/3,0);let gap=Infinity,lo=Infinity,hi=-Infinity;
 for(const m of art){const p=m.geometry.attributes.position,n=m.geometry.attributes.normal;assert.equal(p.count,n.count);
  const v=new T.Vector3();for(let j=0;j<p.count;j++){v.fromBufferAttribute(p,j).applyMatrix4(m.matrixWorld);assert([v.x,v.y,v.z].every(Number.isFinite));const q=track.project(v.x,v.z);gap=Math.min(gap,Math.hypot(q.x-v.x,q.z-v.z));const ground=terrain.renderedGroundY(v.x,v.z);lo=Math.min(lo,v.y-ground);hi=Math.max(hi,v.y-ground);}
 }
 const s=id==='city'?50:155,p=track.sample(s),f=track.sample(s+18),cam=new T.PerspectiveCamera(64,16/9,.1,500);
 cam.position.set(p.x-4*Math.sin(p.yaw),p.y+2.3,p.z-4*Math.cos(p.yaw));cam.lookAt(f.x,f.y+.65,f.z);cam.updateMatrixWorld();const fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));assert(art.some(o=>fr.intersectsObject(o)));
 console.log(id,{meshes:art.length,count,gap,lo,hi},terrain.group.userData.transferRoofs);
 assert(gap>track.width+3,'collision envelope');
 if(id==='city'){const h=terrain.group.userData.transferRoofs;assert.equal(h.draws,art.length);assert(h.sheds>=5&&h.monitors&&h.sawtooths);assert(art.length<=6&&count<9600);assert(hi>6&&hi<12);result.city={...h};}
 else{assert.equal(art.length,1);assert(count<800&&count>140);assert(Math.abs(lo+.08)<.065,'stands must touch the triangular terrain');assert(hi<3);result.ginestre={draws:art.length,triangles:count};}
 Object.assign(result[id],{clearanceFromRoadCenterM:+gap.toFixed(1),inFrustumAt:s,lowestAGLM:+lo.toFixed(2)});
}
console.log(JSON.stringify(result));
