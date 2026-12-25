// Real Three scene geometry and measured road heights; no browser/draw claims.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createSpeedFX} from '../../src/render/speed-fx.mjs';
const deck=(z,x)=>.077*z+.021*x;
const track={width:6.2,project:(x,z)=>({s:z,lateral:x,y:deck(z,0),yaw:0}),surfaceY:deck};
const scene=new T.Scene(),fx=createSpeedFX(T,scene,{track});
const marks=scene.getObjectByName('Rear tyre rubber / road-space tracks');
const wakes=scene.getObjectByName('Contact wakes / local moving debris');
const d=(x,z,slip=0,surface='asphalt')=>({x,z,y:deck(z,x),speed:20,yaw:0,vx:0,vz:20,
 s:z,lateral:x,rearScrub:slip,drift:slip,driftAngle:.27*slip,surface});
const sm=(ms,x,z,slip,surf)=>{for(let i=0;i<ms;i++)fx.update(d(x,z+i/3,slip,surf),1/60,true);};
const verts=()=>marks.geometry.getAttribute('position').array;
const n=()=>marks.geometry.drawRange.count/6;
const samples=()=>Array.from({length:n()},(_,i)=>{const p=verts();return Array.from({length:4},(_,j)=>p.slice(i*12+j*3,i*12+j*3+3));});
sm(64,0,0,0);assert.equal(marks.visible,false);assert.equal(n(),0,'normal straight produces no rubber');
sm(66,0,22,.95);const first=samples();assert.ok(first.length>34);
const lanes=new Set();
for(const vs of first){const avgX=vs.reduce((sum,v)=>sum+v[0],0)/4;lanes.add(Math.sign(avgX));
 assert.ok(Math.abs(avgX)>.6&&Math.abs(avgX)<1);const span=Math.abs(vs[0][0]-vs[1][0]);assert.ok(span>=.14&&span<=.25);
 for(const [x,y,z] of vs)assert.ok(Math.abs(y-deck(z,x)-.025)<.0001,'stamp lies on the crowned/sloped road');
 assert.ok(vs[2][2]-vs[0][2]<1);
}
assert.equal(lanes.size,2);const stopping=n();
sm(30,0,44,0);assert.equal(n(),stopping,'no new ink after drift');
sm(60,0,54,.95);const second=samples().slice(stopping);assert.ok(second.every(v=>v[0][2]>51&&v[2][2]-v[0][2]<1),'does not bridge two separate drifts');
fx.reset();for(let i=0;i<30;i++)fx.update({...d(0,i/3,.91),yaw:.58},1/60,true);
for(const vs of samples())for(const [x,y,z] of vs)assert.ok(Math.abs(y-deck(z,x)-.025)<.0001,'yaw relative to uphill grade still grounds both edges');
fx.reset();sm(60,5.65,1,.95);
const shoulder=samples();assert.ok(shoulder.length>10&&shoulder.every(v=>v.every(([x])=>x<track.width)),'only the inboard tyre is still marking');
const beforeGrass=n();sm(25,6.1,21,.95,'grass');assert.equal(n(),beforeGrass);
fx.reset();sm(50,0,0,.98);fx.update(d(0,280,.98),1/60,true);assert.equal(n(),0,'discontinuous reset draws no map-length tyre streak');
sm(1300,0,280.33,.98);assert.equal(n(),384,'hard budget: one mesh / 384 quads for both tyres');
const wrapped=samples();assert.ok(wrapped.every(v=>v[2][2]-v[0][2]<1),'ring wraps without indexing across space');
sm(675,0,714,0);assert.equal(n(),0,'after ten and a half seconds without deposit, GPU draw is gone');
sm(40,0,939,.9);assert.ok(n()>6);fx.update(d(0,950,.9),1/60,false);
assert.equal(n(),0);assert.equal(wakes.visible,false,'reset, pause or reduced effects do not leave ghost marks');
fx.dispose();assert.equal(scene.children.length,0);fx.update(d(0,12,.4),.016,true);
console.log(JSON.stringify({success:true,rearTracks:lanes.size,oneWheelMarks:shoulder.length,discontinuousMarks:false,ringQuads:384,fullDrawTriangles:768,fadeOutSeconds:10.5}));

// Use both shipping cars, including the actual tailpipe registration, not a
// copied shader. Check a brief boost catch, weak sustain, genuine upshift/regen.
const {createCar}=await import('../../src/vehicles/car.mjs');const ports=[];
for(const model of ['930','svj']){
 const s=new T.Scene(),car=await createCar(T,s,{model}),jet=car.root.getObjectByName(model==='930'?'930 | period tailpipe boost plume':'V3 | twin nitro exhaust');
 const geom=jet.geometry,nodes=geom.getAttribute('gasRing'),uv=geom.getAttribute('uv');
 assert.ok(nodes&&uv);const rootAngles=new Set();
 for(let i=0;i<13;i++)rootAngles.add(Math.atan2(nodes.getY(i),nodes.getX(i)).toFixed(3));
 assert.ok(rootAngles.size>=12,'six complete gas rings, not two crossed cards');
 const state={x:0,y:0,z:0,yaw:0,gear:1,speed:22,rpm:4550,throttle:1,boostActive:false,boostAmount:1};
 car.update(state,0);assert.equal(jet.visible,false);const frames=[];
 for(let i=0;i<160;i++){
  state.z+=22/60;state.shifting=i>=60&&i<68;state.shiftDirection=state.shifting?1:0;state.boostActive=i<125;
  car.update(state,1/60);frames.push({visible:jet.visible,power:jet.material.uniforms.flamePower.value,reach:jet.material.uniforms.flameReach.value});
 }
 const hi=(a,b)=>Math.max(...frames.slice(a,b).map(q=>q.power));
 const peak=hi(0,12),hold=hi(35,59),shift=hi(60,76);assert.ok(peak>.52&&peak>hold*4.2&&shift>hold*3.3);
 assert.ok(frames[159].visible===false&&frames.every(q=>q.reach<.57));
 ports.push({model,boostAttack:+peak.toFixed(3),sustain:+hold.toFixed(3),upshift:+shift.toFixed(3),nozzleOrigin:[geom.getAttribute('position').getX(0),geom.getAttribute('position').getY(0),geom.getAttribute('position').getZ(0)].map(n=>+n.toFixed(3))});
}
console.log(JSON.stringify({success:true,tailpipes:ports}));
