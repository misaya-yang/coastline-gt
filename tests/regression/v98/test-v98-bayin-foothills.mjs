import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {bayinAlluvium} from '../../../assets/terrain/bayin-alluvium.mjs';
import {decodeBayinReaches} from '../../../assets/terrain/bayin-sculpted-reaches.mjs';
import {loadBayinLandscape,decodeBayinField,decodeBayinFoothills,settleBayinPass} from '../../../assets/terrain/bayin-landscape.mjs';
import {bayinBedPlan,bayinBedScan} from '../../../assets/terrain/bayin-outcrops.mjs';
import {bayinWaterShelter} from '../../../assets/terrain/bayin-pools.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';

function bytes(path){
 const raw=gunzipSync(readFileSync(new URL('../../../assets/terrain/'+path+'.gz',import.meta.url)));
 return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
}
const dem=decodeBayinField(bytes('bayin/tianshan-field.bin'),bytes('bayin/east-wall.bin'),bytes('bayin/tributaries.bin'));
const reaches=decodeBayinReaches(bytes('bayin/long-reaches.bin'));
const source=decodeOutcrop(T,bytes('alpine-outcrops/mountainside-far.geo'));
const slab=bayinBedScan(source),rock=slab.attributes.position;
const input=bytes('bayin/foothills.bin'),erode=decodeBayinFoothills(input);
assert.throws(()=>decodeBayinFoothills(input.slice(0,-1)),/foothills/);
assert.deepEqual(slab.attributes.uv.array,source.attributes.uv.array);
const malformed=input.slice(0);
new Float32Array(malformed,8,2)[1]=-2040;
assert.throws(()=>decodeBayinFoothills(malformed),/spacing/);
assert.equal(source.boundingBox.min.y,0,'The shared source scan remains upright for the original canyon cuts');
assert(slab.boundingBox.min.y<-.55&&slab.boundingBox.max.y>.18,'Preserve a broken face and deeply rolled cut edges');
let highBeds;

for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'bayin',layout:'grand',quickArt:low});
 const world=createTerrain(T,new T.Scene(),track,{low,quickArt:low});
 dem.measuredDrainage=true;
 dem.alluvium=bayinAlluvium(track,dem,reaches);
 dem.fairSaddles=(axis,y,p,dist)=>{
  const old=y.slice();
  settleBayinPass(axis,old,p.slice(),dist);
  erode(axis,y,p,dist);
  const response=[0,0,0];
  const mountain=[0,0],valley=[0,0];
  for(let i=0;i<y.length;i++){
   assert(y[i]===p[3*i+1]);
   if(dist[i]<=24||old[i]<=23.5)assert.equal(y[i],old[i]);
   const delta=y[i]-old[i];
   if(Math.abs(delta)<.45)continue;
   response[delta<0?0:1]++;
   if(dist[i]<120)response[2]++;
   const x=axis[i%axis.length],z=axis[Math.floor(i/axis.length)];
   if(x>160&&x<333&&z>-1060&&z< -786)mountain[delta<0?0:1]++;
   if(x>376&&x<671&&z>256&&z<575)valley[delta<0?0:1]++;
  }
  assert(response.every(n=>n>8000),'There must be real erosion and deposits, including outside the immediate road corridor');
  assert(mountain.every(n=>n>30)&&valley.every(n=>n>25),'The high pass and eastern valley both have incisions and raised shoulders');
 };
 world.groundY.setSurvey(dem);
 const height=world.renderedGroundY;
 const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
 const beds=bayinBedPlan(T,track,datum,height,low);
 const p=new T.Vector3(),totals=Array(Math.ceil(track.length/1000)).fill(0);

 for(const row of beds){
  let buried=0,underEdge=0,edge=0,rise=-100;
  const {x,z,s,span,matrix}=row;
  totals[Math.floor(s/1000)]++;
  assert(datum.near(x,z).d>track.width+7+.90*span,'The complete exposure clears the shoulder');
  for(let j=0;j<rock.count;j++){
   p.fromBufferAttribute(rock,j).applyMatrix4(matrix);
   const h=p.y-height(p.x,p.z);
   if(h<0)buried++;
   rise=Math.max(rise,h);
   if(Math.max(Math.abs(rock.getX(j)), Math.abs(rock.getZ(j)))>.48){
    edge++;
    if(h<0)underEdge++;
   }
  }
  assert.equal(underEdge,edge,'No open rectangular scan edge can stand above the finished grade');
  assert(buried>rock.count*.57&&rise>0&&rise<.52*span,'Bury the base without losing the rocky core');
 }
 assert(totals.every(n=>n>0),'Exposures follow the full route, not just the high pass');
 const pool=[20,22,7, 12,22,7];
 const horizon=bayinWaterShelter(pool,[1,-1],(x,z)=>x>30?30:21,low);
 assert(horizon[0]>100&&horizon.slice(1).every(v=>v===0),
  'Only the ray towards the raised eastern bank loses its sky reflection');
 await world.scansReady;
}

// Exercise the real loader. A normal map and erosion key are a pair only
// when the runtime survey has all the inputs used by slope-reference.mjs.
const savedFetch=globalThis.fetch;
const route=createTrack(T,null,{circuitId:'bayin',layout:'grand'});
try{
 for(const missing of ['east-wall.bin.gz','short-east-wall','tributaries.bin.gz','bad-tributary-header',
  'tianshan-drainage.webp','tianshan-drainage-lo.webp','foothills.jpg',null]){
  const low=missing==='tianshan-drainage-lo.webp',suffix=low?'-lo':'';
  const released=[];
  class StubLoader{
   async loadAsync(url){
    const id=new URL(url).pathname.split('/').pop();
    if(id===missing)throw Error('Missing '+id);
    const map=new T.Texture();
    map.name=id;
    map.addEventListener('dispose',()=>released.push(id));
    return map;
   }
  }
  globalThis.fetch=async url=>{
   if(url.pathname.endsWith('/'+missing))return {ok:false,status:404};
   let raw=gunzipSync(readFileSync(url));
   if(missing==='short-east-wall'&&url.pathname.endsWith('/east-wall.bin.gz'))raw=raw.subarray(0,-1);
   if(missing==='bad-tributary-header'&&url.pathname.endsWith('/tributaries.bin.gz'))raw[0]=0;
   return {ok:true,arrayBuffer:async()=>raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)};
  };
  const result=await loadBayinLandscape({...T,TextureLoader:StubLoader},{track:route,low});
  assert.equal(result.assembled,!missing,'Incomplete geometry basis must disable the key: '+missing);
  assert.equal(result.sample.fairSaddles===settleBayinPass,!!missing);
  assert.equal(result.relief.name,missing?'tianshan-relief'+suffix+'.jpg':'foothills.jpg');
  assert.equal(result.sample.measuredDrainage,missing!=='tianshan-drainage'+suffix+'.webp');
  assert.equal(released.includes('foothills'+suffix+'.jpg'),!!missing&&missing!=='foothills.jpg');
 }
}finally{globalThis.fetch=savedFetch;}
console.log('Bayanbulak foothills, both survey grids, embedded scan edges, bank reflections and partial-layer fallback verified.');
