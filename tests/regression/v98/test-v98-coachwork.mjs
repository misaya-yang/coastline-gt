import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createCar,EXHAUST_PORTS} from '../../../src/vehicles/car.mjs';
import chiron from '../../../assets/cars/chiron/meta.mjs';

for(const model of ['r8','amggt']){
  const {root}=await createCar(T,new T.Scene(),{model});
  const glass=root.getObjectByName(model+' / body / glass');
  assert.ok(glass.material.transparent&&glass.material.depthWrite===false,'glazing must reveal the cabin');
  assert.ok(glass.material.metalness===0,'retain dielectric glazing');
  assert.equal(glass.material.side,T.FrontSide,'one glass surface contributes at the outer interface');
  const cabin=root.getObjectByName(model+' / Hand-trimmed seat faces');
  assert.ok(cabin.geometry.getAttribute('normal').count>400,'real upholstery behind the lens');
  assert.ok(cabin.geometry.index.count>800&&cabin.geometry.index.count<16000,'bound local cabin geometry');
  glass.geometry.computeBoundingBox();
  cabin.geometry.computeBoundingBox();
  assert.ok(cabin.geometry.boundingBox.max.x<.61&&cabin.geometry.boundingBox.max.y<glass.geometry.boundingBox.max.y);
  const mirror=root.getObjectByName(model+' / body / mirror');
  assert.ok(mirror&&!mirror.material.transparent&&mirror.material.metalness>.8);
}

const {root}=await createCar(T,new T.Scene(),{model:'chiron'});
const tubes=root.getObjectByName('Chiron / Carbon deposits inside the exhausts');
const ports=EXHAUST_PORTS.chiron;
assert.equal(ports.length,4);
const ray=new T.Raycaster(undefined,new T.Vector3(0,0,1),.005,.40);
tubes.updateWorldMatrix(true,false);
for(const [x,y,z] of ports){
  ray.ray.origin.set(x,y,z-.015);
  const [throat]=ray.intersectObject(tubes);
  assert.ok(throat&&throat.distance>.05&&throat.distance<.14,'a recessed bore belongs to each emitter');
}
assert.ok(root.getObjectByName('Chiron / expanded cooling-outlet mesh').geometry.index.count>1800);
console.log('PASS modeled cabins visible through glass, separate door mirrors, integrated Chiron cooling and four recessed ports.');

for(const model of ['930','r8','amggt','gt3','chiron','svj']){
  const played=await createCar(T,new T.Scene(),{model});
  const body=played.root.getObjectByName(model+' | coachwork');
  const plate=body.getObjectByName(model+' / stamped road registration');
  const vertices=plate.geometry.attributes.position,uv=plate.geometry.attributes.uv;
  plate.geometry.computeBoundingBox();
  assert.equal(body.children.includes(plate),true,'registration stays attached to sprung body');
  for(let i=0;i<vertices.count;i++){
    assert.ok(vertices.getX(i)*(uv.getX(i)-.5)<=1e-7,'text must face the viewer from behind');
  }
  const {min,max}=plate.geometry.boundingBox;
  const center=plate.geometry.boundingBox.getCenter(new T.Vector3());
  body.updateWorldMatrix(true,true);
  for(const v of [-.25,0,.25])for(const u of [-.27,0,.27]){
    const origin=new T.Vector3(center.x+(max.x-min.x)*u,center.y+(max.y-min.y)*v,min.z-.26);
    ray.set(body.localToWorld(origin),new T.Vector3(0,0,1));
    const [hit]=ray.intersectObjects(body.children.filter(o=>o.visible&&o.isMesh));
    assert.equal(hit?.object,plate,model+' rear trim cannot occlude the registration');
  }
}
console.log('PASS correctly oriented rear plates clear the coachwork on all six types.');

const shell=root.getObjectByName('chiron | coachwork');
const nose=shell.getObjectByName('Chiron / Atelier blue · forward shell');
const shoulder=shell.getObjectByName('Chiron / Atlantic indigo · clamshell');
const first=new T.Vector3(),edgeA=first.clone(),edgeB=first.clone();
for(const [mesh,minFaces,maxFaces] of [[nose,4700,5000],[shoulder,5400,5800]]){
  const {index,attributes:{position}}=mesh.geometry;
  assert.ok(index.count/3>=minFaces && index.count/3<=maxFaces,'bound local shell tessellation');
  for(let i=0;i<index.count;i+=3){
    first.fromBufferAttribute(position,index.getX(i));
    edgeA.fromBufferAttribute(position,index.getX(i+1)).sub(first);
    edgeB.fromBufferAttribute(position,index.getX(i+2)).sub(first);
    assert.ok(edgeA.cross(edgeB).length()>5e-7,'no collapsed triangles in either painted skin');
  }
}
root.updateWorldMatrix(true,true);
for(const {axle,xyz:[x,y,z],sign,r} of chiron.corners){
  if(axle!=='front')continue;
  const sideRay=new T.Raycaster(undefined,new T.Vector3(-sign,0,0),0,.48);
  for(const angle of [52,60,70,80,90,100,108]){
    const a=angle*Math.PI/180;
    function hitsFender(radius){
      sideRay.ray.origin.copy(nose.localToWorld(first.set(x+sign*.64,y+Math.sin(a)*radius,z+Math.cos(a)*radius)));
      return sideRay.intersectObject(nose).length>0;
    }
    assert.equal(hitsFender(r-.003),false,'front wheel opening stays clear at the nominal tyre radius');
    assert.equal(hitsFender(r+.020),true,'front wheel opening meets the skin along the upper arc');
  }
}
const trim=shell.getObjectByName('Chiron / Machined wheels and signature C rails');
const rims=[];
root.traverse(o=>{
  if(o.name==='Chiron / Classique forged wheel barrel and Y spokes')rims.push(o);
});
assert.equal(rims.length,4);
for(const wheel of rims){
  assert.notEqual(wheel.material,trim.material);
  assert.ok(wheel.material.roughness>trim.material.roughness);
  assert.ok(wheel.material.envMapIntensity<trim.material.envMapIntensity);
}
console.log('PASS Chiron wheel openings clear the tyres, both curved shells stay within their mesh budget, wheel barrels use their own finish.');
