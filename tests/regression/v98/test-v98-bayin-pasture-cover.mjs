import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {decodeBayinReaches} from '../../../assets/terrain/bayin-sculpted-reaches.mjs';
import {decodeBayinGraminoids} from '../../../assets/terrain/bayin-graminoids.mjs';
import {
 bayinPastureCoverField,
 bayinPastureCoverSites,
 pastureFamilies,
} from '../../../assets/terrain/bayin-pasture-cover.mjs';

const root=new URL('../../../assets/terrain/bayin/',import.meta.url);
const buffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const survey=file=>buffer(gunzipSync(readFileSync(new URL(file+'.bin.gz',root))));
const terrain=decodeBayinField(survey('tianshan-field'),survey('east-wall'));
const reaches=decodeBayinReaches(survey('long-reaches'));
const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const classic=createTrack(T,null,{circuitId:'bayin'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const habitat=bayinAlluvium(track,terrain,reaches);
const original=bayinAlluvium(track,terrain);
function height(x,z,profile=habitat){
 const base=terrain(x,z).y;
 return base+profile(x,z,base,datum.near(x,z).d).delta;
}
for(const [x,z] of [[273,-111],[426,-359],[781,-223],[826,-253],[785,-475]]){
 const profile=reaches.sample(x,z,{});
 assert(profile.delta<-2&&profile.seep>.31,
  'Frost drainage cuts the actual survey with a painted wet floor');
}
for(const [x,z] of [[680,-526],[480,-766],[277,-964],[269,-867],[-148,-702]]){
 const profile=reaches.sample(x,z,{});
 assert(profile.delta<-2&&profile.seep>.45,
  'Thaw gullies have physically lower beds and surveyed wet habitat masks');
}
for(const [x,z] of [[-256,-908],[-280,-880],[-400,-753]]){
 const profile=reaches.sample(x,z,{});
 assert(profile.delta<-5&&profile.seep>.55,
  'The return apron drains through substantial incisions on the surveyed fall line');
}
const returnRib=reaches.sample(-324,-900,{});
assert(returnRib.delta>4&&returnRib.cut>.35,'The resistant rib stands above the upper cut');
const returnMeadow=reaches.sample(-432,-656,{});
assert(returnMeadow.delta<0&&returnMeadow.seep>.49&&returnMeadow.sod>.70,
 'Moist turf occupies the lower outlet below the exposed rib');
for(const [x,z] of [[267,-976],[291,-866],[16,-947],[-104,-853]]){
 const profile=reaches.sample(x,z,{});
 assert(profile.delta<-5&&profile.seep>.56,
  'The saddle drains through deep connected terrain on both sides of the watershed');
}
const fanBranch=reaches.sample(291,-957,{});
assert(fanBranch.delta<-4&&fanBranch.seep>.57,
 'A lower wet distributary crosses the eastern alluvial fan');
const upperGully=reaches.sample(-291,-952,{}),upperSpur=reaches.sample(-348,-953,{});
assert(upperGully.delta<-8&&upperSpur.delta>6&&upperSpur.cut>.70,
 'A resistant spur separates the upper melt channel from the open return slope');
const seepShelf=reaches.sample(-137,-833,{});
assert(seepShelf.delta<-1&&seepShelf.seep>.62&&seepShelf.sod>.67&&seepShelf.cut<.28,
 'The lower fan has a wet grassy shelf beside the gravel bed');
for(let s=3970;s<6970;s+=18){
 const p=track.sample(s);
 for(const d of [-track.width,0,track.width]){
  const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  assert.equal(height(x,z),height(x,z,original),'Grass colonies and erosion preserve the road datum');
 }
}
assert.deepEqual(bayinPastureCoverSites(classic,datum,height,habitat,false),[]);
const roots=bayinPastureCoverField(track);
assert.deepEqual(roots(-407,348,{}),{cover:0,shelter:0});
let highBytes,highSites;
for(const low of [false,true]){
 const asset=readFileSync(new URL('vegetation/pasture-clumps-'+(low?'low':'high')+'.glb',root));
 const meshes=decodeBayinGraminoids(T,buffer(asset),low,pastureFamilies);
 if(low)assert(asset.length<highBytes*.30,'Low quality loads only simpler pasture models');
 else highBytes=asset.length;
 for(const kind of pastureFamilies)for(const form of [0,1]){
  const name=kind+'-'+form+'-';
  const mid=meshes.get(name+'mid'),far=meshes.get(name+'far');
  const main=meshes.get(name+'near');
  const plant=main??mid;
  plant.computeBoundingBox();
  const {min,max}=plant.boundingBox,triangles=mesh=>mesh.index.count/3;
  assert(max.y>.37&&max.y<1.12&&min.y>-.018,'Mesh contains correctly scaled stems above its root plane');
  assert(Math.max(max.x-min.x,max.z-min.z)>.61,'Each mesh includes the basal leaf spread');
  assert(triangles(mid)>triangles(far)*1.8);
  if(main)assert(triangles(main)>triangles(mid)*3,'Near LOD retains folded leaves and full panicles');
 }
 const plants=bayinPastureCoverSites(track,datum,height,habitat,low);
 const represented=new Set(plants.map(p=>p.kind));
 assert.equal(represented.size,3,'Dry, grazed and sheltered forms all grow on the surveyed terrain');
 for(let s=3970;s<=5050;s+=180){
  assert(plants.filter(p=>p.s>=s&&p.s<s+180).length>60,
   'Visible colonies extend through successive bends of the 1.2 km meadow');
 }
 const pass=plants.filter(p=>p.s>=5250&&p.s<6670);
 for(let s=5250;s<6510;s+=190){
  assert(pass.filter(p=>p.s>=s&&p.s<s+190).length>40,
   'Thaw-meadow colonies continue between bends across the south pass');
 }
 assert(pass.filter(p=>p.clearance<40).length>pass.length*.73,
  'The new grass grows primarily within the visible slope foot');
 assert(pass.filter(p=>roots(p.x,p.z,{}).cover>.16).length>pass.length*.45,
  'The south pass leaf clusters and underlying meadow patches share their footprint');
 let seated=0,withRootMat=0;
 for(const p of plants){
  const under=height(p.x,p.z)-p.y;
  assert(under>=0&&under<.33&&p.clearance>=5,'Each root lies inside the ground beyond the road shoulder');
  if(p.clearance<14)seated++;
  if(roots(p.x,p.z,{}).cover>.16)withRootMat++;
 }
 assert(seated>50&&withRootMat>plants.length*.46,'The near leaves grow beside matching underlying short grass');
 if(low)assert(plants.length<highSites*.53);
 else highSites=plants.length;
 for(const mesh of meshes.values())mesh.dispose();
}
console.log('Bayanbulak pasture cover: folded blades and seed meshes, rooted colonies, guarded road and quality tiers pass.');
