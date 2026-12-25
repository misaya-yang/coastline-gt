import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {load930} from '../../../assets/cars/930/loader.mjs';

const kit=await load930(T),body=new T.Group();
kit.mount('body',body);
body.updateMatrixWorld(true);
const optics=body.getObjectByName('930 / recessed round headlamp optics');
const part=name=>body.getObjectByName('930 / '+name);
const ray=new T.Raycaster();
function hits(x,y,front=true){
  ray.set(new T.Vector3(x,y,front?2.3:-2.3),new T.Vector3(0,0,front?-1:1));
  return ray.intersectObject(body,true);
}
function depth(rayHits,name,expect){
  const z=rayHits.find(hit=>hit.object===part(name))?.point.z;
  assert.ok(Math.abs(z-expect)<.003,`${name}, expected z ${expect}, received ${z}`);
  return z;
}

const glass=part('raked clear headlamp cover');
assert.ok(glass.material.transparent&&glass.material.opacity<.25);
assert.equal(glass.material.depthWrite,false);
assert.equal(glass.renderOrder,2);
assert.equal(part('inner optical flutes').renderOrder,1);
for(const side of [-1,1]){
  const centre=hits(side*.646,.6395);
  assert.equal(centre[0].object,glass,'Outer glass is the first centre intersection');
  assert.ok(!centre.some(hit=>hit.object===part('Authored glass light cells')&&hit.point.z>1.59),
    'Legacy opaque lamp disc no longer masks the reflector');
  const cover=depth(centre,'raked clear headlamp cover',1.78582);
  const bulb=depth(centre,'clear halogen capsule',1.734);
  depth(centre,'bulb filament and shield',1.718);
  depth(centre,'bulb socket and fasteners',1.685);
  assert.ok(cover-bulb>.045);
  const edge=hits(side*.612,.652);
  const flute=depth(edge,'inner optical flutes',1.7687);
  const bowl=depth(edge,'polished reflector bowl',1.67796);
  assert.ok(flute-bowl>.085);
  depth(hits(side*.47,.28),'Fluted optical cover',2.00858);
}
depth(hits(.56,.541,false),'Tail lamp cells',-2.0436);
assert.equal(kit.brakes[0],part('Tail lamp cells').material);
assert.equal(kit.reverse[0],part('Reverse lamp cells').material);
assert.equal(kit.wheelBase,2.30);
assert.ok(optics.children.reduce((total,m)=>total+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0)<6100);
assert.ok(optics.children.every(m=>m.material.emissiveIntensity===1&&m.material.emissive.getHex()===0),
  'Daylight optics respond through material reflection');
console.log('930 round headlamps preserve fog/tail lamps and brake controls with independently seated front optics');
