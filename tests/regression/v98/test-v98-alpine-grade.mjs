import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeGalibierGrade} from '../../../assets/terrain/alpine-schist/loader.mjs';
import {decodeAlpineSurvey,alpineCuts,alpineHeadwall} from '../../../assets/terrain/alpine-survey.mjs';

function packed(asset,decode){
  const file=new URL('../../../assets/terrain/'+asset,import.meta.url);
  return decode(Uint8Array.from(gunzipSync(readFileSync(file))).buffer);
}
const near=load('full'),compact=load('compact');
function load(tier){return packed('alpine-schist/galibier-grading-'+tier+'.bin.gz',decodeGalibierGrade);}
assert.deepEqual([near.width,near.height,compact.width,compact.height],[337,365,169,183]);
assert.throws(()=>decodeGalibierGrade(new ArrayBuffer(16)),/Invalid Alpine/);
for(const [x,z] of [[-120,424],[32,200],[-344,-96],[232,-448],[-240,-440]]){
  assert.equal(near.elevation(x,z),compact.elevation(x,z),'preserve the physical terrain at shared grid vertices');
}
assert(near.channels.some((v,i)=>i%4===0&&v>145),'expose measured slopes to separately lit rock');
assert(near.channels.some((v,i)=>i%4===1&&v>49),'keep snow in protected couloirs');
assert(near.channels.some((v,i)=>i%4===2&&v>105),'connect loose stone to channel and moraine');
assert.equal(near.elevation(-745,0),0);

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'alpine',quickArt:true});
const world=createTerrain(T,scene,track);
await world.scansReady;
const survey=packed('alpine-galibier.elev.gz',decodeAlpineSurvey);
const field=world.groundY, ground=world.renderedGroundY;
field.setAlpineSurvey(survey,alpineCuts,alpineHeadwall);
const locations=[];
for(let s=0;s<track.length;s+=12){
  const p=track.sample(s);
  for(const d of [-track.width,0,track.width]){
    const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
    locations.push([x,z,ground(x,z),s,d,track.surfaceY(s,d)]);
  }
}
const sections=[[-118,418],[-133,362],[16,431],[35,184],[48,204],[-352,-443],[96,-419]];
const baseline=sections.map(([x,z])=>ground(x,z));
field.setAlpineSurvey(survey,alpineCuts,alpineHeadwall,near.elevation);
for(const [x,z,geo,s,d,drive] of locations){
  assert(Math.abs(ground(x,z)-geo)<1e-6,'keep the driving terrain corridor');
  assert.equal(track.surfaceY(s,d),drive,'maintain road heights and banking');
}
const differences=sections.map(([x,z],i)=>Math.abs(ground(x,z)-baseline[i]));
assert(differences.filter(d=>d>.45).length>=5,'move terrain on both the pass and valley floor');

const gallery=world.group.getObjectByName('Avalanche gallery / cast-in-place protective slab');
const wall=world.group.getObjectByName('Avalanche gallery / uphill retaining wall');
const support=world.group.getObjectByName('Avalanche gallery / exterior tapered supports');
assert(gallery&&wall&&support,'visible and complete protective gallery');
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0),0,20);
for(let s=world.landmarks.gallery.start+.7;s<world.landmarks.gallery.end-.5;s+=1.3){
  const p=track.sample(s);
  for(const d of [-.90*track.width,0,.9*track.width]){
    ray.ray.origin.set(p.x+d*Math.cos(p.yaw),p.y,p.z-d*Math.sin(p.yaw));
    const intersect=ray.intersectObject(gallery,false)[0];
    assert(intersect&&intersect.distance>5.40&&intersect.distance<6.1,'continuous vehicle clearance through the full gallery');
    assert.equal(ray.intersectObjects([wall,support],false).length,0,'no retaining or support member in the lanes');
  }
}
// These cross-sections cross the former change of nearest road arm. The
// largest rise in eight metres was more than twenty metres at both bends.
const traverse=createTrack(T,new T.Scene(),{circuitId:'alpine',layout:'grand'});
const hill=createTerrain(T,new T.Scene(),traverse).groundY;
hill.setAlpineSurvey(survey,alpineCuts,alpineHeadwall,near.elevation);
const ascentFaces=[[-184,540,548],[-132,516,524],[-60,572,580],[-36,564,572],[12,556,564]];
for(const [x,lower,upper] of ascentFaces){
  const rise=hill.rendered(x,upper)-hill.rendered(x,lower);
  assert(rise> -2&&rise<11,'The graded runout must join the two approaches without a vertical cliff');
}
for(let s=880;s<=1480;s+=12){
  const p=traverse.sample(s);
  for(const direction of [-1,1]){
    const d=direction*(traverse.width+3.2),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    assert(Math.abs(hill.rendered(x,z)-traverse.surfaceY(s,d))<2.2,'Maintain the original road and shoulder height');
  }
}
console.log('Alpine sculpt relief samples',differences.map(x=>x.toFixed(2)).join(', '));
