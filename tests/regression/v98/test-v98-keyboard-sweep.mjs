// Real routes, fixed stopwatch commands. No steering feedback, target speed
// controller or pose injection after the stationary start.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';

const hz=120,dt=1/hz;
const routes=[
  {circuitId:'yunling',layout:'classic',start:133,apex:400,dry:7.4,wet:7.9},
  {circuitId:'bayin',layout:'grand',start:149,apex:412,dry:7.3,wet:7.7},
];
const tick=seconds=>Math.round(seconds*hz);
function launch(track,start,weather){
  const c=createVehicle(track,{model:'f40',weather,roadsidePosts:true});
  c.reset(start);
  return c;
}

for(const {circuitId,layout,start,apex,dry,wet} of routes){
  const track=createTrack(T,null,{circuitId,layout});
  for(const weather of ['clear','rain'])for(const reaction of [-.2,0,.2]){
    // W to the approach, one sustained D, one press of S. Coast through
    // the turn, release D and open the throttle as the road straightens.
    const c=launch(track,start,weather),q=c.state;
    const letGo=tick(weather==='rain'?wet:dry),brake=letGo+tick(.3);
    const release=brake+tick(weather==='rain'&&circuitId==='yunling'?1.3:1.2);
    const exit=release+tick(2.8),turn=letGo+tick(reaction);
    let apexSpeed=null,entrySpeed=null;
    for(let i=0;i<tick(18)&&q.s<apex+42;i++){
      c.update(dt,{digitalSteer:true,roadSteering:true,
        throttle:i<letGo||i>=exit,steer:i>=turn&&i<exit?1:0,brake:i>=brake&&i<release});
      if(i===letGo-1)assert.ok(q.speed*3.6>(weather==='rain'?138:147),'actual approach speed');
      if(i===release)entrySpeed=q.speed*3.6;
      if(q.s>=apex&&apexSpeed===null)apexSpeed=q.speed*3.6;
      assert.ok(q.onCourse&&!q.impact&&!q.postHits&&!q.drifting,
        `${circuitId}/${weather} D offset ${reaction}s at ${q.s.toFixed(1)} m`);
    }
    assert.ok(q.s>=apex+42&&entrySpeed>89&&entrySpeed<101&&apexSpeed>80&&apexSpeed<96);
    assert.ok(q.speed*3.6>88&&q.speed*3.6<101,'settled exit under power');
    const path=Math.atan2(q.vx,q.vz)-q.roadYaw;
    assert.ok(Math.abs(Math.atan2(Math.sin(path),Math.cos(path)))<.12,'velocity follows the open road');
  }

  // From the same unsteered approach, a simultaneous D + handbrake input
  // signals a deliberate slide. The digital rack must leave its recovery
  // to the player, including the subsequent opposite-lock correction.
  const a=launch(track,start,'clear'),b=launch(track,start,'clear');
  let peak=0;
  for(let i=-tick(dry);i<150;i++){
    const input={digitalSteer:true,roadSteering:false,throttle:1,handbrake:i>=0&&i<36,
      steer:i<0?0:i<57?1:i<86?0:-1};
    const raw=a.update(dt,input),assisted=b.update(dt,{...input,roadSteering:true});
    for(const field of ['x','z','yaw','steer','speed','driftAngle'])assert.equal(assisted[field],raw[field]);
    peak=Math.max(peak,Math.abs(raw.driftAngle));
    assert.ok(!raw.impact&&raw.onCourse);
  }
  assert.ok(peak>.20&&Math.abs(b.state.driftAngle)<.055,'intentional flick, then a real catch');
}
console.log('Two real right-hand sweepers, 12 timed keyboard approaches and unrestricted handbrake recovery.');

