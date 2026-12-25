// No browser time/profiling assumptions: exercise the actual cooperative code path explicitly.
import assert from 'node:assert/strict';import * as T from '../../../vendor/three/build/three.module.js';import {installRegionDetails} from '../../../assets/terrain/region-detail-v9.mjs';
const radius=200,length=radius*2*Math.PI,track={length,width:6.2,sample(s){const a=s/radius;return {x:radius*Math.cos(a),y:1.5,z:radius*Math.sin(a),yaw:-a};}},datum={near:(x,z)=>({d:Math.abs(Math.hypot(x,z)-radius),y:1.5})};
const zone=()=>new T.Group(),opt=id=>({id,track,datum,landmarks:{},groundY:(x,z)=>.8+.1*Math.sin(x*.017)*Math.sin(z*.018)});
let used=0;globalThis.window=globalThis;globalThis.requestIdleCallback=cb=>{used++;return setTimeout(cb,0)};
for(const id of ['city','forest','desert']){
 let count0=used;const scene=zone(),d=installRegionDetails(T,scene,opt(id));assert.equal(d.stats.instances,0,'the playable road can paint before any optional geometry is constructed');for(let i=0;i<6;i++)d.update(i,{position:new T.Vector3(202,3,i)});await d.ready;d.update(0,{position:new T.Vector3(-200,3,0)});assert(d.stats.instances>100);
 delete globalThis.window;const sync=installRegionDetails(T,zone(),opt(id));await sync.ready;globalThis.window=globalThis;
 assert.equal(d.stats.instances,sync.stats.instances);assert.equal(d.stats.triangles,sync.stats.triangles);assert(used>count0);console.log(id,'build scheduled callbacks:',used-count0,'instances:',d.stats.instances,'triangles:',d.stats.triangles);
}
