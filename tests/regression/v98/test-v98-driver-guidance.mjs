import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {createCornerCoach} from '../../../src/race/corner-coach.mjs';
import {createPractice} from '../../../src/race/practice.mjs';
import {padDriveButtons,padEdges} from '../../../src/presentation/menu-pad.mjs';

// Leaving a menu with A or B still held must never initiate a drift or boost.
// A fresh press of the other button has to work without an all-up frame.
const buttons=Array.from({length:17},()=>({value:0})),gamepad={buttons};
const face=padDriveButtons(),edge=padEdges();
for(const i of [0,1]){
 buttons[i].value=1;
 assert.equal(face(gamepad,false),0);
 for(let k=0;k<24;k++)assert.equal(face(gamepad,true),0);
 buttons[1-i].value=1;
 assert.equal(face(gamepad,true),1<<(1-i));
 buttons[i].value=0;face(gamepad,true);
 buttons[i].value=1;assert.equal(face(gamepad,true),3);
 buttons[0].value=buttons[1].value=0;
}
buttons[2].value=1;
assert.equal(edge(gamepad,0),2);
assert.equal(edge(gamepad,500),-1,'do not repeat held recovery');
assert.equal(face(null,true),0);

// A real keyboard overrun lands between the outside edge line and the rail.
// Do not certify a drill, store a time or show 100% after missing its finish.
const road=createTrack(T,null,{circuitId:'ginestre'});
const practice=createPractice(road,{key:'drill',storage:{setItem(){assert.fail('miss persisted');}}});
practice.choose('ridge');
const car=createVehicle(road,{model:'930'});
car.reset(practice.start);
for(let i=0;i<15*120;i++){
 car.update(1/120,{throttle:1,roadSteering:true,digitalSteer:true});
 practice.update(1/120,car.state);
}
assert.ok(car.state.s>practice.section.end+10);
assert.equal(practice.state.missedGate,practice.section.end);
assert.equal(practice.state.done,false);
assert.ok(Math.round(practice.state.lapProgress*100)<100);
practice.reset();
assert.equal(practice.state.missedGate,null);
assert.equal(practice.state.time,0);

// Open road geometry is independent of the rules for grouping lap records.
for(const [circuitId,layout,arcs] of [
 ['yunling','classic',[['stair',190,'right'],['lookout',118,'right'],['scree',214,'left']]],
 ['akina','grand',[['cedar',182,'left'],['ridge',242,'left']]]
]){
 const track=createTrack(T,null,{circuitId,layout});
 const coach=createCornerCoach(track,{circuitId,weather:'dynamic'});
 for(const [branchId,apex,hand] of arcs){
  const link=track.branchById.get(branchId);
  const branchS=apex-20,s=link.progressAt(branchS),yaw=link.sample(branchS).yaw;
  const fast={s,branchId,branchS,yaw,speed:34,brakingOnly:true};
  const note=coach.update(fast);
  assert.equal(note?.branchId,branchId);
  assert.deepEqual([note.phase,note.direction,note.distance],['brake',hand,20]);
  assert.ok(coach.update({...fast,wetness:1}).recommended<note.recommended);
  if(link.deadEnd)assert.equal(coach.update({...fast,yaw:yaw+Math.PI}),null);
  assert.equal(coach.update({...fast,branchS:link.length-.5}),null);
  assert.equal(coach.update({s,speed:34})?.branchId,undefined);
 }
}
console.log('Driver guidance: A/B release, recovery, missed practice line, valley and twin-ridge approach speeds.');
