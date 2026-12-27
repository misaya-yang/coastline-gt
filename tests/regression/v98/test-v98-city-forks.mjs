import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {installInnerHarbour,innerHarbourBuildings} from '../../../assets/terrain/port-industrial/inner-harbour.mjs';
import {assembly} from '../../../assets/terrain/port-industrial/geometry.mjs';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {offsetPoint} from '../../../src/world/road-network.mjs';

const oldTown=createTrack(T,null,{circuitId:'city',layout:'classic'});
assert(!oldTown.branchById?.has('bonded-scale'));

for(const low of [true,false]){
 const scene=new T.Scene();
 const track=createTrack(T,scene,{circuitId:'city',layout:'grand',quickArt:true});
 const b=track.branchById?.get('bonded-scale');
 assert(b&&b.surface==='wornAsphalt'&&b.width<2*track.width);
 assert(b.end-b.start-b.length>85&&b.length>350,'An actual shortcut through the yard');
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 scene.updateMatrixWorld(true);
 const yard=terrain.group.getObjectByName('Bonded scale / retained lane and inspection works');
 assert(yard,'Scale and the retained assembly must also exist without the optional photographic pack');
 const ground=terrain.renderedGroundY;
 // In the browser the photographic hall replaces the fallback on its
 // new parcel. The old 766,686 anchor now lies under the live road.
 const plan=innerHarbourBuildings.find(site=>site.id==='north-established-receipt');
 const seed=new T.LOD(),parent=new T.Group();
 seed.name='Outer industrial lots / split-bay transit shed';
 seed.position.set(plan.point[0],ground(...plan.point),plan.point[1]);
 seed.addLevel(new T.Group(),0);
 parent.add(seed);
 const originalFetch=globalThis.fetch;
 let loading=false;
 try{
  globalThis.fetch=async url=>new Response(await readFile(url));
  const district=await installInnerHarbour(T,parent,{track,ground,low,scan:false,
   place:(name,[x,z],yaw,build,{datum})=>{
    if(!name.endsWith('/ receiving bays'))return;
    const kit=assembly(T,{});
    build(kit,!low);
    const ramp=kit.finish(name);
    ramp.position.set(x,datum,z);ramp.rotation.y=yaw;ramp.updateMatrixWorld(true);
    for(const mesh of ramp.children){
     const vertices=mesh.geometry.getAttribute('position'),v=new T.Vector3();
     for(let i=0;i<vertices.count;i++){
      v.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
      assert(Number.isFinite(v.y)&&b.project(v.x,v.z).distance>11,'Receiving bay encroaches on the lane');
     }
    }
    loading=ramp.children.length>0;
   }});
  assert.deepEqual(district.userData.innerHarbour.skipped,[]);
  assert(!seed.visible&&seed.levels.length===0&&loading,'One active receipt hall with supported cargo');
 }finally{globalThis.fetch=originalFetch;}
 let min=Infinity,belowSpine=0;
 for(let s=1;s<b.length;s+=1){
  const p=b.sample(s);
  min=Math.min(min,p.y);
  assert(Math.abs(p.y-b.sample(s-1).y)<.09,'Vertical curve of the ramp');
  if(p.y+2<track.sample(b.progressAt(s)).y)belowSpine++;
  for(const d of [0,b.halfWidth,-b.halfWidth]){
   const q=offsetPoint(p,d);
   assert(ground(q.x,q.z)<b.surfaceY(s,d),'Ground emerges in the lane at '+s);
  }
 }
 assert(min>3.8&&min<4.25&&belowSpine>125,'Keep the low weigh lane below the distributor');
 const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),down=new T.Vector3(0,-1,0);
 const at=(s,d,h=0)=>{
  const p=b.sample(s),v=offsetPoint(p,d);
  return new T.Vector3(v.x,p.y+h,v.z);
 };
 for(const layer of low?[0]:[0,1]){
  const parts=yard.children.flatMap(lod=>lod.levels[layer].object.children);
  const ceiling=(s,d)=>{
   ray.set(at(s,d),up);
   return ray.intersectObjects(parts,false)[0]?.distance??Infinity;
  };
  for(const rail of b.rails){
   // Exact centre of each W-beam post. Its foot is .245 m below crown.
   for(let s=rail.start+2.1;s<rail.end-1.3;s+=4.2){
    ray.set(at(s,rail.side*(rail.base(s)+.10),1),down);
    const hit=ray.intersectObjects(parts,false)[0];
    assert(hit&&hit.distance>=1.18&&hit.distance<=1.245,'Unsupported rail at '+s);
   }
  }
  for(const s of [39,b.length-41]){
   ray.set(at(s,b.side*7,1),down);
   const cap=ray.intersectObjects(parts,false)[0];
   assert(cap&&cap.distance<1.6,'Outer wing must close the embankment before the first post');
  }
  for(const d of [-5.25,0,5.25]){
   assert(ceiling(89,d)<8.2&&ceiling(170,d)<9.5,'Pipe bridge and independent weighhouse roof');
  }
  // Sweep across the lane under both spanning structures. Horizontal
  // rays detect posts and braces whose bases are below the asphalt.
  for(let s=45;s<=322;s++){
   const p=b.sample(s);
   for(const d of [-5.25,-3,0,3,5.25])assert(ceiling(s,d)>5.45,'Overhead intrusion at '+s);
   for(const h of [.4,1.75,3.5,5.3]){
    ray.set(at(s,-5.25,h),new T.Vector3(Math.cos(p.yaw),0,-Math.sin(p.yaw)));
    assert((ray.intersectObjects(parts,false)[0]?.distance??Infinity)>10.5,'Lane obstruction at '+s);
   }
  }
 }
}
console.log('Meridian: main and weigh lane grades, retained W-beam feet and swept loading gauge in both tiers');
