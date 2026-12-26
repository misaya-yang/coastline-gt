import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeMeridianWorks} from '../../../assets/terrain/port-industrial/works.mjs';
import {terminalParcels} from '../../../assets/terrain/port-industrial/bulk-terminal.mjs';

const parts={},mat=new T.MeshBasicMaterial({side:T.DoubleSide});
for(const kind of ['gallery','pipes','lighter','loader']){
 let previous=0;
 for(const tier of ['far','near']){
  const id=kind+'-'+tier,url=new URL('../../../assets/terrain/port-industrial/works-freight-'+id+'.bin.gz',import.meta.url);
  const bytes=gunzipSync(readFileSync(url));
  const model=new T.Group();
  parts[id]=model;
  for(const {g} of decodeMeridianWorks(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))){
   assert(g.boundingSphere.radius>0&&Number.isFinite(g.boundingSphere.radius));
   model.add(new T.Mesh(g,mat));
  }
  const triangles=model.children.reduce((a,m)=>a+m.geometry.index.count/3,0);
  assert(triangles>previous,'the cheaper tier retains an actual mesh, the near one adds detail');
  previous=triangles;
  const box=new T.Box3().setFromObject(model);
  if(kind==='loader')assert(box.max.y>26&&box.max.x>29,'luffing head reaches the hold');
  if(kind==='lighter')assert(box.min.y<-1&&box.max.z-box.min.z>52,'cargo lighter extends below the tide');
 }
}

let minHeight=Infinity,minBottom=Infinity;
for(const layout of ['classic','grand'])for(const low of [true,false]){
 const track=createTrack(T,null,{circuitId:'city',layout,quickArt:low});
 const terrain=createTerrain(T,new T.Scene(),track,{low,quickArt:low});
 await terrain.scansReady;
 const ground=terrain.renderedGroundY,parcels=terminalParcels(track,ground);
 const count=k=>parcels.filter(a=>a.kind===k).length;
 assert.equal(count('loader'),layout==='grand'?4:1);
 assert.equal(count('lighter'),count('loader'));
 assert.equal(count('pipes')+count('gallery'),layout==='grand'?6:1);
 assert.equal(count('rail'),layout==='grand'?11:3);
 for(const site of parcels){
  const {kind,x,y,z,yaw}=site,c=Math.cos(yaw),s=Math.sin(yaw);
  const world=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
  if(kind==='rail'){
   for(const end of [-1,1])for(const side of [-1,1]){
    const [tx,tz]=world(side*4.65,end*19.91),p=track.project(tx,tz);
    assert(ground(tx,tz)>y-site.depth,'no exposed bottom face on the container ramps');
    assert(Math.hypot(tx-p.x,tz-p.z)>track.width+4.4,'railways clear the outside of the guardrail');
   }
   continue;
  }
  const model=parts[kind+(low?'-far':'-near')];
  model.position.set(x,y,z);model.rotation.y=yaw;model.updateMatrixWorld(true);
  if(kind==='lighter'){
   for(const mesh of model.children){
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)if(pos.getY(i)<0){
     const gap=y+pos.getY(i)-ground(...world(pos.getX(i),pos.getZ(i)));
     minBottom=Math.min(minBottom,gap);
     assert(gap>0,'loaded hull kept off the bank and seabed');
    }
   }
  }
  if(!site.station)continue;
  for(const u of [-19.29,-15.19,15.19,19.29])for(const v of [-2.37,2.37]){
   const pad=ground(...world(u,v));
   assert(pad>y-4.7&&pad<y+.8,'grouted tower foundation bears on the rendered apron');
  }
  for(let i=-9;i<=9;i++){
   const [tx,tz]=world(i,0),route=track.project(tx,tz);
   const ray=new T.Raycaster(new T.Vector3(tx,route.y,tz),new T.Vector3(0,1,0));
   const hit=ray.intersectObject(model,true)[0];
   assert(hit&&hit.distance>7,'over-road conveyor and pipework must clear the full crossing');
   minHeight=Math.min(minHeight,hit.distance);
  }
 }
}
console.log('Meridian classic and grand, both tiers. Minimum headroom',minHeight.toFixed(2),'m, minimum hull clearance',minBottom.toFixed(2),'m');
