import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadCar as loadR8} from '../../../assets/cars/r8/loader.mjs';
import {loadCar as loadAMG} from '../../../assets/cars/amggt/loader.mjs';
import {mount, specs} from '../../../assets/cars/cabins/sport.mjs';
import {attachDriver} from '../../../src/vehicles/driver-hands.mjs';
import {cabinIslands} from '../../../assets/cars/cabin-mesh-kit.mjs';
import {panePoint} from '../../../src/render/windscreen.mjs';

const snapshots = [];
for (const [model, load] of [['r8', loadR8], ['amggt', loadAMG]]) {
  const donor = await load(T);
  const skin = new T.Group();
  donor.mount('body', skin);
  skin.updateMatrixWorld(true);
  const specification = specs[model];
  const originalGlass = skin.getObjectByName(specification.glass);
  assert.equal(originalGlass.isMesh, true);
  const originalMirror = skin.getObjectByName(model + ' / body / mirror');
  assert.equal(originalMirror.isMesh, true);
  if(model==='amggt'){
    const parked=specification.parked;
    const parkedMesh=skin.getObjectByName(parked.mesh);
    assert.deepEqual(cabinIslands(parkedMesh.geometry).islands.filter(parked.match)
      .map(island=>island.triangles.length/3).sort((a,b)=>a-b),[13,19,36,54]);
  }
  const byName = new Map(skin.children.filter(part=>part.isMesh).map(part=>[part,part.geometry]));
  const rig = mount(T,skin,model);
  const shell = skin.getObjectByName(model+' | fitted driver cabin');
  assert.equal(shell.visible,false);
  assert.ok([...byName].every(([mesh,geometry])=>mesh.geometry===geometry));
  rig.show();
  assert.equal(shell.visible,true);
  assert.ok([...byName].filter(([mesh,geometry])=>mesh.geometry!==geometry).length>=4);
  assert.equal(originalMirror.geometry,byName.get(originalMirror));
  assert.equal(skin.getObjectByName('driver-rear-mirror-glass').isMesh,true);
  const wheel = skin.getObjectByName('driver-steering-wheel');
  const left = wheel.getObjectByName('steering-grip-left');
  const right = wheel.getObjectByName('steering-grip-right');
  assert.equal(left.position.x,wheel.userData.gripRadius);
  assert.equal(right.position.x,-wheel.userData.gripRadius);
  assert.notEqual(wheel.parent.rotation.x,0);
  const rim = wheel.children.filter(part=>part.isMesh&&part.material.name==='Perforated leather rim');
  const hands=await attachDriver(T,wheel);
  skin.updateMatrixWorld(true);
  for(const [sign,name] of [[1,'left'],[-1,'right']]){
    const fingers=wheel.getObjectByName(`driver-glove-${name} / fingers`);
    const dir=new T.Vector3(-sign,0,0).transformDirection(wheel.matrixWorld);
    const ray=new T.Raycaster();
    const side=fingers.material.side;
    fingers.material.side=T.BackSide;
    for(const y of [.025,.007,-.012,-.029])for(const z of [-.006,.006]){
      ray.set(wheel.localToWorld(new T.Vector3(sign*.33,y,z)),dir);
      const contact=ray.intersectObject(fingers,false)[0];
      const leather=ray.intersectObjects(rim,false)[0];
      assert.ok(contact&&leather&&Math.abs(contact.distance-leather.distance)<.003,
        'The geometry of the hand closes on the fitted wheel rim');
    }
    fingers.material.side=side;
  }
  hands.dispose();
  for(const kind of ['speedometer','tachometer']){
    const needle=skin.getObjectByName('driver-'+kind+'-needle');
    assert.ok(needle?.userData.range>=300 && needle.userData.sweep>4);
    assert.ok(needle.children[0].geometry.index.count>3);
  }
  // Compare the added rain model to the original pane without coating changes.
  const ray=new T.Raycaster();
  const side=originalGlass.material.side;
  originalGlass.material.side=T.DoubleSide;
  const pane=specification.pane;
  for(const [x,fraction] of [[0,.1],[.24,.25],[-.36,.55],[.48,.55],[.24,.8]]){
    ray.set(new T.Vector3(x,pane.base+pane.rise*fraction,specification.eye[2]),new T.Vector3(0,0,1));
    const glass=ray.intersectObject(originalGlass,false)[0];
    const expected=panePoint(pane,x,pane.length*fraction);
    assert.ok(glass&&Math.abs(expected-glass.point.z)<.026,'Rain surface follows the measured donor section');
  }
  originalGlass.material.side=side;
  rig.update({gear:5});
  assert.ok(skin.getObjectByName(model+' / live gear readout').children[5].visible);
  rig.update({gear:3});
  assert.ok(!skin.getObjectByName(model+' / live gear readout').children[5].visible);
  assert.ok(skin.getObjectByName(model+' / live gear readout').children[3].visible);
  let triangles=0,meshes=0;
  shell.traverse((part)=>{
    if(!part.isMesh)return;
    assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(part.geometry.attributes.normal.array.every(Number.isFinite));
    triangles+=part.geometry.index.count/3;
    meshes++;
  });
  assert.ok(triangles>8500&&triangles<55000);
  rig.hide();
  assert.equal(shell.visible,false);
  assert.ok([...byName].every(([mesh,geometry])=>mesh.geometry===geometry));
  rig.show();rig.dispose();
  assert.equal(skin.getObjectByName('driver-steering-wheel'),undefined);
  assert.ok([...byName].every(([mesh,geometry])=>mesh.geometry===geometry));
  snapshots.push({model,triangles,meshes});
}
console.log('R8 and AMG cabins fit licensed glass and real grips, update instruments, and restore the donor meshes',snapshots);
