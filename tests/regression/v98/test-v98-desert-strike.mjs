import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {decodeBasinField} from '../../../assets/terrain/desert-survey/mid-basin/index.mjs';
import {installStrikeBelts} from '../../../assets/terrain/desert-survey/strike-belts.mjs';
import {fragments,surface} from './desert-bed-contact.mjs';

function asset(id){
 const path=new URL('../../../assets/terrain/desert-survey/'+id+'.bin.gz',import.meta.url);
 const bytes=gunzipSync(readFileSync(path));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const profile=decodeRedCanyon(asset('red-canyon-height'));
const fields=['mid-basin/fan-field','mine-basin/copper-cut','early-basin/juniper-valley','water-tower/relief'].map(asset);
for(const layout of ['classic','grand']){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout,quickArt:true});
 let detailedCost;
 const datum={near(x,z){const q=track.project(x,z);return {d:Math.hypot(q.x-x,q.z-z)};}};
 for(const low of [false,true]){
  const terrain=createTerrain(T,scene,track,{low});
  await terrain.scansReady;
  const banks=fields.map(raw=>decodeBasinField(raw,{low}));
  const basin=layout!=='grand'?null:{
   shoulder:banks[0].shoulder,
   sculpt(x,z,y,d){for(const field of banks)y=field.sculpt(x,z,y,d);return y;},tint(){}
  };
  terrain.groundY.setRedCanyon(profile,surveyedRedCanyonHeight,weatherBeds,basin);
  const group=new T.Group(),ground=terrain.renderedGroundY;
  const rockMaterial=new T.MeshStandardMaterial(),bed=new T.MeshStandardMaterial();
  const chalk=layout==='grand'?{children:[{material:bed}]}:undefined;
  await installStrikeBelts(T,group,{track,datum,low,ground,rockMaterial},chalk);
  const walls=group.getObjectByName('Red Canyon / fracture belts').children;
  const fans=group.getObjectByName('Red Canyon / piedmont washes').children;
  let cost=0;
  for(const layer of [walls,fans]){
   const stations=layer.map(m=>m.userData.station);
   for(let at=0;at<track.length;at+=400){
    assert(stations.some(s=>Math.abs(at-s)<510),'uncovered approach at '+at);
   }
   for(const m of layer){
    const g=m.geometry,near=g.drawRange.count,camera=new T.PerspectiveCamera();
    cost+=near;
    assert.equal(m.material,layout==='grand'?bed:rockMaterial);
    assert(g.attributes[layout==='grand'?'localOcclusion':'ridgeLight']);
    camera.matrixWorld.makeTranslation(2000,100,3000);
    m.onBeforeRender(null,null,camera);
    assert.equal(g.drawRange.start,near);
    assert(g.drawRange.count>0&&g.drawRange.count<.40*near);
    assert.equal(g.drawRange.count+near,g.index.count);
    m.onAfterRender();
    assert.deepEqual(g.drawRange,{start:0,count:near},'survey and contact passes use the original topology');
    const {position:p}=g.attributes;
    for(let i=0;i<p.count;i+=43){
     const x=p.getX(i),z=p.getZ(i),h=p.getY(i)-ground(x,z);
     assert(Number.isFinite(h));
     if(h<=0)continue;
     assert(datum.near(x,z).d>track.width+4.1,'a new contact entered the drivable shoulder');
     if(m.userData.station<500){
      const hit=track.project(x,z);
      assert(!(Math.abs(hit.s-112)<6&&Math.abs(hit.lateral+32)<6),'buried the water tower');
      assert(!(Math.abs(hit.s-345)<8&&Math.abs(hit.lateral-30)<6),'buried the pump house');
     }
    }
   }
  }
  const wallAt=s=>walls.find(m=>m.userData.station===s);
  assert(wallAt(258).userData.peak>18,'the left shoulder at launch retains a high resistant cap');
  if(layout==='grand')assert(wallAt(3547).userData.peak>31,'the upper bed must break through above the mine approach');
  else assert(wallAt(1530).userData.peak>19,'the classic return keeps its own resistant rim');
  for(const fan of fans.filter(m=>[191,419,789,1492,1777,3301,3466,7051].includes(m.userData.station))){
   const p=fan.geometry.attributes.position;
   const [bed,...stones]=fragments(fan);
   assert(bed.length===(low?390:1501)&&stones.length>5);
   const host=surface(fan,low?38*9*6:78*18*6);
   for(const part of stones)assert(part.some(i=>{
    const x=p.getX(i),z=p.getZ(i);
    return p.getY(i)<Math.max(ground(x,z),host(x,z));
   }),fan.name+' suspended scanned fragment');
  }
  if(low)assert(cost<detailedCost*.34,'compact sections use separate simplified meshes');
  else detailedCost=cost;
 }
}
console.log('Both Red Canyon layouts preserve road and utilities, bed their clasts, and select cheaper distant sections.');
