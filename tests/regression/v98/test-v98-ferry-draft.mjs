// Guard against a ferry standing in midair over its own harbor water plane.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true,photographicSky:true});await terrain.scansReady;scene.updateMatrixWorld(true);
const hull=scene.getObjectByName('Port Meridian / rolled steel ferry hull'),water=scene.getObjectByName('Tidal basin / harbor water');
assert(hull&&water,'Both hull and actual water plane must exist');
const p=hull.geometry.attributes.position,idx=hull.geometry.index.array,v=new T.Vector3();
const waterY=water.getWorldPosition(v).y,vs=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(hull.matrixWorld));
const depth=waterY-Math.min(...vs.map(a=>a.y)),freeboard=Math.max(...vs.map(a=>a.y))-waterY;
const edges=new Map();let pierce=0;
for(let i=0;i<idx.length;i+=3){const face=Array.from(idx.slice(i,i+3)),yy=face.map(k=>vs[k].y-waterY);
 if(Math.min(...yy)<0&&Math.max(...yy)>0)pierce++;
 for(let j=0;j<3;j++){const a=face[j],b=face[(j+1)%3],key=Math.min(a,b)+':'+Math.max(a,b),e=edges.get(key)??[0,0];e[0]++;e[1]+=a<b?1:-1;edges.set(key,e);}
}
let open=0,flipped=0;for(const [n,d]of edges.values()){if(n!==2)open++;else if(d!==0)flipped++;}
let visible=0;const cam=new T.PerspectiveCamera(61,16/9,.1,700),fm=new T.Matrix4(),fr=new T.Frustum();
for(let s=0;s<track.length;s+=23){const a=track.sample(s),b=track.sample(s+15);cam.position.set(a.x-Math.sin(a.yaw)*4.5,a.y+2.3,a.z-Math.cos(a.yaw)*4.5);cam.lookAt(b.x,b.y+.8,b.z);cam.updateMatrixWorld();fr.setFromProjectionMatrix(fm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));if(fr.intersectsObject(hull))visible++;}
console.log(JSON.stringify({draftM:+depth.toFixed(2),freeboardM:+freeboard.toFixed(2),waterCrossingFaces:pierce,openEdges:open,windingErrors:flipped,driverFrustumSamples:visible,triangles:idx.length/3}));
assert(visible>0,'Hull must be in an actual course camera frustum');
assert(depth>=.65&&depth<=1.50,'Hull must displace water, not hover or bury itself');
assert(freeboard>3.4&&freeboard<4.3,'Keep the original deck and superstructure height');
assert(pierce>=8&&open===0&&flipped===0,'Hull must be closed, consistently wound and pierce the real harbor surface');
