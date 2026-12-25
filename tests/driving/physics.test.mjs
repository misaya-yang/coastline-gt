import assert from 'node:assert/strict';
import {createVehicle} from '../../src/driving/physics.mjs';
const tau=Math.PI*2;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const mod=(x,m)=>(x%m+m)%m;
function straight(rails=true){
 const L=1e6;
 return {width:6.2,length:L,sample:s=>({x:0,y:0,z:s,yaw:0}),
   project:(x,z)=>({s:mod(z,L),lateral:x,y:0,yaw:0}),hasRail:()=>rails};
}
function circle(r){
 const L=tau*r;
 return {width:6.2,length:L,sample(s){const u=s/r;return {x:r*(1-Math.cos(u)),y:0,z:r*Math.sin(u),yaw:wrap(u)}},
 project(x,z){const u=Math.atan2(z,r-x);return {s:mod(u*r,L),lateral:r-Math.hypot(r-x,z),y:0,yaw:u}},hasRail:()=>true};
}
const run=(v,seconds,input,hz=90)=>{for(let i=0;i<Math.round(seconds*hz);i++) v.update(1/hz,typeof input==='function'?input(i):input);return v.state};
function finite(s) {for(const k of ['x','y','z','yaw','speed','s','lateral','steer','gear','rpm','slip','impact','accel']) assert.ok(Number.isFinite(s[k]),k);}
const road=straight();
const car=createVehicle(road), same=car.state;
run(car,4,{throttle:1});
assert.ok(car.state.speed>26 && car.state.speed<42,'power launch');
assert.ok(car.state.gear>=2);
const speedBefore=car.state.speed;
run(car,1,{brake:1});
assert.ok(car.state.speed<speedBefore-10,'primary brake');
run(car,6,{brake:1});
assert.ok(car.state.speed< -3 && car.state.gear===-1,'reverse after a stop');
run(car,4,{throttle:1});
assert.ok(car.state.speed>1 && car.state.gear>0,'brake to drive');
car.reset(444);assert.equal(same,car.state);assert.equal(car.state.s,444);assert.equal(car.state.speed,0);
const a=createVehicle(road),b=createVehicle(road);
run(a,8,{throttle:1},30);run(b,8,{throttle:1},144);
assert.ok(Math.abs(a.state.speed-b.state.speed)<1e-6 && Math.abs(a.state.z-b.state.z)<1e-6,'frame-rate-independent');
const d=createVehicle(road);run(d,4,{throttle:1});
run(d,.23,{steer:1,throttle:.5});assert.ok(d.state.steer>0&&d.state.yaw<0&&d.state.x<0,'screen-right turn with +Z-forward');
let impact=0, maxOff=0;for(let i=0;i<420;i++){d.update(1/90,{steer:1,throttle:.8});impact=Math.max(impact,d.state.impact);maxOff=Math.max(maxOff,Math.abs(d.state.lateral));}
assert.ok(impact>.08,'rail pulse');assert.ok(maxOff<road.width+1.6,'rail stops escape');finite(d.state);
const offTrack=straight(false);
offTrack.groundY=()=>-3;
const off=createVehicle(offTrack);run(off,3,{throttle:1});let grass=false, low=false;for(let i=0;i<390;i++){off.update(1/90,{steer:1,throttle:.60});grass||=off.state.surface==='grass';low||=off.state.y<-2;}assert.ok(grass&&low,'rail gap and terrain');
const noHand=createVehicle(straight(false)), hBrake=createVehicle(straight(false));
for(const v of [noHand,hBrake]) run(v,4,{throttle:1});
run(noHand,.85,{steer:.72});run(hBrake,.85,{steer:.72,handbrake:true});
assert.ok(Math.abs(hBrake.state.yaw)>Math.abs(noHand.state.yaw)*1.10,'handbrake gives tail rotation');
assert.ok(hBrake.state.slip>noHand.state.slip,'tyre slip observable');
const circ=circle(92), circCar=createVehicle(circ);circCar.reset(circ.length-12);
let crossed=false,maxDev=0;
for(let i=0;i<90*39;i++) {
 const q=circCar.state,p=circ.sample(q.s+7+Math.abs(q.speed)*.33);
 const targetYaw=Math.atan2(p.x-q.x,p.z-q.z);
 // Look-ahead follower tests the game car, not a spline-bound shortcut.
 const error=wrap(q.yaw-targetYaw);
 circCar.update(1/90,{steer:Math.max(-1,Math.min(1,error*(1.70+.012*Math.abs(q.speed)))),throttle:q.speed<23?.65:.15});
 if(q.s<50)crossed=true;maxDev=Math.max(maxDev,Math.abs(q.lateral));
}
assert.ok(crossed,'seam');assert.ok(maxDev<4.8,`stable high-speed radius, lateral ${maxDev}`);finite(circCar.state);
const sim=createVehicle(straight(false));let seed=17;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
for(let i=0;i<14500;i++){sim.update(1/120,{steer:Math.sin(i*.006)*.8,throttle:rng(),brake:rng()<.18?1:0,handbrake:rng()<.03});finite(sim.state);}
assert.equal(sim.update(NaN,{}),sim.state);
console.log('PASS: launch/shifting, brake/reverse, stable reset, 30–144 Hz equivalence, right steering, barriers, open grass and height, handbrake, circuit seam/line, 14500-frame stress.');

