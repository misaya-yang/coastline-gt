// Pinned derivatives, deterministic placement and fixture loading.
// This test does not render or measure graphics performance.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as T from '../../vendor/three/build/three.module.js';
import {plantMesa,mesaPlantSites} from '../../assets/terrain/mesa-flora/index.mjs';

const source=new URL('../../assets/terrain/mesa-flora/',import.meta.url);
const sources=JSON.parse(await fs.readFile(new URL('SOURCES.json',source)));
for(const p of Object.values(sources))for(const [file,hash] of Object.entries(p.derivatives)){
 const data=await fs.readFile(new URL(file,source));
 assert.equal(createHash('sha256').update(data).digest('hex'),hash,file);
}
const space={
 track:{sample:s=>({x:0,y:1,z:s,yaw:0})},
 near:(x,z)=>({d:Math.abs(x),s:z,y:1}),
 ground:(x,z)=>1+.032*Math.abs(x)+.22*Math.sin(z*.047)
};
const rows=mesaPlantSites(space);
assert.deepEqual(rows,mesaPlantSites(space));
assert(rows.some(r=>r.d<13)&&rows.some(r=>r.d>65),'near and distant terrain have clusters');
for(let s=0;s<650;s+=130)assert(rows.filter(r=>r.s>s&&r.s<s+130).length>18,'the sample has no unplanned bare leg');
for(const r of rows){
 assert(r.d>=8.5&&r.d<=120&&r.s>=0&&r.s<=650);
 const [min,max]={scrub:[.7,1.6],grass:[.35,.8],wood:[.07,.32]}[r.species];
 assert(r.height>=min&&r.height<=max);
 assert(space.ground(r.x,r.z)-r.y>=.017);
}

// Use DOM/transport fixtures to exercise the actual texture and gzip loaders.
globalThis.location={protocol:'http:'};
globalThis.Image=class {};
globalThis.document={createElementNS:()=>{
 const callbacks={};
 return {naturalWidth:1024,naturalHeight:1024,addEventListener(n,f){callbacks[n]=f;},removeEventListener(){},
  set src(url){fs.access(fileURLToPath(url)).then(()=>callbacks.load?.call(this,{type:'load'}),e=>callbacks.error?.call(this,e));}};
}};
const fetches=[];
globalThis.fetch=async url=>{
 fetches.push(url.href);
 return new Response(await fs.readFile(fileURLToPath(url)));
};
const parent=new T.Group(),built=await plantMesa(T,parent,space);
const camera=new T.PerspectiveCamera(54,16/9,.12,1000);
camera.position.set(0,3.3,20);camera.lookAt(0,2,47);camera.updateMatrixWorld();
built.update(camera);
const visible=built.group.children.filter(m=>m.visible);
assert(visible.some(m=>m.name.includes('scrub')&&m.name.endsWith('roadside')));
assert(visible.some(m=>m.name.includes('grass')&&m.material.alphaTest>0));
assert(visible.some(m=>m.name.endsWith('mid field')));
assert(visible.every(m=>m.count>0&&m.geometry.attributes.normal&&m.geometry.attributes.uv));
const total=visible.reduce((n,m)=>n+m.geometry.index.count/3*m.count,0);
fetches.length=0;
const low=await plantMesa(T,parent,{...space,low:true});
low.update(camera);
assert.deepEqual(low.rows,built.rows);
assert(fetches.some(path=>path.endsWith('-1.geo.gz')));
assert(fetches.every(path=>!path.endsWith('-0.geo.gz')));
assert(low.group.children.every(m=>!m.castShadow&&!m.receiveShadow&&m.material.map.name.endsWith('-low.webp')));
const lowTotal=low.group.children.filter(m=>m.visible).reduce((n,m)=>n+m.geometry.index.count/3*m.count,0);
assert(lowTotal<total);
console.log('Mesa flora', {plants:rows.length,visibleBatches:visible.length,fixtureTriangles:total});
