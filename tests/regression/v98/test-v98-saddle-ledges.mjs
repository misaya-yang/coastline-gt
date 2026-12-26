import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';
import {decodeHarunaElevation} from '../../../assets/terrain/haruna-geology/elevation.mjs';
import {harunaFramePlan} from '../../../assets/terrain/haruna-slope-frame.mjs';
import {saddleSites,shapeLedge,harunaToeSites} from '../../../assets/terrain/haruna-geology/saddle-ledges.mjs';
import {harunaDrainageClear} from '../../../assets/terrain/haruna-drainage.mjs';

function field(path){
 const data=gunzipSync(readFileSync(new URL('../../../assets/terrain/'+path,import.meta.url)));
 return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
}
for(const low of [false,true]){
 const track=createTrack(T,null,{circuitId:'akina',quickArt:true});
 const terrain=createTerrain(T,new T.Scene(),track,{low,quickArt:true});
 const surface=terrain.renderedGroundY;
 const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
 const probes=[];
 for(let s=1800;s<2220;s+=2){
  const p=track.sample(s);
  for(const d of [-track.width-3,0,track.width+3]){
   const x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw);
   probes.push([x,z,surface(x,z)]);
  }
 }
 terrain.groundY.setSurvey(decodeHarunaElevation(field('haruna-geology/haruna-elevation.bin.gz')));
 for(const [x,z,y] of probes)assert.equal(surface(x,z),y);
 const scan=decodeOutcrop(T,field('alpine-outcrops/mountainside-'+(low?'far':'near')+'.geo.gz'));
 const sites=saddleSites(T,track,surface,datum);
 assert(sites.length>=9&&sites.length<=18);
 let nearest=Infinity,minCoverage=1,maxCoverage=0;
 for(const site of sites){
  const rock=shapeLedge(T,scan,surface,site);
  assert.equal(rock.index,scan.index);
  assert.equal(rock.attributes.uv,scan.attributes.uv);
  const {position:p,normal:n}=rock.attributes;
  let buried=0,exposed=0;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),gap=p.getY(i)-surface(x,z);
   if(gap<-.035)buried++;
   if(gap>.065)exposed++;
   const normal=new T.Vector3().fromBufferAttribute(n,i);
   assert(Math.abs(normal.length()-1)<.002);
   if(i%31===0)nearest=Math.min(nearest,datum.near(x,z).d);
  }
  assert(buried>p.count*.12&&exposed>p.count*.015,site.s+' exposed and buried rock must coexist');
  minCoverage=Math.min(minCoverage,exposed/p.count);
  maxCoverage=Math.max(maxCoverage,exposed/p.count);
 }
 assert(nearest>track.width+5,'no rock enters the guardrail envelope');
 const lowerScan=low?scan:decodeOutcrop(T,field('alpine-outcrops/mountainside-far.geo.gz'));
 const toes=harunaToeSites(T,track,surface,datum);
 for(const [from,to] of [[226,490],[914,1118],[1262,1524],[1590,1770],[3457,3676]]){
  assert(toes.some(t=>t.s>=from&&t.s<=to),'Foot of the lava flows reaches the forest at '+from);
 }
 for(const site of toes){
  const rock=shapeLedge(T,lowerScan,surface,site);
  const {position,normal,seam}=rock.attributes;
  assert.ok(rock.index.count<lowerScan.index.count,'Buried rock is trimmed from smaller ledges');
  let exposed=0,outward=0;
  for(let i=0;i<position.count;i+=11){
   const x=position.getX(i),z=position.getZ(i);
   assert.ok(datum.near(x,z).d>track.width+4.7,'Fitted scan clears the road');
   if(seam.getX(i)<.08)continue;
   exposed++;
   const p=track.project(x,z);
   assert.ok(harunaDrainageClear(p.s,p.lateral,0),'No exposed geology in a concrete drain');
   if(new T.Vector3().fromBufferAttribute(normal,i).dot(site.normal)>0)outward++;
  }
  assert.ok(exposed>0&&outward>.7*exposed,'Visible scan faces downhill at '+site.s);
 }
 const works=harunaFramePlan(track,surface,datum);
 const anchors=works.anchors.filter(([x,,z])=>{const {s}=track.project(x,z);return s>=1930&&s<=2080;});
 assert(anchors.length>=15,'the saddle cut must carry structural plates');
 console.log('Haruna saddle',{low,count:sites.length,minCoverage,maxCoverage,nearest,anchors:anchors.length});
}
