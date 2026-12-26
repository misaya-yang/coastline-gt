import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {createTrack} from '../../src/world/track.mjs';
import {createCornerCoach} from '../../src/race/corner-coach.mjs';
import {PRACTICE_SECTIONS} from '../../src/race/practice.mjs';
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
console.log('Corner guidance: left/right, dry target, early brake cue, acknowledged brake, cleared apex, seam & unknown track passed.');