// Regression on the game's actual 2.46 km circuit: identical manoeuvres on a
// left corner and a right corner. First drive the car to the entry at 79 km/h;
// no initial speed injection, teleporting onto a curve, or path-constrained car.
const [{createTrack},THREE]=await Promise.all([import('../../src/world/track.mjs'),import('../../vendor/three/build/three.module.js')]);
const real=createTrack(THREE,null);
const symmetric=x=>Math.max(-1,Math.min(1,x));
function follow(q,target=21){
 const aim=real.sample(q.s+9+.28*Math.abs(q.speed));
 const desired=Math.atan2(aim.x-q.x,aim.z-q.z);
 return {steer:symmetric(wrap(q.yaw-desired)*3.2),throttle:q.speed<target?.73:.18,brake:q.speed>target+1?.32:0};
}
function driftCorner(entry,digital=false) {
 const car=createVehicle(real);car.reset(entry-105);
 const q=car.state;let i=0;
 while(q.s<entry&&i++<2000)car.update(1/120,follow(q));
 assert.ok(q.s>=entry&&q.speed>18,'reached entry on actual track');
 const sign=-Math.sign(wrap(real.sample(entry+22).yaw-real.sample(entry+2).yaw));
 const approachKmh=q.speed*3.6;
 let peakDegrees=0,peakImpact=0,maxOffset=0,framesOverTen=0,releaseKmh=0,
    recovered=0,below=0,postReleaseDegrees=0,overshoot=0;
 for(let j=0;j<630;j++){
  const t=j/120;
  let k=t<.54?{steer:sign*.96,throttle:.44,handbrake:true}:t<1.07?{steer:sign*.25,throttle:.77}:follow(q,23);
  if(t>=1.07&&t<1.51)k={steer:symmetric(k.steer-sign*.39),throttle:.35};
  if(digital&&t<1.75) {
   // Full opposite steer for 680 ms: longer than the moment the car first
   // comes back into line. It must not start a second, opposite drift.
   k=t<.54?{steer:sign,throttle:.44,handbrake:true}
     :t<1.07?{steer:j%12<4?sign:0,throttle:.77}
     :{steer:-sign,throttle:.35};
   k.digitalSteer=true;
  }
  car.update(1/120,k);const a=Math.abs(q.driftAngle)*180/Math.PI;
  if(t<1.10){peakDegrees=Math.max(peakDegrees,a);if(a>=10)framesOverTen++;postReleaseDegrees=a;}
  if(t>=1.07&&!recovered){below=a<3?below+1:0;if(below>=17)recovered=t-1.07-16/120;}
  if(j===65)releaseKmh=q.speed*3.6;
  if(t>=1.07&&t<1.75)overshoot=Math.max(overshoot,q.driftAngle*sign*180/Math.PI);
  peakImpact=Math.max(peakImpact,q.impact);maxOffset=Math.max(maxOffset,Math.abs(q.lateral));
 }
 assert.ok(peakDegrees>17&&peakDegrees<42,'controllable breakaway, not snapping/spinning');
 assert.ok(postReleaseDegrees>10&&framesOverTen/120>.43,'throttle sustains slide after tugging handbrake');
 assert.ok(releaseKmh/approachKmh>.77&&releaseKmh<approachKmh,'speed scrub, not instant reset');
 assert.ok(recovered>0&&recovered<1.55,'restores <=3 deg for >=.14s with countersteer');
 assert.ok(maxOffset<real.width&&peakImpact<.02,'drift test stays on track, no barrier assist');
 if(digital)assert.ok(overshoot<6,'opposite lock must not cause a second slide');
 return {control:digital?'keyboard':'analog',cornerM:entry,entryKmh:+approachKmh.toFixed(1),releaseKmh:+releaseKmh.toFixed(1),
  peakDegrees:+peakDegrees.toFixed(1),highSlipSeconds:+(framesOverTen/120).toFixed(2),
  recoverTo3DegreesSeconds:+recovered.toFixed(2),countersteerOvershootDegrees:+overshoot.toFixed(2),maxLateralM:+maxOffset.toFixed(2),impact:peakImpact};
}
console.log('Actual circuit skid / recovery:',[driftCorner(632),driftCorner(1160),driftCorner(632,true),driftCorner(1160,true)]);

