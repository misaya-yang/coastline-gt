import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import * as T from '../../vendor/three/build/three.module.js';
import {createCar} from '../../src/vehicles/car.mjs';
import {unpackStream} from '../../assets/cars/geometry-stream.mjs';
import svmeta from '../../assets/cars/svj-v3.mjs';
import fm from '../../assets/cars/f40/meta.mjs';
const urls=(x)=>new URL(x,new URL('../../',import.meta.url)),h=(x)=>createHash('sha256').update(x).digest('hex');
const rows=[];for(const e of Object.values(svmeta.groups).flat()){rows.push([e.v,e.n,e.c?9:6,2],[e.i,e.l,1,e.w?4:2]);if(e.ll)rows.push([e.li,e.ll,1,e.w?4:2]);}
assert.equal(h(Buffer.from(await unpackStream(urls('assets/cars/svj-model.bin.gz'),rows,svmeta.rawBytes))),'f09b0ed7b6a20a44a4c98712970e829e45ed4060d6822bab2425b6911e5f62cb');
assert.equal(h(Buffer.from(await unpackStream(urls('assets/cars/f40/model.bin.gz'),fm.entries.flatMap(([,,v,n,i,l])=>[[v,n,6,2],[i,l,1,2]]),fm.rawBytes))),'a0912845926d6a23fccb115d0e639aa76a3af9b87155bb321d3deb45eeafe74b');
const ids=['930','svj','f40','gt3','chiron','r8','amggt','gtr'],set=new Set(),viewSet=new Set(),report=[];
for(const id of ids){
 const track={project:()=>({s:0,lateral:0,width:6}),surfaceY:()=>0},scene=new T.Scene(),car=await createCar(T,scene,{model:id,track});assert.equal(car.model,id);assert.equal(car.footprint.model,id);assert.equal(car.fallback,false);
 const brake=[],reverse=[],spins=[],pivots=[],fixed=[],bounds=new T.Box3(),mesh=new Set(),mats=new Set();
 let tris=0;car.root.traverse(o=>{if(o.name.endsWith('| spin'))spins.push(o);if(o.name.endsWith('steering pivot'))pivots.push(o);if(o.name.endsWith('stationary caliper'))fixed.push(o);
 if(o.isMesh){if(!o.visible)return;const g=o.geometry;g.computeBoundingBox();assert.equal(g.boundingBox.isEmpty(),false,id);for(const k of ['min','max'])assert.ok(g.boundingBox[k].toArray().every(Number.isFinite),id);if(g.index)tris+=g.index.count/3;mats.add(o.material);mesh.add(g.uuid);
 if(o.material.emissive){if(o.material.emissive.r>.15&&o.material.emissive.r>o.material.emissive.b*2)brake.push(o.material);if(o.material.emissive.b>.78&&o.material.emissive.r>.4&&o.material.emissiveIntensity===0)reverse.push(o.material)}}});
 assert.equal(spins.length,4);assert.equal(pivots.length,4);assert.equal(fixed.length,4);
 assert.ok(spins.every(s=>s.children.length>=1),id+' road wheels');
 if(id!=='930')assert.ok(fixed.every(p=>p.children.length>=1),id+' stationary calipers');
 assert.ok(tris>=({chiron:30000}[id]??40000),id+' unexpected geometry budget '+tris);assert.ok(mats.size>=8);
 assert.ok(brake.length&&reverse.length,id+' optically distinct circuits');const brake0=brake.map(m=>m.emissiveIntensity),reverse0=reverse.map(m=>m.emissiveIntensity);
 car.update({x:0,y:0,z:0,yaw:0,speed:8,steer:0},0);
 for(let i=1;i<=25;i++)car.update({x:0,y:0,z:i*.2,yaw:0,speed:10,steer:.3,brake:.84,braking:.84,gear:-1,surface:'asphalt'},.02);
 assert.ok(spins.every(p=>Math.abs(p.rotation.x)>.05),id+' wheel spin');assert.equal(pivots.filter(p=>Math.abs(p.rotation.y)>.1).length,2,id+' front steer');assert.ok(brake.some((m,i)=>m.emissiveIntensity>brake0[i]+1),id+' hydraulic stop lamps');assert.ok(reverse.some((m,i)=>m.emissiveIntensity>reverse0[i]+1),id+' reverse lamps');
 car.update({x:0,y:0,z:0,yaw:0,speed:0,gear:1},0);scene.updateMatrixWorld(true);for(const s of spins){const b=new T.Box3().setFromObject(s);assert.ok(Math.abs(b.min.y)<.014,id+' tire contact '+b.min.y)}
 for(const obj of car.root.children)bounds.union(new T.Box3().setFromObject(obj));const size=bounds.getSize(new T.Vector3());assert.ok(size.x>1.6&&size.x<2.6&&size.z>4.05&&size.z<5.6&&size.y>1.00&&size.y<2,id+' model bounds '+size.toArray());
 // Structural uniqueness, not UUID differences: geometry counts and metric dimensions.
 const geom=[tris,mats.size,...car.footprint.axles.flatMap(a=>[a.z,a.r,a.halfTrack])].join('|');assert.ok(!set.has(geom));set.add(geom);let previews=0;
 for(const v of ['front','rear']){const path=urls('assets/cars/'+id+'/garage-'+v+'.webp');const b=await readFile(path);assert.equal(b.subarray(8,12).toString(),'WEBP');const hash=h(b);assert.ok(!viewSet.has(hash));viewSet.add(hash);previews+=b.length}
 report.push({id,triangles:tris,parts:mesh.size,materials:mats.size,previewBytes:previews});
}
const carsizes=await Promise.all(['930/body-cgt2.bin.gz','svj-model.bin.gz','f40/model.bin.gz','gt3/model.bin.gz','chiron/model.bin.gz','r8/model.bin.gz','amggt/model.bin.gz','gtr/model.bin.gz'].map(async f=>[f,(await stat(urls('assets/cars/'+f))).size]));console.log(JSON.stringify({fleet:report,onDemandPayloads:Object.fromEntries(carsizes),status:'8 unique rigs, 32 spinning wheels, 16 front steer, road contact, stop/reverse lamps, transfer fidelity and 16 distinct previews verified'},null,2));
