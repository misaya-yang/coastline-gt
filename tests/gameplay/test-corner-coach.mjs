import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createCornerCoach} from '../../src/race/corner-coach.mjs';
import {PRACTICE_SECTIONS} from '../../src/race/practice.mjs';
import {createVehicle} from '../../src/driving/physics.mjs';
import {preset} from '../../src/workshop/build.mjs';
const track=createTrack(T), coach=createCornerCoach(track);
const [left,right]=PRACTICE_SECTIONS;
assert.equal(coach.update({s:550,speed:22,section:left}),null,'do not show faraway practice hints');
assert.deepEqual(coach.update({s:600,speed:23.33,section:left}),{
 label:'紧弯',direction:'left',recommended:55,distance:52,phase:'preview'
});
assert.equal(coach.update({s:624,speed:23.33,section:left}).phase,'brake');
assert.notEqual(coach.update({s:624,speed:23.33,brake:.7,section:left}).phase,'brake','already braking is acknowledged');
assert.equal(coach.update({s:638,speed:13,section:left}).phase,'turn','a slower driver is not told to brake');
assert.equal(coach.update({s:656,speed:19,section:left}),null,'hint clears immediately after the apex');
assert.equal(coach.update({s:1152,speed:23.33,section:right}).direction,'right');
assert.equal(coach.update({s:1152,speed:23.33,section:right}).recommended,50);
assert.equal(coach.update({s:1030,speed:28}).label,'发卡弯');
assert.equal(coach.update({s:1152,speed:23.33,direction:-1}),null);
assert.equal(coach.update({s:1152,speed:23.33,active:false}),null);
assert.equal(coach.update({s:1152,speed:2}),null);
assert.equal(createCornerCoach(track,{circuitId:'another-circuit'}).update({s:1152,speed:26}),null);
assert.equal(coach.update({s:track.length-5,speed:28}),null);
const grand=createTrack(T,null,{circuitId:'ginestre',layout:'grand',quickArt:true});
const grandCoach=createCornerCoach(grand);
for(const section of grand.practiceSections){
 const approach={s:section.apex-35,section,brakingOnly:true};
 assert.equal(grandCoach.update({...approach,speed:10}),null);
 const note=grandCoach.update({...approach,speed:25});
 assert.equal(note?.label,section.name,'long route uses its own surveyed corners');
 assert.equal(note.distance,35);
 assert.equal(note.phase,'brake');
 assert.equal(grandCoach.update({...approach,speed:25,brake:1}).phase,'preview');
 assert.equal(grandCoach.update({...approach,speed:note.recommended/3.6}),null,'clear once back on pace');
}
// The player may change compound or brake kit without changing the road.
function approach(model,kit,wetness,brakeFade=0){
 const vehicle=createVehicle(track,{model,build:kit?preset(kit):null});
 const hints=createCornerCoach(track,{weather:'dynamic'});
 for(let s=505;s<647;s++){
  const cue=hints.update({s,speed:29,wetness,limits:vehicle.coachLimits,brakeFade,brakingOnly:true});
  if(cue?.distance===652-s)return cue;
 }
 assert.fail('No notice before the same real corner');
}
const stock=approach('f40',null,0),trackDry=approach('f40','track',0),trackWet=approach('f40','track',1);
assert.ok(approach('930',null,0).distance>stock.distance);
assert.ok(approach('f40',null,0,.1).distance>stock.distance);
assert.ok(trackDry.distance<stock.distance&&trackDry.recommended>stock.recommended);
assert.ok(trackWet.distance>approach('f40','street',1).distance&&trackWet.recommended<stock.recommended);
console.log('Corner guidance: left/right, dry target, brake fade, wet compounds, acknowledged brake, cleared apex and seam passed.');

// Named practice gates and the smallest actual radius do not always coincide.
// Preserve the marker but account for the narrowing arc and its real surface.
for(const [circuitId,id,gate,ceiling] of [['akina','coastal',1164,35],['bayin','ridge',1552,35]]){
 const road=createTrack(T,null,{circuitId});
 const section=road.practiceSections.find(s=>s.id===id);
 const call=weather=>createCornerCoach(road,{circuitId,weather}).update({s:gate-35,speed:20,section});
 const dry=call('clear'),rain=call('rain');
 assert.equal(dry.distance,35);
 assert.equal(dry.label,section.name);
 assert.ok(dry.recommended<=ceiling&&rain.recommended<dry.recommended&&rain.recommended>=25);
}

// At equal race progress a driver may be far below the main road. Read the
// bend and its braking distance on the occupied surface, in physical metres.
for(const [circuitId,id,apex,hand] of [
 ['alpine','alpine-kept-road',130,'left'],['alpine','alpine-melt-shelf',166,'left'],
 ['desert','painted-shelf',222,'left'],['city','bonded-scale',206,'right']
]){
 const track=createTrack(T,null,{circuitId,layout:circuitId==='alpine'?'classic':'grand'});
 const coach=createCornerCoach(track,{circuitId,weather:'dynamic'});
 const edge=track.branchById.get(id);
 const branchS=apex-20,s=edge.progressAt(branchS);
 const fast={s,branchId:id,branchS,speed:35,brakingOnly:true};
 const dry=coach.update(fast),wet=coach.update({...fast,wetness:1});
 assert.equal(dry.branchId,id);
 assert.equal(dry.phase,'brake');
 assert.equal(dry.distance,20);
 assert.equal(dry.direction,hand);
 assert.ok(wet.recommended<dry.recommended);
 assert.equal(coach.update({...fast,speed:dry.recommended/3.6}),null);
 assert.equal(coach.update({...fast,branchS:edge.length-.2}),null,'do not wrap onto another lap of the side road');
 assert.equal(coach.update({s,speed:35})?.branchId,undefined,'no stale warning on main road');
}
