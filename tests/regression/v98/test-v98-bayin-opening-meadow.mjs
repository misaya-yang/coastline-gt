import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinField} from '../../../assets/terrain/bayin-landscape.mjs';
import {decodeBayinReaches} from '../../../assets/terrain/bayin-sculpted-reaches.mjs';
import {
 bayinOpeningBankSites,
 buildBayinBankLipCells,
 decodeBayinBankLips,
} from '../../../assets/terrain/bayin-bank-lips.mjs';

const root=new URL('../../../assets/terrain/bayin/',import.meta.url);
const unpack=file=>gunzipSync(readFileSync(new URL(file,root)));
function buffer(file){
 const bytes=unpack(file);
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const terrain=decodeBayinField(buffer('tianshan-field.bin.gz'),buffer('east-wall.bin.gz'));
const reaches=decodeBayinReaches(buffer('long-reaches.bin.gz'));
const track=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const habitat=bayinAlluvium(track,terrain,reaches),original=bayinAlluvium(track,terrain);
const field=(sample,x,z)=>sample(x,z,terrain(x,z).y,datum.near(x,z).d);
const surface=(x,z)=>terrain(x,z).y+field(habitat,x,z).delta;

for(const [x,z] of [[-481,344],[-469,411],[-351,558],[-192,505]]){
 const ground=field(habitat,x,z);
 assert(ground.delta-field(original,x,z).delta<-.9&&ground.damp>.33,
  'Each painted outlet cuts a real damp depression into the opening pasture');
}
assert(field(habitat,-318,487).delta-field(original,-318,487).delta>.45,
 'Low meadow ridge separates the shallow outlets');
for(const [crestX,crestZ,cutX,cutZ,sectionHeight] of [
 [-637,587,-649,523,33],[-358,700,-357,664,8],
]){
 const crest=reaches.sample(crestX,crestZ,{}),cut=reaches.sample(cutX,cutZ,{});
 assert(crest.delta-cut.delta>sectionHeight&&crest.cut>.58,
  'The mountain foot has distinct exposed ridges and incised gullies');
}
for(let s=535;s<1100;s+=11){
 const p=track.sample(s);
 for(const offset of [-track.width-7,0,track.width+7]){
  const x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
  if(datum.near(x,z).d>track.width+7)continue;
  assert.deepEqual(field(habitat,x,z),field(original,x,z),'The graded road apron is protected');
 }
}

const classic=createTrack(T,null,{circuitId:'bayin'});
assert.deepEqual(bayinOpeningBankSites(classic,datum,surface,habitat,false),[]);
let high;
for(const low of [false,true]){
 const tier=low?'low':'high';
 const forms=decodeBayinBankLips(JSON.parse(unpack(`vegetation/bank-lips-${tier}.json.gz`)));
 const sites=bayinOpeningBankSites(track,datum,surface,habitat,low);
 assert.equal(new Set(sites.map(p=>p.form)).size,3);
 for(let start=550;start<1080;start+=94){
  assert(sites.filter(p=>p.s>=start&&p.s<start+94).length>3,
   'Seated banks continue between adjacent driver viewpoints');
 }
 const cells=buildBayinBankLipCells(T,forms,sites,datum,track,surface,low);
 let triangles=0,lift=0,buried=0;
 for(const cell of cells){
  triangles+=cell.index.count/3;
  const p=cell.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),dy=p.getY(i)-surface(x,z);
   assert(datum.near(x,z).d>=track.width+6.799);
   assert(dy>-.34&&dy<.68,'Bank cross-section meets its actual ground');
   if(dy>.2)lift++;
   if(dy<-.06)buried++;
  }
  cell.dispose();
 }
 assert(lift>40&&buried>200,'Bank lip extends above the bed and its skirt is buried');
 if(low)assert(triangles<high*.27,'Low quality retains all bank forms with a simpler mesh budget');
 else high=triangles;
}
console.log('Bayanbulak opening outlets, protected road apron, continuous bank placement and bank LOD pass.');
