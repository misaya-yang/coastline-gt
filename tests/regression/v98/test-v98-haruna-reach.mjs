import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {harunaReachSites,reachPoint,reachGround,clearHarunaReach} from '../../../assets/terrain/haruna-reach-plan.mjs';
import {installHarunaReach} from '../../../assets/terrain/haruna-reach.mjs';

const bytes=gunzipSync(readFileSync(new URL('../../../assets/terrain/haruna-geology/haruna-elevation.bin.gz',import.meta.url)));
const survey=decodeHarunaElevation(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const triangles=[];
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'akina',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 terrain.groundY.setSurvey(survey);
 const {root,update}=installHarunaReach(T,scene,{ground:terrain.renderedGroundY,low});
 assert.equal(root.children.length,3);
 for(const [i,site] of harunaReachSites.entries()){
  assert.equal(reachGround(site.x,site.z,.92,42),42,'Survey grading never changes the road');
  assert.equal(clearHarunaReach(site.station,site.offset*site.side),false,'Park rooms and bays retain their clearing');
  for(const m of root.children[i].children){
   const p=m.geometry.attributes.position;
   // The old grid had perfect contact at every vertex, yet the centre
   // of its triangles could sit a quarter metre below the cut. Sample
   // the interiors on the actual two terrain grids, including the trail.
   if(/ \/ (gravel|mark)$/.test(m.name)){
    const ix=m.geometry.index.array;
    assert.ok(ix.length>3);
    for(let j=0;j<ix.length;j+=3){
     const [a,b,c]=[ix[j],ix[j+1],ix[j+2]];
     const center=axis=>(p.array[3*a+axis]+p.array[3*b+axis]+p.array[3*c+axis])/3;
     const height=center(1)-terrain.renderedGroundY(center(0),center(2));
     assert.ok(height>.03&&height<.065,m.name+' bridges or disappears under the survey');
    }
   }
   for(let v=0;v<p.count;v++){
    const q=track.project(p.getX(v),p.getZ(v));
    assert.ok(Math.abs(q.lateral)>track.width+.34,'Park geometry stays beyond the racing surface');
    if(Math.abs(q.lateral)<7.6)assert.equal(track.hasRail(q.s,Math.sign(q.lateral)),false,'Only the existing rail opening gets an access apron');
   }
  }
 }
 // Gully displacement after grading buried the lower half of the park
 // office and lifted the parking bays across the front windows.
 const gate=harunaReachSites[0];
 for(const u of [0,4,8])for(const v of [-24,-18,-6,0,6,18,24]){
  const expected=gate.grade+u*gate.crossfall+v*gate.pitch;
  const y=terrain.renderedGroundY(...reachPoint(gate,u,v));
  assert.ok(Math.abs(y-expected)<(low?.32:.05),'The park forecourt stays benched into the final terrain');
 }
 const p=track.sample(2220);
 update({position:new T.Vector3(p.x,p.y,p.z)});
 assert.ok(root.children[0].visible,'Approach sightline reaches the first facilities');
 update({position:new T.Vector3(6000,0,6000)});
 assert.ok(root.children.every(o=>!o.visible));
 triangles.push(root.children.reduce((n,g)=>n+g.children.reduce((t,m)=>t+m.geometry.index.count/3,0),0));
}
assert.ok(triangles[1]<.66*triangles[0],'Low-quality building and lot geometry reduce detail at the same sites');
