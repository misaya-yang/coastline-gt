import { archiveURL } from '../support/archive-paths.mjs';
// Chassis discrimination at an equal, actually attained 115 km/h. This is a
// controller replay, not an assertion that a production car has these figures.
// Optional first argument: an older source directory; compare driving *paths*
// as well as slip (not cosmetic quaternion/particles). Run with e.g.
// node test-axle-character.mjs ../base
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as current from '../../src/driving/physics.mjs';
const dt=1/120,D=180/Math.PI;
const arena={length:1e6,width:1e4,sample:s=>({s,x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false};
const rounded=v=>Number(v.toFixed(3));
function approach(create,id,kmh=115){
  const car=create(arena,{model:id,inputTelemetry:true}),s=car.state;
  for(let i=0;i<3600&&s.speed*3.6<kmh;i++)car.update(dt,{throttle:1,digitalSteer:true});
  assert(s.speed*3.6>=kmh&&s.speed*3.6<kmh+.5,'car must earn its entry speed, not teleport');
  return car;
}
function flick(create,id,sign){
  const c=approach(create,id),s=c.state,startKmh=s.speed*3.6,ret={};
  let peak=0,stable=0;
  for(let i=0;i<256;i++){
    c.update(dt,{steer:i<67?sign:i<136?-sign:0,handbrake:i>=8&&i<53,throttle:i<67?.64:.39,digitalSteer:true});
    const slip=-sign*D*s.driftAngle,path=-sign*D*Math.atan2(s.vx,s.vz);
    if(i<67)peak=Math.max(peak,slip);
    if(i===20)ret.earlyPathDeg=path;
    if(i===52)ret.scrubKmh=startKmh-s.speed*3.6;
    if(i===66){ret.arcDeg=path;ret.peakDeg=peak;}
    if(i>=67){
      stable=Math.abs(slip)<3?stable+1:0;
      if(stable===12&&!ret.catchSec)ret.catchSec=(i-66-11)*dt;
    }
  }
  return ret;
}
function turn(create,id,mode,sign){
  const c=approach(create,id),s=c.state;let start;
  for(let i=0;i<180;i++){
    c.update(dt,{steer:sign*.8,throttle:i<90||mode==='drive'?.78:0,brake:i>=90&&mode==='trail'?.32:0,digitalSteer:true});
    if(i===89)start=-sign*Math.atan2(s.vx,s.vz)*D;
  }
  return {arc:-sign*Math.atan2(s.vx,s.vz)*D-start,frontDrive:s.frontDriveShare,frontLoad:s.frontLoad,
    work:[s.frontTyreWork,s.rearTyreWork],rearslip:-sign*s.driftAngle*D};
}
function spool(create,id){
  const c=approach(create,id),s=c.state;
  for(let i=0;i<200;i++)c.update(dt,{throttle:0});
  let early,late;
  for(let i=0;i<90;i++){
    c.update(dt,{throttle:1});
    if(i===20)early=s.boostPressure;
    if(i===78)late=s.boostPressure;
  }
  return {early,late};
}
// No Shift event at all: a second-gear exit under power, then lift. This
// distinguishes spontaneous powered oversteer from a timed handbrake trick.
function hairpinExit(id,gas,sign){
  const c=approach(current.createVehicle,id,79.2),s=c.state;
  let wheel=0,angle=0;
  for(let i=0;i<300;i++){
    const throttle=i<85?.32:i<227?gas:.18;
    c.update(dt,{digitalSteer:true,steer:sign*Math.min(1,i/18),throttle});
    if(i>=85&&i<227){wheel=Math.max(wheel,s.driveWheelspin);angle=Math.max(angle,Math.abs(s.driftAngle)*D);}
  }
  return {wheel,angle,afterLift:s.driveWheelspin};
}
const ids=Object.keys(current.VEHICLE_DYNAMICS),rows={};
for(const id of ids){
  const a=flick(current.createVehicle,id,1),left=flick(current.createVehicle,id,-1);
  assert.deepEqual(a,left,id+' mirrored flick changes sign but not strength');
  const modes=['drive','lift','trail'].map(mode=>{
    const t=turn(current.createVehicle,id,mode,1);
    assert.deepEqual(t,turn(current.createVehicle,id,mode,-1),id+' no preferred side in '+mode);return t;
  });
  const [p,l,b]=modes;
  assert(b.arc>p.arc&&b.frontLoad>p.frontLoad+.045,id+' trail braking loads front and turns actual path more');
  assert(modes.every(x=>x.work.every(n=>Number.isFinite(n)&&n>=0)),'finite front/rear wheel-load telemetry');
  assert(a.catchSec>=.18&&a.catchSec<=.55&&a.arcDeg>5.5&&a.peakDeg>=8&&a.peakDeg<23,id+' readable, catchable drift');
  const boost=spool(current.createVehicle,id);
  if(id==='svj'||id==='r8'||id==='gt3')assert.deepEqual(boost,{early:0,late:0},id+' NA engine has no fictional turbo spool');
  else assert(boost.late>boost.early+.45&&boost.late<1,id+' throttle reapplication winds turbine back up');
  if(current.VEHICLE_DYNAMICS[id].layout==='AWD')assert(p.frontDrive>l.frontDrive+.01&&p.frontDrive<.5,id+' coupling reacts to rear work');
  else assert.equal(p.frontDrive,0,id+' rear drive never secretly pulls with the front axle');
  const hot=hairpinExit(id,1,1),measured=hairpinExit(id,.64,1);
  assert.deepEqual(hot,hairpinExit(id,1,-1),id+' mirrored power slide');
  assert(hot.afterLift<.006&&measured.wheel===0&&hot.angle<15,id+' release the pedal to settle without auto-steer or a spin');
  rows[id]={...a,noHandbrakeDeg:hot.angle,featherDeg:measured.angle,liftGainDeg:l.arc-p.arc,trailGainDeg:b.arc-p.arc,throttleClutch:p.frontDrive,
    coastClutch:l.frontDrive,frontBrakeLoad:b.frontLoad,earlySpool:boost.early};
}
const range=key=>Math.max(...Object.values(rows).map(r=>r[key]))-Math.min(...Object.values(rows).map(r=>r[key]));
const spread=range('peakDeg');
assert(spread>7.9,'fleet cannot collapse back to one normalized drift');
assert(rows.f40.peakDeg>rows.chiron.peakDeg+7.8&&rows.amggt.peakDeg>rows.gtr.peakDeg+4,'RWD power oversteer vs heavy AWD game calibrations');
assert(rows.gt3.earlyPathDeg>rows.chiron.earlyPathDeg*1.55,'track special turns in; heavy hypercar builds yaw more slowly');
assert(rows.gt3.trailGainDeg>rows.amggt.trailGainDeg+.65,'rear-engine GT3 digs into trail braking');
assert(rows.r8.throttleClutch>rows.gtr.throttleClutch+.01&&rows.chiron.throttleClutch>rows.r8.throttleClutch+.07,'three distinct AWD torque paths');
assert(rows.f40.earlySpool<rows.amggt.earlySpool-.10,'old twin turbo relights slower than the modern front-mid twin turbo');
assert(rows.f40.noHandbrakeDeg>rows.f40.featherDeg+5.7&&rows.amggt.noHandbrakeDeg>rows.amggt.featherDeg+5.2,'full throttle can break rear traction without Shift');
assert(rows.gt3.noHandbrakeDeg<rows.f40.noHandbrakeDeg-3&&rows.chiron.noHandbrakeDeg<rows.gt3.noHandbrakeDeg-1,'track tyres and driven front axle are meaningfully more composed');
if(process.argv[2]){
  const old=await import(archiveURL('src/driving/physics.mjs',process.argv[2])),base={};
  for(const id of ids)base[id]=flick(old.createVehicle,id,1);
  const xs=Object.values(base).map(r=>r.peakDeg),oldSpread=Math.max(...xs)-Math.min(...xs);
  assert(spread>oldSpread*2,'new spread at least doubles under identical driving input');
  // A handbrake slide must not gain speed or bend the velocity less than V8
  // while the body shell turns. Measure separately from the change in angle.
  for(const id of ids){
    assert(rows[id].scrubKmh>=base[id].scrubKmh-.015,id+' no extra speed through slide');
    assert(rows[id].arcDeg>=base[id].arcDeg-.07,id+' no loss of actual path authority');
  }
  for(const id of ['930','svj']){
    // Deterministic V8 leaderboard compatibility, including off-road, braking,
    // nitro, countersteering and the shoulder. Compare actual trajectory.
    const road={...arena,width:12};
    const a=current.createVehicle(road,{model:id,autoRecover:false}),b=old.createVehicle(road,{model:id,autoRecover:false});
    for(let i=0;i<9600;i++){
      const n=i%720,input={digitalSteer:i%2880<1440,steer:n<190?0:n<320?.84:n<410?-.7:n<445?.52:0,throttle:n<370?1:.44,
        brake:n>=440&&n<540?.57:0,handbrake:n>=201&&n<238,boost:n>=550&&n<627};
      const p=a.update(dt,input),r=b.update(dt,input);
      for(const field of ['x','y','z','yaw','speed','vx','vz','gear','driftAngle','boostReserve','roll','frontScrub','rpm'])
        assert.equal(p[field],r[field],id+' preserve V8 '+field+' @'+i);
    }
  }
  console.log('paired V8 to V9 same-speed drift-angle spread: '+rounded(oldSpread)+'° → '+rounded(spread)+'°; old 930/SVJ driving tapes exact.');
}
console.log(JSON.stringify(rows,(_,v)=>typeof v==='number'?rounded(v):v));
console.log('PASS actual torque transfer/lift/trail-brake, independent axle work, eight mirrored flicks, countersteer recovery and forced-induction response');