// At-speed straight-line precision on the *actual* circuit. Approach control
// is identical for every run. Compare to a clean coast/no-input reference so
// preceding bend and initial yaw don't count toward the steering response.
const radToDeg=x=>x*180/Math.PI;
function roadTap(gain,seconds,steer=1,digital=true){
 const car=createVehicle(real);car.reset(0);
 const q=car.state;let i=0,y0=0,speed0=0;
 while(q.s<80&&i++<2000){
  const u=q.speed,aim=real.sample(q.s+8+u*.37),a=Math.atan2(aim.x-q.x,aim.z-q.z);
  car.update(1/120,{steer:symmetric(wrap(q.yaw-a)*2.3),throttle:u<150/3.6?1:.15,brake:u>150/3.6+1?.44:0});
 }
 assert.ok(q.speed*3.6>=125,'reached the real-road high-speed checkpoint');
 y0=q.yaw;speed0=q.speed*3.6;
 let settle=-1,safeFrames=0,impact=0;
 for(let j=0;j<=Math.round((seconds+.57)*120);j++){
  const t=j/120;
  car.update(1/120,{steer:t<seconds?steer:0,throttle:.30,digitalSteer:digital,steeringGain:gain});
  impact=Math.max(impact,q.impact);
  if(t>=seconds){
   safeFrames=radToDeg(Math.abs(q.yawRate))<1.7?safeFrames+1:0;
   if(safeFrames>=12&&settle<0) settle=Math.max(0,t-seconds-11/120);
  }
 }
 return {degrees:radToDeg(wrap(q.yaw-y0)),lateral:q.lateral,settle,impact,speed0};
}
const baseTap=roadTap(1,.10,0),baseHeld=roadTap(1,.59,0);
const digitalMetrics=[.77,1,1.14].map(gain=>{
 const tap=roadTap(gain,.10,-1),held=roadTap(gain,.59,-1);
 const delta=Math.abs(tap.degrees-baseTap.degrees),hold=Math.abs(held.degrees-baseHeld.degrees);
 assert.ok(delta>.25&&delta<1.5,'100 ms tap should move the car, not swing it across a lane');
 assert.ok(tap.settle>=0&&tap.settle<.19,'released keyboard tap settles without steering tail');
 assert.ok(hold>7&&hold<15&&held.impact===0,'sustained keyboard hold retains real steering authority');
 return {mode:gain===.77?'smooth':gain===1?'balanced':'sharp',entryKmh:+tap.speed0.toFixed(1),tapDegrees:+delta.toFixed(2),
  tapOffsetM:+(tap.lateral-baseTap.lateral).toFixed(2),settleSeconds:+tap.settle.toFixed(2),heldDegrees:+hold.toFixed(2)};
});
assert.ok(digitalMetrics[0].tapDegrees<digitalMetrics[1].tapDegrees&&digitalMetrics[1].tapDegrees<digitalMetrics[2].tapDegrees,'presets ordered by initial steering authority');
assert.deepEqual(roadTap(.77,.10,-.3,false),roadTap(1.14,.10,-.3,false),'keyboard sensitivity cannot alter analog stick response');
console.log('100 ms taps / 590 ms holds:',digitalMetrics);

