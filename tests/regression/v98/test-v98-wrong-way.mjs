import { archiveURL } from '../../support/archive-paths.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import * as T from '../../../vendor/three/build/three.module.js';
// Optional before/after roots contain the production lap & practice timing modules.
const src=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../../',import.meta.url);
const {createRace}=await import(archiveURL('src/race/race.mjs',src));
const {createPractice}=await import(archiveURL('src/race/practice.mjs',src));
const track=createTrack(T,null,{circuitId:'akina'}),dt=1/120;
const model='930',car=createVehicle(track,{model,handling:'grip-v96'}),r=createRace(track),p=createPractice(track);
const start=p.section.start;car.reset(start);r.reset(start);p.reset();
// Actually select reverse by holding the brake from rest, then capture one
// continuous low-speed pass (same trajectory for both timers). No car state writes.
const trajectory=[];
for(let i=0;i<120*15;i++){
 const q=car.state,reverse=-q.speed;
 car.update(dt,{throttle:reverse>4.05?1:0,brake:reverse<3.87?1:0,digitalSteer:true,steer:0});
 trajectory.push({s:q.s,x:q.x,y:q.y,z:q.z,yaw:q.yaw,speed:q.speed,lateral:q.lateral});
 if(trajectory.length>350&&q.s<start-14)break;
}
const results={};
for(const hz of [30,60,120]){
 r.reset(start);p.reset();let seen=0,lap=0,practice=0;
 const stride=120/hz;
 for(let i=stride-1;i<trajectory.length;i+=stride){
   const q=trajectory[i];r.update(1/hz,q);p.update(1/hz,q);
   if(i>120&&q.speed< -3.65&&q.speed> -4.12){seen++;lap+=r.state.wrongWay;practice+=p.state.wrongWay;}
 }
 assert.ok(seen>hz*.5,'sustained real keyboard reverse window at '+hz);
 results[hz]=[seen,lap,practice];
}
console.log('actual slow-reverse votes eligible/lap/practice:',results);
for(const [hz,[n,lap,practice]] of Object.entries(results)){
 assert.ok(lap/n>.97,hz+' Hz lap wrong-way was not reliable');assert.ok(practice/n>.97,hz+' Hz practice wrong-way was not reliable');
}
// Projected progress, not the gear selected or the sign of forward drivetrain
// speed, determines direction. Ignore jumps, tiny noise and lateral movement.
for(const clock of [r,p]){
 clock.reset(start);
 const emit=(s,speed=4)=>clock.update(dt,{s,x:0,y:0,z:s,yaw:0,lateral:0,speed});
 emit(start-.01);assert.equal(clock.state.wrongWay,false);
 emit(start-.01-.036,4);assert.equal(clock.state.wrongWay,true,'a forward gear pointing back must warn');
 emit(start+.01,4);assert.equal(clock.state.wrongWay,false);
 emit(start-80,35);assert.equal(clock.state.wrongWay,false,'recovery/projection jump must not pulse wrong way');
}
