import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinFloodReach,bayinFloodWater,bayinReachPlantBands} from '../../../assets/terrain/bayin-reach.mjs';
import {buildBayinWinterFold} from '../../../assets/terrain/bayin-winterfold.mjs';

const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const route=track.surfaceY;
const openings=[[-419,-198],[-400,15],[-509,279],[-288,454],[-210,606]];
const farther=[[451,875],[620,777],[863,647],[1015,434]];
for(const [x,z] of [...openings,...farther]){
 const land=bayinFloodReach(x,z,31,1,{});
 assert(land.delta<-1.2&&land.bed>.40&&land.mire>.40,'A linked flood bed has actual depth and moisture');
 assert.equal(bayinFloodReach(x,z,31,0,{}).delta,0,'Road and structures retain their terrain guard');
}
for(const [x,z] of [[15,55],[673,-827],[632,-731],[81,138],[757,-364]]){
 assert.equal(bayinFloodReach(x,z,35,1,{}).delta,0,'The macro reach stops before the protected circuits and eastern cut');
}
const widths=bayinFloodWater(false).map(edge=>edge.length);
for(const low of [false,true]){
 const edges=bayinFloodWater(low);
 assert.equal(edges.length,widths.length);
 for(const [i,edge] of edges.entries()){
  const distances=edge.slice(1).map((row,j)=>Math.hypot(row.x-edge[j].x,row.z-edge[j].z));
  assert(distances.reduce((sum,d)=>sum+d,0)>90,'Each water course spans at least two driving viewpoints');
  assert(distances.every(d=>d>0&&d<=(low?7:4.2)));
  if(low)assert(edge.length<widths[i]);
 }
 assert(bayinReachPlantBands(low).some(plant=>plant.stage>26)&&bayinReachPlantBands(low).some(plant=>plant.stage<22));
 const shed=buildBayinWinterFold(T,track,datum,(x,z)=>31+x*.011+z*.001,low,'clear');
 assert(shed&&shed.userData.metreFootprint.height>2.6&&shed.children[0].children.length===3);
 assert(datum.near(shed.position.x,shed.position.z).d>track.width+26);
 shed.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});
}
assert.equal(track.surfaceY,route);
console.log('Bayanbulak opening and east flood reaches, tier sampling and rooted winter fold pass.');
