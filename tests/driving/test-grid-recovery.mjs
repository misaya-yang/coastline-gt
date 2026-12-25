import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {freeRecovery} from '../../src/driving/grid-contact.mjs';
const route=createTrack(T,new T.Scene());
const car=(s,speed=0,side=0)=>{
 const p=route.sample(s);
 return {...p,x:p.x+Math.cos(p.yaw)*side,z:p.z-Math.sin(p.yaw)*side,
  vx:speed*Math.sin(p.yaw),vz:speed*Math.cos(p.yaw),speed};
};
assert.equal(freeRecovery(route,136,100,166,[]),136);
assert.equal(freeRecovery(route,136,100,166,[car(126,32,3.4)]),136,'parallel adjacent lane remains usable');
assert.equal(freeRecovery(route,136,100,166,[car(126,32)],{horizon:0}),136,'old position-only choice was unsafe');
for(const s of [135,386,1160,2035]){
 const ahead=freeRecovery(route,s,s-50,s+6,[car(s-8,32),car(s-11,26)]);
 assert.ok(Number.isFinite(ahead)&&ahead<=s-16,'choose behind the fast-moving pack');
 const reverse=freeRecovery(route,s,s-20,s+20,[car(s+7,-16)]);
 assert.ok(reverse>s+11||reverse<s-10,'predict reverse traffic too');
}
const end=route.length;
assert.notEqual(freeRecovery(route,end+3,end-20,end+18,[car(end-6,23)]),end+3,'approaching traffic reserves past start/finish');
assert.equal(freeRecovery(route,135,133,137,[car(135)]),null,'if every legal slot is occupied, defer rather than overlap');
assert.equal(freeRecovery(route,131,130,133,[car(115,31)]),null,'cannot relocate beyond an unpassed gate to dodge traffic');
console.log('Recovery rejects predicted fast and reversing traffic, lap seam and all-blocked slots without normal lane false positives.');
