import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {forestStemIndex} from '../../../assets/terrain/forest-habitat.mjs';
import {alderRidgeCrown,alderRidgeGrove} from '../../../assets/terrain/alder-ridge.mjs';
import {alderHillsideRelief} from '../../../assets/terrain/alder-relief.mjs';
import {alderLandscapeSites} from '../../../assets/terrain/alder-landscape.mjs';
import {alderTimberGeometry,alderTimberSites} from '../../../assets/terrain/alder-timber.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'forest',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const ground=terrain.renderedGroundY;
assert(alderHillsideRelief(197,525)<-6&&alderHillsideRelief(250,525)>2,
 'The north bench has a channel and a separate higher bank');
assert.equal(alderHillsideRelief(185,376),0,'The landscape cut ends before the road apron');

for(const low of [false,true]){
 const ridge=alderRidgeGrove(track,ground,null,forestStemIndex(),low);
 const cut=ridge.filter(tree=>tree.x>-45&&tree.x<190&&tree.z>455&&tree.z<510);
 const retained=ridge.filter(tree=>tree.old&&tree.x>-45&&tree.x<190&&tree.z>595&&tree.z<650);
 assert(retained.length>34&&cut.length<retained.length*.35,
   'The same side of the north bend must show a visible open cut below adjacent closed woodland');
 assert(ridge.some(tree=>tree.old&&tree.z>825)&&ridge.some(tree=>tree.old&&tree.x>800),
   'Retained crowns reach the divide in both presets');
 assert(retained.some(tree=>tree.height<15)&&retained.some(tree=>tree.height>25),
   'The retained slopes carry understory trees and old crowns');
 assert(retained.every(({x,y,z})=>y<ground(x,z)),
   'Divide tree feet are below the visible ground');
}
for(const kind of [0,1,2]){
 const far=alderRidgeCrown(T,kind,true),divide=alderRidgeCrown(T,kind,true,true);
 assert(divide.index.count<far.index.count*.54);
 const {min,max}=divide.boundingBox;
 assert(min.y<0&&max.y>.96&&max.x-min.x>.60&&max.z-min.z>.60,
   'The divide tier trims whorls but retains a free-standing, three-dimensional crown');
}
const sites=alderTimberSites(track,ground);
assert(sites.some(site=>site.station<200)&&sites.some(site=>site.station>1100));
for(const {x,y,z,width,length,yaw} of sites){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 for(const u of [-width*.5,0,width*.5])for(const v of [-length*.55,0,length*.55]){
  const px=x+c*u+s*v,pz=z-s*u+c*v;
  assert(Math.abs(track.project(px,pz).lateral)>track.width+4);
  assert(y>ground(px,pz)&&y-ground(px,pz)<1.80,'The transverse sleepers can touch the grade');
 }
}
const [bark,ends]=alderTimberGeometry(T,false),[lowBark,lowEnds]=alderTimberGeometry(T,true);
bark.computeBoundingBox();ends.computeBoundingBox();
assert(bark.boundingBox.min.z<-.49&&bark.boundingBox.max.z>.49);
assert.equal(ends.boundingBox.min.z,bark.boundingBox.min.z);
assert.equal(ends.boundingBox.max.z,bark.boundingBox.max.z);
assert(lowBark.index.count+lowEnds.index.count<(bark.index.count+ends.index.count)*.30);

const grand=createTrack(T,null,{circuitId:'forest',layout:'grand',quickArt:true});
const divide=createTerrain(T,new T.Scene(),grand,{quickArt:true});
await divide.scansReady;
const grandSites=alderLandscapeSites({track:grand,groundY:divide.groundY,landmarks:divide.landmarks});
for(const [start,end] of [[1300,1575],[4035,4325]]){
 for(const side of [-1,1]){
  const verge=grandSites.conifers.filter(tree=>tree.s>=start&&tree.s<end&&
   tree.lateral*side>0&&tree.lateral*side<60);
  assert(verge.some(tree=>tree.young)&&verge.some(tree=>tree.height>19),
   'The new approaches have both a taller stand and young groups on each verge');
 }
}
const bridge=grand.sample(4384);
assert(grandSites.conifers.every(tree=>Math.hypot(tree.x-bridge.x,tree.z-bridge.z)>30),
 'The east truss opening stays free of tall timber');
console.log('Alder open cut, retained divide, timber decks and grand truss clearance PASS.');
