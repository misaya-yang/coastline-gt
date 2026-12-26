import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {redMesaPiedmont,piedmontBatches,piedmontCommunities,decodeScree,exposedBenchSurface} from '../../../assets/terrain/desert-survey/alluvial-fans.mjs';

const asset=file=>gunzipSync(readFileSync(new URL('../../../assets/terrain/desert-survey/'+file,import.meta.url)));
const profile=decodeRedCanyon(Uint8Array.from(asset('red-canyon-height.bin.gz')).buffer);
const small=decodeScree(T,asset('scree-low.bin.gz')),large=decodeScree(T,asset('scree.bin.gz'));
assert.throws(()=>decodeScree(T,asset('scree-low.bin.gz').subarray(0,113)),/Incomplete/);
for(const [i,rock] of large.entries()){
 assert(small[i].index.count<rock.index.count*.4);
 for(const g of [rock,small[i]]){
  assert(g.attributes.normal.normalized&&g.attributes.uv.normalized);
  assert.equal(g.boundingBox.min.y,0);
  const size=g.boundingBox.getSize(new T.Vector3());
  assert(Math.max(size.x,size.z)>.92&&size.y>.18,'Keep measured stone dimensions in both Blender tiers');
 }
}
// A fragment lying on a bank must not be buried in the underlying DEM.
// The calibration point lies off-vertex on a graded, rectangular parcel.
const group=new T.Group(),g=new T.BufferGeometry();
g.setAttribute('position',new T.Float32BufferAttribute([0,2,0,0,3,2,2,4,0],3));
g.setAttribute('chalkBeds',new T.Float32BufferAttribute(new Float32Array(12),4));
g.setIndex([0,1,2]);group.add(new T.Mesh(g));
const exposed=exposedBenchSurface(group,()=>.6);
assert.equal(exposed(.5,.5),2.75);assert.equal(exposed(2,2),.6);

for(const layout of ['classic','grand']){
 let detailed;
 for(const low of [false,true]){
  const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout,quickArt:true});
  const terrain=createTerrain(T,scene,track,{low});
  await terrain.scansReady;
  terrain.groundY.setRedCanyon(profile,surveyedRedCanyonHeight,weatherBeds);
  const ground=terrain.renderedGroundY,datum={near(x,z){
   const q=track.project(x,z);
   return {d:Math.hypot(q.x-x,q.z-z)};
  }};
  const env={track,ground,datum,low},field=redMesaPiedmont(env);
  const meshes=piedmontBatches(T,terrain.group,env,field);
  assert(meshes.length>5);
  const sites=piedmontCommunities(env,field);
  assert.deepEqual(new Set(sites.map(s=>s.species)),new Set(['stone','talus','scrub','grass','tea','juniper']));
  if(low)assert(sites.length<detailed*.79);
  else detailed=sites.length;
  const cover=new Set(),max=layout==='grand'?7:2;
  for(const site of sites){
   assert(datum.near(site.x,site.z).d>track.width+4.34,'Preserve the drivable shoulder');
   assert(site.y<field.surface(site.x,site.z));
   if(site.species==='juniper'||site.species==='scrub')cover.add(Math.floor(track.project(site.x,site.z).s/1000));
  }
  assert.equal(cover.size,max+1,'No woody-cover cutoff at the classic finish on the long route');
  for(const mesh of meshes){
   const {attributes:{position:p,normal:n},index}=mesh.geometry;
   for(let j=0;j<index.count;j+=51){
    const k=index.getX(j);
    assert(n.getY(k)>0,'Top-facing fan triangles');
    const x=p.getX(k),z=p.getZ(k),y=p.getY(k);
    assert(datum.near(x,z).d>track.width+4.14);
    assert(field.surface(x,z)>y-.002,'Plants are grounded on the drawn triangle, including apron joins');
   }
  }
  for(let s=0;s<track.length;s+=13){
   const {x,z,yaw}=track.sample(s);
   for(const d of [-track.width-2.5,0,track.width+2.5]){
    const q=[x+d*Math.cos(yaw),z-d*Math.sin(yaw)];
    assert.equal(field.surface(...q),ground(...q));
   }
  }
 }
}
console.log('Red Mesa: two surveyed layouts, rooted dry washes, CC0 scree and protected shoulders.');
