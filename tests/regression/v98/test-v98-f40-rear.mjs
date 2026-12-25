import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadF40} from '../../../assets/cars/f40/loader.mjs';

const kit=await loadF40(T),body=new T.Group();
kit.mount('body',body);
body.updateMatrixWorld(true);

const net=body.getObjectByName('F40 / F40_GridD');
const red=body.getObjectByName('F40 / super_brakelight');
const amber=body.getObjectByName('F40 / super_signal_L');
const reflector=body.getObjectByName('F40 / super_reverselight');
const fittings=body.getObjectByName('F40 / rear crossmember, exhaust heat shields and lamp gaskets');
const ray=new T.Raycaster();
function depth(mesh,x,y){
 ray.set(new T.Vector3(x,y,-2.30),new T.Vector3(0,0,1));
 return ray.intersectObject(mesh,false)[0]?.point.z;
}

assert.ok(net.geometry.index.count/3<=22500,'The rear opening uses the lower-cost steel mesh');
assert.ok(net.material.vertexColors,'Folded facets have different surface tones');
assert.equal(depth(net,.291,.62),undefined,'One ray passes through an actual opening');
const wire=depth(net,.287,.62);
assert.ok(wire< -2.09&&wire> -2.11,'The adjacent ray meets a folded steel ribbon');
const bracket=depth(fittings,.291,.62);
assert.ok(bracket>wire+.06&&bracket<wire+.12,'The crossmember remains visible behind the mesh');

for(const side of [-1,1]){
 const stop=depth(red,side*(.5607+.029),.6713);
 assert.ok(stop> -2.15&&stop< -2.13,'The stop lens follows the sloping rear panel');
 const ring=depth(amber,side*(.7406+.052),.6737);
 assert.ok(ring> -2.127&&ring< -2.10,'The outer amber lens has a raised annulus');
 assert.equal(depth(amber,side*.7406,.6737),undefined,'The center of the annulus exposes the reverse lamp');
 const reverse=depth(reflector,side*.7406,.6737);
 assert.ok(reverse> -2.16&&reverse< -2.09);
}
const amberPositions=amber.geometry.attributes.position;
assert.ok(amber.geometry.index.array.every(i=>amberPositions.getZ(i)<-2),
  'The rear indicator material addresses the retained rear lens');
assert.equal(kit.brakes[0],red.material);
assert.equal(kit.reverse[0],reflector.material);
assert.equal(kit.wheelBase,2.522);
assert.equal(kit.footprint.length,4.52);
assert.deepEqual(kit.exhaust,[0,.293,-2.18]);
console.log('V98 F40 rear grille, recessed hardware and independently driven lens geometry passed.');
