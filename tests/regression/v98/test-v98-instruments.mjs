import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {scaleFor,createRevCounter} from '../../../src/presentation/rev-counter.mjs';
import {entryFrame,frameVehicle} from '../../../src/presentation/entry-camera.mjs';

class Mark {
  values={};
  dataset={};
  children=[];
  append(node){this.children.push(node);}
  set textContent(s){this.children=[];this.label=s;}
  setAttribute(k,v){this.values[k]=String(v);}
}
const elements={tach:new Mark(),revFill:new Mark(),analogNeedle:new Mark(),revCounter:new Mark()};
globalThis.document={createElementNS:()=>new Mark()};
const update=createRevCounter(key=>elements[key]);
const {revCounter,revFill,tach,analogNeedle}=elements;
const pose=new T.Vector3(), forward=new T.Vector3(0,0,1);
for(const {id} of GAME_CATALOG.cars){
  const {red,half,span}=VEHICLE_DYNAMICS[id];
  const scale=scaleFor(red);
  assert.equal(scale.limit%1000,0);
  assert(scale.limit>red&&scale.limit<=red+1600);
  update(0,red);
  assert.equal(revCounter.dataset.shift,'hold');
  assert.equal(+revFill.values['stroke-dashoffset'],1000);
  assert(Math.abs(scale.angle(0)+106)<.001);
  const marks=tach.children.filter(m=>m.values.class.startsWith('rev-label'));
  assert.deepEqual(marks.map(m=>m.label),Array.from({length:scale.limit/1000+1},(_,n)=>String(n)));
  update(red,red);
  assert.equal(revCounter.dataset.shift,'up');
  assert.equal(analogNeedle.values.transform,'rotate('+scale.red.toFixed(2)+' 132 130)');
  assert(Math.abs(1-revFill.values['stroke-dashoffset']/1000-red/scale.limit)<.00001);
  assert(tach.children.includes(marks[0]),'frame updates should not rebuild dial marks');
  for(const [w,h,right,top] of [[1440,810,573,128],[792,916,560,295],[393,852,377,354],[844,390,440,76]]){
    const camera=new T.PerspectiveCamera(51,w/h,.12,5400);
    camera.position.set(4.05,1.37,-6.96);
    camera.lookAt(0,.76,0);
    const frame=entryFrame(w,h,{right,top});
    frameVehicle(camera,pose,forward,{halfWidth:half,halfLength:span},frame,w,h);
    for(const x of [-half,half])for(const z of [-span,span])for(const y of [0,1.32]){
      const corner=new T.Vector3(x,y,z).project(camera);
      const u=w*(1+corner.x)*.5,v=h*(1-corner.y)*.5;
      assert(u>0&&u<w&&v>0&&v<h,id+' in frame');
      assert(w>h?u>=right:v<=top,id+' clear of entry controls');
    }
    camera.clearViewOffset();
    for (const i of [8,9])assert.equal(camera.projectionMatrix.elements[i],0);
  }
}
delete globalThis.document;
console.log('PASS calibrated RPM dials for all models and entry framing at four viewport sizes');

const {measureSection}=await import('../../../src/presentation/road-profile.mjs');
const hill=measureSection(s=>({y:7+s*.043}),0,2000);
assert.equal(hill.length,2000);
assert(Math.abs(hill.rise-86)<1e-8);
for(const t of [0,.5,1]){
  const point=hill.at(t);
  assert(Math.abs(point.grade-4.3)<1e-7);
  assert(Math.abs(point.relative-86*t)<1e-7);
}
const seam=measureSection(s=>({y:14+5*Math.sin(s*Math.PI/500)}),975,1025);
assert.equal(seam.at(.5).s,1000);
assert(seam.at(.5).grade>3.1 && seam.at(.5).grade<3.15);
assert(!/NaN|Infinity/.test(measureSection(()=>({y:1}),0,20).trace));
console.log('PASS road profile in metres, grade in percent, flat route and wraparound practice');
