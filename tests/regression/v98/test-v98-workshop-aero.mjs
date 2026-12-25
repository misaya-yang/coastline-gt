import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createAero,decodeAero} from '../../../src/workshop/aero.mjs';

const models=['930','f40','amggt','chiron','gt3','gtr','r8','svj'];
const folder=new URL('../../../assets/workshop/aero/',import.meta.url);
const view=buffer=>buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength);
const parts=groups=>groups.reduce((n,g)=>n+g.geometry.index.count/3,0);
const bounds=groups=>{
  const b=new T.Box3();
  for(const {geometry} of groups)b.union(geometry.boundingBox);
  return b;
};

for(const id of models){
  const high=await readFile(new URL(id+'.bin.gz',folder));
  const low=await readFile(new URL(id+'-low.bin.gz',folder));
  assert(high.length<52_000&&low.length<high.length,`${id} selected-car payload`);
  const {decoded:fitted,outlets}=decodeAero(T,view(gunzipSync(high)));
  const {decoded:mobile}=decodeAero(T,view(gunzipSync(low)));
  assert.deepEqual([...fitted.keys()],['street','track','drift','rally','sport','race']);
  for(const build of ['street','track','drift','rally']){
    const groups=fitted.get(build);
    const box=bounds(groups);
    assert(box.max.x>.67&&box.min.x<-.67&&box.min.y>.065&&box.max.y<1.55);
    assert(box.max.z>1.95&&box.min.z<-1.80);
    assert(parts(groups)<1900&&groups.length<=3);
    assert(bounds(mobile.get(build)).min.distanceTo(box.min)<.02);
    assert(bounds(mobile.get(build)).max.distanceTo(box.max)<.02);
  }
  assert(bounds(fitted.get('drift')).max.z>bounds(fitted.get('track')).max.z);
  assert(bounds(fitted.get('track')).max.z>bounds(fitted.get('street')).max.z);
  assert(parts(mobile.get('race'))<parts(fitted.get('race')));
  for(const k of ['sport','race']){
    const group=fitted.get(k);
    const box=bounds(group);
    for(const [x,y,z,rx,ry] of outlets.get(k)){
      assert(box.containsPoint(new T.Vector3(x,y,z)),`${id} fitted outlet plane lies inside the new tailpipe`);
      const assembled=new T.Group();
      for(const {geometry} of group)assembled.add(new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide})));
      const ray=new T.Raycaster(new T.Vector3(x,y,z-.16),new T.Vector3(0,0,1),0,.34);
      const exit=ray.intersectObject(assembled,true)[0];
      assert(exit&&exit.distance>.17,'exhaust centres expose recessed openings');
      assert(rx>.015&&ry>.015);
    }
  }
  for(const list of [fitted,mobile])for(const groups of list.values())for(const part of groups)part.geometry.dispose();
}

const scene=new T.Scene();
const car=await createCar(T,scene,{model:'f40'});
const r8=await createCar(T,new T.Scene(),{model:'r8'});
const skin=car.root.getObjectByName('f40 | coachwork');
const original=skin.children.slice();
const f40Plume=skin.children.find(p=>p.userData.exhaustPorts);
const f40Stock=f40Plume.geometry;
const loader=globalThis.fetch;
const requests=[];
globalThis.fetch=async(url)=>{
  requests.push(url.pathname);
  return new Response(await readFile(url));
};
try{
  const controller=await createAero(T,car,'f40');
  const mounted=skin.getObjectByName('Workshop / aero and exhaust');
  await controller.update({aero:'stock',exhaust:'stock'});
  assert.equal(requests.length,0);
  const pending=controller.update({aero:'drift',exhaust:'race'});
  await controller.update({aero:'stock',exhaust:'stock'});
  await pending;
  assert.equal(mounted.children.length,0,'an in-flight accessory cannot reappear after restoring stock');
  await controller.update({aero:'track',exhaust:'sport'});
  assert.deepEqual(mounted.children.map(g=>g.name),['Workshop / track','Workshop / sport']);
  assert.equal(requests.length,1);
  assert(requests[0].endsWith('/f40.bin.gz'));
  assert.notEqual(f40Plume.geometry,f40Stock,'boost attaches at the fitted tailpipe rim');
  const paint=mounted.children[0].children.filter(m=>m.material.userData.coastWorkshopPaint==='aero');
  assert.equal(paint.length,1);
  await controller.update({aero:'stock',exhaust:'stock'});
  assert.equal(mounted.children.length,0);
  assert.equal(f40Plume.geometry,f40Stock);
  controller.dispose();
  assert.deepEqual(skin.children,original,'stock restoration leaves the original model hierarchy in place');
  const r8Skin=r8.root.getObjectByName('r8 | coachwork');
  const r8Plume=r8Skin.children.find(mesh=>mesh.userData.exhaustPorts);
  const r8Stock=r8Plume.geometry;
  const lowController=await createAero(T,r8,'r8',{low:true});
  await lowController.update({exhaust:'race'});
  assert.equal(r8Plume.userData.exhaustPorts.length,4,'each visible R8 pipe has a registered jet mouth');
  assert.equal(r8Plume.geometry.attributes.position.count,2*r8Stock.attributes.position.count);
  assert.equal(requests.length,2);
  assert(requests[1].endsWith('/r8-low.bin.gz'));
  lowController.dispose();
  assert.equal(r8Plume.geometry,r8Stock);
}finally{
  globalThis.fetch=loader;
}
console.log('Aero workshop: eight hull fits, both LODs, recessed exhausts and selected-car loading');
