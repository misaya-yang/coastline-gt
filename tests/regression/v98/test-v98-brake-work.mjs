import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar} from '../../../src/vehicles/car.mjs';
import {createCarHeatFX} from '../../../src/render/skill-props.mjs';

const car=await createCar(T,new T.Scene(),{model:'r8'});
const fx=createCarHeatFX(T,car);
// One cold 1.3 s brake application from 140 to 73 km/h. In the matching
// rear-quarter replay a bright red ring used to show up behind each spoke.
for(let i=0;i<78;++i){
 fx.update({speed:(140-67*i/77)/3.6,brake:1},1/60);
 assert.equal(fx.stats.hotRings,0,'a single deceleration lit the whole disc');
}
assert(fx.stats.heat>0,'the next braking zone starts with residual heat');
for(let i=0;i<3;i++){
 for(let j=0;j<110;j++)fx.update({speed:28,brake:0},1/60);
 for(let j=0;j<95;j++)fx.update({speed:51-j*.24,brake:.98},1/60);
}
assert.equal(fx.stats.hotRings,4,'repeated high energy braking should still heat the rotors');
fx.dispose();
console.log('PASS isolated stop, residual heat and repeated braking.');
