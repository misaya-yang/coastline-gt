// The actual geometry behind visible outcrops, not a shader stand-in. The UV
// Jacobian must stay positive and away from zero on the exposed rock faces.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
for(const id of ['desert','alpine']){
 const s=new T.Scene(),tr=createTrack(T,s,{circuitId:id,quickArt:true}),w=createTerrain(T,s,tr,{quickArt:true});await w.scansReady;s.updateMatrixWorld(true);const forms=[];s.traverse(m=>{if(m.geometry?.userData.exposure98)forms.push(m);});let close=0,flip=0;const all=[];
 for(const m of forms){const g=m.geometry,p=g.attributes.position,uv=g.attributes.uv,ix=g.index.array;for(let i=0;i<ix.length;i+=3){let [a,b,c]=ix.subarray(i,i+3);
 const v=(k)=>new T.Vector3().fromBufferAttribute(p,k),l=(k)=>new T.Vector2().fromBufferAttribute(uv,k),A=v(a),B=v(b),C=v(c);if((A.y-w.renderedGroundY(A.x,A.z))+(B.y-w.renderedGroundY(B.x,B.z))+(C.y-w.renderedGroundY(C.x,C.z))<.12)continue;
 const D=l(b).sub(l(a)),E=l(c).sub(l(a)),area3=B.sub(A).cross(C.sub(A)).length(),uvp=D.cross(E),wgt=uvp/area3;all.push(wgt);if(wgt<0)flip++;if(Math.abs(wgt)<.0025)close++;
 }}
 all.sort((x,y)=>x-y);console.log(id,{tri:all.length,nearCollapse:close,mirrored:flip,range:[all[0],all[all.length-1]]});
 assert(all.length>1300);assert(flip===0,'flipped tangent basis in exposed terrain');assert(close===0,'compressed albedo/normal texels in exposed terrain');
}