// Three-state keyboard driver with one decision per 100 ms, not a stream of
// fabricated analog axis values or sub-frame taps. The road-following logic
// here is only a fixture; the game's keyboard is open-loop under player input.
function threeLaps(mode='analog',pace=1) {
 const digital=mode!=='analog',gain=mode==='smooth'?.77:mode==='sharp'?1.14:1;
 const car=createVehicle(real);car.reset(0);
 let distance=0,hits=0,offRoad=0,peak=0,ss=0,dt=1/120,cmd=0;
 for(let i=0;i<120*330;i++){
  const q=car.state,u=Math.max(0,q.speed),aim=real.sample(q.s+(digital?9+.52*u:10+.32*u));
  const desire=Math.atan2(aim.x-q.x,aim.z-q.z),error=wrap(q.yaw-desire);
  let target=66*pace,steer=symmetric(error*2.6);
  for(let d=0;d<190;d+=6){
   const curve=Math.abs(wrap(real.sample(q.s+d+3).yaw-real.sample(q.s+d-3).yaw))/6;
   target=Math.min(target,Math.sqrt(Math.min(66*66,(digital?9.9:10.5)*pace*pace/Math.max(.0001,curve))+19.5*d));
   if(pace>1&&curve>.048)target=Math.min(target,Math.sqrt(15.1*15.1+14*d));
  }
  if(digital){
   if(i%12===0)cmd=Math.abs(error)>(.009+.006*Math.min(2,u/35))?Math.sign(error):0;
   steer=cmd;
  }
  const s=q.s;
  car.update(dt,{steer,digitalSteer:digital,steeringGain:gain,steeringPreset:mode,throttle:q.speed<target?1:0,brake:Math.min(1,Math.max(0,(q.speed-target-.2)*.36))});
  const ds=mod(q.s-s+real.length*.5,real.length)-real.length*.5;assert.ok(Math.abs(ds)<4,'no teleport or respawn in fast laps');distance+=ds;
  hits+=q.impact>.07?1:0;offRoad+=Math.abs(q.lateral)>real.width?1:0;ss+=q.lateral*q.lateral;peak=Math.max(peak,q.speed);
  if(distance>real.length*3+.6){
   const rms=Math.sqrt(ss/(i+1));
   assert.equal(hits,0,'no rail contacts over 3 fast laps');assert.equal(offRoad,0,'no road departures');assert.ok(peak*3.6>190&&rms<1.8,'speed and line control at high speed');
   return {control:mode,pace,laps:3,peakKmh:+(peak*3.6).toFixed(1),trackingRmsM:+rms.toFixed(2),trackDepartureFrames:offRoad,impactFrames:hits};
  }
 }
 assert.fail('did not complete 3 laps before timeout');
}
console.log('Fast laps:',[threeLaps(),threeLaps('smooth'),threeLaps('balanced'),threeLaps('sharp'),threeLaps('balanced',1.2)]);
