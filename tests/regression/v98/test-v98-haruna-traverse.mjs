import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {harunaMasts} from '../../../src/render/practical-light.mjs';
import {cutSites} from '../../../assets/terrain/haruna-traverse/hillside.mjs';
import {planWayside} from '../../../assets/terrain/haruna-traverse/wayside.mjs';
import {laneIndex,planTraverseWoods} from '../../../assets/terrain/haruna-traverse/woods.mjs';

const classic=createTrack(T,null,{circuitId:'akina',layout:'classic'});
const original=createTerrain(T,new T.Scene(),classic,{quickArt:true});
assert.equal(original.group.userData.topographicalSurvey,undefined);
assert.equal(original.groundReady,undefined);
const route=createTrack(T,null,{circuitId:'akina',layout:'grand'});
const index=laneIndex(route);
assert.equal(route.branches.length,2);
for(const low of [true,false]){
 const scene=new T.Scene();
 const terrain=createTerrain(T,scene,route,{low,quickArt:true});
 await terrain.groundReady;
 const ground=terrain.renderedGroundY;
 const field={ground,vertexAt:terrain.groundVertexAt};
 const {grid}=terrain.group.userData.topographicalSurvey;
 assert.deepEqual(grid,low?[475,525]:[713,789]);
 assert.ok(ground(0,-560)<25&&ground(-394,932)>372,'A saddle above a sunken lake bed');
 // Grade exclusion, including the shoulders on the two flared slips.
 for(const road of index.roads){
  for(let s=0;s<road.length;s+=.84){
   const p=road.sample(s),w=road.halfWidthAt?.(s)??road.width;
   for(const d of [-w-2,-w,-.45*w,0,.45*w,w,w+2]){
    const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    const gap=road.surfaceY(s,d)-ground(x,z);
    assert.ok(gap>.21&&gap<1.8,'Seated road '+(road.id??'main')+' at '+s);
   }
  }
 }
 const plan=planWayside(route,ground);
 for(const site of plan.sites)assert.ok(index(site.x,site.z).d>8);
 const lights=harunaMasts(T,route,terrain);
 assert.ok(lights.length>30);
 for(const l of lights)assert.ok(index(l.x,l.z).d>2.56&&l.y===ground(l.x,l.z));
 const stone=cutSites(field,index,plan.reservations);
 assert.ok(stone.length>800&&stone.every(r=>index(r.x,r.z).d-2*r.size>4));
 const forest=planTraverseWoods(field,index,low,plan.reservations);
 assert.ok(forest.sites.length>5000&&forest.sites.every(t=>t.gap>.57*t.width+1.22));
 assert.ok(forest.glade.every(t=>index(t.x,t.z).d>4.3));
 assert.ok(forest.far.every(t=>index(t.x,t.z).d>142));
 // The bank below Cedar used to be a straight artificial wall facing
 // the main route at 3195 m. A ravine now retains the toe of the spur.
 assert.ok(ground(-217,-495)>110&&ground(-181,-517)>112);
}
console.log('Haruna traverse terrain, both shoulders, forest clearances, low/high supports and classic isolation');
