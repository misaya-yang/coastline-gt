import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installAlpineRoadFoot} from '../../../assets/terrain/alpine-toe.mjs';
import {seatAlpineClast} from '../../../assets/terrain/alpine-talus.mjs';
import {seeded95} from '../../../assets/terrain/natural-cuts.mjs';
import {cableway} from '../../../assets/terrain/grand/skyways.mjs';

const track=createTrack(T,null,{circuitId:'alpine',layout:'grand'});
const datum={near(x,z){return {d:Math.abs(track.project(x,z).lateral)};}};
const ground=(x,z)=>track.project(x,z).y-.02;
function check(low){
  const parent=new T.Group(),rocks=[],plants=[];
  const result=installAlpineRoadFoot(T,parent,{
    track,datum,low,ground,random:seeded95(67139),
    rock:(...r)=>rocks.push(r),meadow:(...m)=>plants.push(m),
  });
  const meshes=parent.children[0].children;
  let triangles=0;
  const bands=new Set();
  const corridors=[[3400,3740,'meadow'],[4490,4760,'cut'],[5050,5370,'saddle'],
    [6260,6510,'snowline'],[7790,8100,'return']];
  for(const mesh of meshes){
    const {position}=mesh.geometry.attributes,{array}=mesh.geometry.index;
    triangles+=array.length/3;
    for(const index of new Set(array)){
      const x=position.getX(index),y=position.getY(index),z=position.getZ(index);
      assert(Number.isFinite(y)&&Math.abs(y-ground(x,z))<3.8);
      const p=track.project(x,z);
      assert(Math.abs(p.lateral)>track.width+3.47);
      const corridor=corridors.find(([from,to])=>p.s>from&&p.s<to);
      assert(corridor,`Unexpected road-foot station ${p.s}`);
      bands.add(corridor[2]);
    }
  }
  assert.deepEqual([...bands].sort(),corridors.map(c=>c[2]).sort());
  const camera={position:new T.Vector3(4000,0,4000)};
  result.update(camera);
  assert(meshes.every(mesh=>!mesh.visible));
  const p=track.sample(5152);
  camera.position.set(p.x,p.y,p.z);
  result.update(camera);
  assert(meshes.some(mesh=>mesh.visible)&&meshes.some(mesh=>!mesh.visible));
  return {triangles,rocks:rocks.length,plants:plants.length};
}

const high=check(false),low=check(true);
assert(low.triangles<high.triangles*.60&&low.rocks<high.rocks*.63&&low.plants<high.plants*.53);
console.log(`Alpine road-foot clearance and two cull ranges: ${high.triangles}/${low.triangles} high/low draped triangles.`);

const rim=[[-.52,-.42,-.27],[.51,-.45,-.32],[.32,-.52,.43],[-.43,-.49,.38]];
const roughSlope=(x,z)=>.54*x-.43*z+.24*Math.cos(x*2.2+z*.81);
const clast=seatAlpineClast(T,roughSlope,rim,6,2,[3.1,1.46,2.8],.68,.54,-.43);
const transform=new T.Matrix4().compose(new T.Vector3(...clast.p),
  new T.Quaternion().setFromEuler(new T.Euler().fromArray(clast.rotation)),new T.Vector3(...clast.size));
const testPoint=new T.Vector3();
for(const q of rim){
  testPoint.fromArray(q).applyMatrix4(transform);
  assert(roughSlope(testPoint.x,testPoint.z)-testPoint.y>.08,'Every rotated downhill socket is buried');
}
testPoint.set(0,.49,0).applyMatrix4(transform);
assert(testPoint.y>roughSlope(testPoint.x,testPoint.z)+.25,'An anchored rock still breaks the hillside silhouette');

const pads=[],shafts=[];
const slope=(x,z)=>.47*x-.53*z;
const {towers}=cableway({
  T,track,ground:slope,low:true,root:new T.Group(),block(){},
  pad(p,width){pads.push({p,width});},
  beam(_kind,_tint,a,b,size){if(size===1.04)shafts.push({a,b});},
});
assert.equal(shafts.length,4);
assert.equal(pads.length,towers.length*2);
for(let i=0;i<towers.length;i++){
  const [lower,upper]=pads.slice(i*2,i*2+2),shaft=shafts[i],{p,top}=towers[i];
  assert(upper.p[1]-slope(p[0],p[2])<=1.12,'Cap remains close to the drilled slope');
  assert(Math.abs(upper.p[1]-lower.p[1]-.56)<1e-9&&lower.width>upper.width);
  assert.deepEqual(shaft.a,upper.p,'Mast physically meets the upper cap');
  assert.equal(shaft.b[1],top,'Cable sheave elevation remains fixed');
}