// A final corner tangent at the lap seam used to aim the stationary grid
// into the barriers even on a visible launch straight. Once rolling there
// is no assistance without a steering input.
for(const circuitId of ['akina','bayin','alpine','desert','ginestre','forest','yunling']){
  const track=createTrack(T,null,{circuitId}),car=launch(track,8,'clear');
  const tangent=track.sample(8).yaw;
  const q=car.reset(8,{startingGrid:true});
  if(['ginestre','forest','yunling'].includes(circuitId)){
    assert.equal(q.yaw,tangent,'keep a genuine opening bend');
    continue;
  }
  const initial=q.yaw;
  for(let i=0;i<tick(8)&&q.s<170;i++){
    car.update(dt,{throttle:1,digitalSteer:true,roadSteering:true});
    assert.equal(q.steer,0);
    assert.ok(!q.impact&&q.onCourse&&Math.abs(q.yaw-initial)<.0001);
  }
  assert.ok(q.s>=170);
  assert.equal(car.reset(8,{refillBoost:false}).yaw,tangent,'never aim a recovery down the road');
}

// One actual coast sweeper. A deliberate lift and unwinding the wheel let a
// fast line through. Turning in earlier with the same exit inputs runs wide.
const coast=createTrack(T,null,{circuitId:'ginestre'});
function coastLine(lift){
  const car=launch(coast,8,'clear'),q=car.state;
  let apex,off=false;
  for(const [seconds,throttle,steer] of [[5.1,1,0],[.3,1,1],[1.5,1,0],[1.1,1,1],
    [lift,0,1],[2,1,-1],[lift===.8?1:1.1,0,-1],[.45,0,1],[.75,1,0]]){
    for(let i=0;i<tick(seconds);i++){
      car.update(dt,{digitalSteer:true,roadSteering:true,throttle,steer});
      if(!apex&&q.s>=336)apex=q.speed*3.6;
      off||=!q.onCourse||q.impact>0;
    }
  }
  return {apex,off,end:q.s};
}
const hot=coastLine(.8);
assert.ok(hot.apex>150&&hot.end>410&&!hot.off);
assert.ok(coastLine(.6).off,'rack cannot repair an incorrect approach line');

// North mesa practice, from rest. Catch one handbrake slide, centre the
// steering for half a second with W held, then continue around the same
// sweeping bend. A second Shift pull should still release the rear.
const desert=createTrack(T,null,{circuitId:'desert'});
const bend=desert.practiceSections.find(section=>section.id==='coastal');
for(const [model,weather,approach,pull,counter] of [
  ['930','rain',195,14,18],['gtr','clear',147,16,16],['f40','clear',147,12,18]
]){
  for(const [mode,seconds] of [['grip',5.5],['raw',.75],['repeat',1]]){
    const car=createVehicle(desert,{model,weather,roadsidePosts:true}),q=car.reset(bend.start);
    const press=(steer,handbrake=false,roadSteering=true)=>car.update(dt,{digitalSteer:true,roadSteering,
      throttle:1,steer,handbrake});
    let slid=false;
    // First gesture uses 60 Hz key times, identical for all three exits.
    for(const [frames,steer,hand] of [[approach,0],[12,-1],[pull,-1,true],[counter,1],[30,0]]){
      for(let i=0;i<tick(frames/60);i++){
        press(steer,hand);
        slid||=q.drifting;
        assert.ok(q.onCourse&&!q.impact&&!q.postHits);
      }
    }
    assert.ok(slid&&!q.drifting&&Math.abs(q.driftAngle)<.01&&Math.abs(q.yawRate)<.02,
      model+' has recovered before the next key press');
    let peak=0;
    for(let i=0;i<tick(seconds)&&q.s<bend.end;i++){
      press(-1,mode==='repeat'&&i<tick(.30),mode!=='raw');
      peak=Math.max(peak,Math.abs(q.driftAngle));
      assert.ok(q.onCourse&&!q.impact&&!q.postHits,model+' stays clear of both rails');
    }
    if(mode==='repeat')assert.ok(peak>.30,model+' deliberate second handbrake entry');
    else if(mode==='raw')assert.ok(peak>.035&&peak<.15,model+' direct lock without stale rear slip');
    else assert.ok(q.s>=bend.end&&peak<.06,model+' ordinary steering cannot restart the settled slide');
  }
}
