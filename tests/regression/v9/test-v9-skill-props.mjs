import { archiveURL } from '../../support/archive-paths.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createSkillProps,createCarHeatFX} from '../../../src/render/skill-props.mjs';
const root=process.env.V9_ROOT?pathToFileURL(resolve(process.env.V9_ROOT)+'/'):new URL('../../../',import.meta.url);
const T=await import(archiveURL('vendor/three/build/three.module.js',root)),{createTrack}=await import(archiveURL('src/world/track.mjs',root)),{createCar}=await import(archiveURL('src/vehicles/car.mjs',root));
const reports=[],effects=[];
const state=(m,along,cross=0,dy=0,extra={})=>Object.freeze({x:m.x+Math.sin(m.yaw)*along+Math.cos(m.yaw)*cross,z:m.z+Math.cos(m.yaw)*along-Math.sin(m.yaw)*cross,yaw:m.yaw,y:m.y+dy,speed:48,...extra});
for(const circuitId of ['ginestre','alpine','desert','city','forest','akina','bayin']){
 const scene=new T.Scene(),track=createTrack(T,null,{circuitId}),width=1.82,props=createSkillProps(T,scene,track,{footprint:{width,length:4.31}});
 assert.ok(props.markers.length>=9);assert.equal(props.root.children.length,2);
 assert.ok(props.root.children.every(m=>m.isInstancedMesh&&m.geometry.getAttribute('position').count>150&&m.geometry.getAttribute('color').count===m.geometry.getAttribute('position').count));
 assert.equal(new Set(props.markers.map(m=>m.id)).size,props.markers.length);
 let tight=Infinity,flyingMax=0,landingMax=0,total=0;const mat=new T.Matrix4(),p=new T.Vector3();
 for(const m of props.markers){
  assert.ok(Math.abs(m.lateral)>track.width+.20);
  for(const f of track.barrierFaces(m.s))if(f.side===m.side)tight=Math.min(tight,f.inner-Math.abs(m.lateral)-m.radius);
  const sceneBatch=props.root.children.find(b=>b.name.includes(m.kind==='cone'?'cones':'delineators'));
  const index=props.markers.filter(x=>x.kind===m.kind).indexOf(m);
  const start=state(m,-5),end=state(m,+5);
  props.reset(start);sceneBatch.getMatrixAt(index,mat);const startMatrix=mat.clone();const events=[];
  // Both end point boxes are clear. Only a swept metric footprint may score.
  assert.equal(props.update(end,.14,e=>events.push(e)),1,circuitId+' tunneled past '+m.id);
  assert.equal(events.length,1);assert.equal(events[0].kind,m.kind);assert.equal(events[0].id,m.id);assert(events[0].points>0);
  assert.equal(props.hitCount,1);assert.equal(props.flyingCount,1);
  for(let i=0;i<55;i++){props.update(end,.025,e=>events.push(e));sceneBatch.getMatrixAt(index,mat);p.setFromMatrixPosition(mat);
   flyingMax=Math.max(flyingMax,p.y-m.y);assert.ok(p.y-m.y<1.7);assert(Math.hypot(p.x-m.x,p.z-m.z)<3.5);}
  assert.equal(props.flyingCount,0);assert(!mat.equals(startMatrix));landingMax=Math.max(landingMax,Math.hypot(p.x-m.x,p.z-m.z));
  props.update(start,.14,e=>events.push(e));assert.equal(events.length,1,'reverse farming');
  // Body corner grazes with the measured half width; body center never hits marker.
  props.reset(state(m,-5,width/2+m.radius-.06));props.update(state(m,+5,width/2+m.radius-.06),.14);assert.equal(props.hitCount,1,'edge of footprint');
  props.reset(state(m,-5,width/2+m.radius+.06));props.update(state(m,+5,width/2+m.radius+.06),.14);assert.equal(props.hitCount,0,'near miss');
  props.reset(state(m,-5,0,.78,{airborne:true,groundClearance:.78}));props.update(state(m,5,0,.78,{airborne:true,groundClearance:.78}),.14);assert.equal(props.hitCount,0,'low jump above marker');
  props.reset(state(m,-5,0,4));props.update(state(m,+5,0,4),.14);assert.equal(props.hitCount,0,'bridge overflight');
  props.reset(state(m,-48));props.update(state(m,48),.02);assert.equal(props.hitCount,0,'teleport across map');
  props.reset(start);sceneBatch.getMatrixAt(index,mat);assert(mat.equals(startMatrix));props.update(end,.14);assert.equal(props.hitCount,1,'fresh restart');
  props.relocate(start);props.update(end,.14,e=>{throw Error('manual reset farming '+e.id);});assert.equal(props.hitCount,1);
  total++;
 }
 assert(tight>.17,circuitId+' rail margin '+tight);
 reports.push({circuitId,markers:total,cones:props.markers.filter(m=>m.kind==='cone').length,minimumRailMarginM:+tight.toFixed(3),peakArcM:+flyingMax.toFixed(3),maxThrowM:+landingMax.toFixed(3),drawBatches:props.root.children.length});
 props.dispose();assert.equal(scene.children.length,0);
}
for(const model of ['930','svj','f40','gt3','chiron','r8','amggt','gtr']){
 const scene=new T.Scene(),car=await createCar(T,scene,{model}),fx=createCarHeatFX(T,car);assert.equal(car.model,model);
 assert.equal(fx.stats.rings,4);assert.equal(fx.stats.ports,({930:1,svj:2,f40:3,gt3:2,chiron:4,r8:2,amggt:2,gtr:4})[model]);
 let rings=[],flames=[];car.root.traverse(o=>{if(o.name==='Visual | rotor heat annulus')rings.push(o);if(o.name==='Visual | momentary shift afterfire')flames.push(o);});assert.equal(rings.length,4);
 assert(rings.every(r=>r.parent.name.endsWith('steering pivot')&&r.material.depthWrite===false));assert(flames.every(f=>f.parent.parent&&f.geometry.getAttribute('position').count>12));assert.ok(![...rings,...flames].some(f=>f.visible)); assert.equal(flames.length,fx.stats.ports);
 function step(n,opts={}){for(let i=0;i<n;i++)fx.update(Object.freeze({speed:42,brake:0,throttle:.92,rpm:6700,redline:8100,...opts}),.02);}
 step(90,{speed:0,brake:1});assert.equal(fx.stats.heat,0);
 step(140,{brake:.94});assert(fx.stats.heat>.70&&fx.stats.hotRings===4,model+' brake work');
 const hot=fx.stats.heat,front=rings.find(r=>r.parent.name.startsWith('front')),rear=rings.find(r=>r.parent.name.startsWith('rear'));assert(front.material.opacity>rear.material.opacity);
 step(1,{shifting:true,shiftDirection:1});assert.equal(fx.stats.pulses,1);assert(flames.every(f=>f.visible));
 step(20,{shifting:true,shiftDirection:1});assert.equal(fx.stats.pulses,1);assert(flames.every(f=>!f.visible));
 step(30);step(1,{shifting:true,shiftDirection:1,boostActive:true});assert.equal(fx.stats.pulses,1,'no doubling nitro');
 step(30);step(1,{throttle:.02});assert.equal(fx.stats.pulses,2);step(30,{throttle:.02});assert(flames.every(f=>!f.visible));
 step(1250,{throttle:0});assert.equal(fx.stats.hotRings,0);
 effects.push({model,rotors:rings.length,ports:flames.length,hot:+hot.toFixed(3),shiftPulseMs:115});
 fx.reset();assert.equal(fx.stats.pulses,0);assert.equal(fx.stats.heat,0);assert(![...rings,...flames].some(f=>f.visible));fx.dispose();assert([...rings,...flames].every(o=>o.parent===null));
}
console.log(JSON.stringify({circuits:reports,models:effects},null,2));
