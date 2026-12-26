// Validate the actual runtime bytes, planted stocks and their effect on
// the standing forest. No screen-space thresholds or frozen trees.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderSuccession} from '../../../assets/terrain/woodland-v98/forest-skirts.mjs';
import {availableCanopy,stageStand,stockNames,decodeCanopy} from '../../../assets/terrain/woodland-v98/stand-canopy.mjs';

const terrainBase=new URL('../../../assets/terrain/',import.meta.url);
function unpack(path){
 const bytes=gunzipSync(readFileSync(new URL(path,terrainBase)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const tiers=['near','mid','far'].map(tier=>decodeCanopy(T,unpack('woodland-v98/canopy-'+tier+'.bin.gz')));
assert.equal(stockNames.length,5);
assert.equal(availableCanopy([null,null,tiers[2]],false),null,'both detail requests failed, revert to local trees');
assert.equal(availableCanopy([tiers[0],tiers[1],null],false),null,'never run a near mesh across the horizon');
assert.equal(availableCanopy([null,tiers[1],tiers[2]],false)[0][1],tiers[2][0]);
assert.equal(availableCanopy([tiers[2]],true)[2][0],tiers[2][2]);
for(const [i,name] of stockNames.entries()){
 let last=Infinity;
 const extent=new T.Vector3();
 for(const [tier,stocks] of tiers.entries()){
  const [body,crown]=stocks[i];
  const triangles=(body.index.count+crown.index.count)/3;
  assert(triangles<last&&triangles<[8000,2800,920][tier],name+' has a distinct cheaper tier');
  last=triangles;
  const box=crown.boundingBox,shape=box.getSize(new T.Vector3());
  assert(body.boundingBox.min.y<-.065,'base remains beneath the local origin');
  assert(box.min.y>.025&&box.max.y>.95,'terminal shoots and a clear collar');
  assert(Math.min(shape.x,shape.z)>.51,'the crown has depth across both axes');
  if(!tier)extent.copy(shape);
  else assert(shape.distanceTo(extent)<.17,'retain the canopy between LODs');
  const sectors=new Set();
  for(const g of [body,crown]){
   const {position:p,normal:n,uv}=g.attributes;
   for(let j=0;j<p.count;j++){
    assert(Math.abs(Math.hypot(n.getX(j),n.getY(j),n.getZ(j))-1)<.02);
    assert(uv.getX(j)>=0&&uv.getX(j)<=1&&uv.getY(j)>=0&&uv.getY(j)<=1);
    if(g===crown&&Math.hypot(p.getX(j),p.getZ(j))>.1)
     sectors.add(Math.floor((Math.atan2(p.getX(j),p.getZ(j))+Math.PI)*8/Math.PI));
   }
  }
  assert(sectors.size>=14,'lateral shoots occupy the whole stem circumference');
 }
}
const divide=decodeDivide(unpack('grand/alder-divide.bin.gz'));
for(const layout of ['classic','grand'])for(const low of [true,false]){
 const track=createTrack(T,null,{circuitId:'forest',layout,quickArt:low});
 if(layout==='grand')track.divideElevation=divide;
 const terrain=createTerrain(T,new T.Scene(),track,{quickArt:low,low});
 await terrain.scansReady;
 const ground=terrain.renderedGroundY;
 const datum={near(x,z){const p=track.project(x,z);return {d:Math.abs(p.lateral),s:p.s};}};
 const sites=alderSuccession(track,ground,datum,terrain.landmarks,[],low);
 const previous=sites.conifers.map(row=>row.height);
 stageStand(track,sites,ground,(x,z)=>.5+.5*Math.cos(x+.79*z));
 assert(sites.riparian.some(p=>p.openAlder)&&sites.conifers.some(p=>p.moistStand));
 assert(sites.conifers.some((row,i)=>row.dominant&&row.height>1.2*previous[i]));
 const margin=[...sites.riparian,...sites.conifers].filter(p=>p.recruit);
 assert(margin.some(p=>p.species==='river')&&margin.some(p=>p.type!==undefined));
 const sectors=new Set();
 for(const site of margin){
  const {x,z,y,height}=site;
  assert(y<ground(x,z)&&height>0&&height<28);
  const hit=track.project(x,z);
  assert(Math.abs(hit.lateral)>track.width+6.2,'a recovering bank keeps the entire road margin');
  sectors.add(Math.floor(hit.s*4/track.length));
 }
 assert.equal(sectors.size,4,'regrowth reaches both sides of the loop');
 console.log(layout,low?'low':'high',margin.length,'bank recruits, buried collars and clear shoulders');
}
