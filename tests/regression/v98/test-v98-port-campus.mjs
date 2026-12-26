import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {installWorkingDistrict} from '../../../assets/terrain/port-campus/index.mjs';

function checkDoorway(group,tier){
  const material=new T.MeshBasicMaterial({side:T.DoubleSide});
  const pieces=group.children.filter(m=>m.name.startsWith('Meridian / '+tier+' wool / '))
    .map(m=>new T.Mesh(m.geometry,material));
  const cast=x=>new T.Raycaster(new T.Vector3(x,2.5,17),new T.Vector3(0,0,-1),0,16)
    .intersectObjects(pieces)[0]?.distance;
  // The centre pair straddle a single pier. One door is open and the
  // other has its rolling shutter down. Verify geometry before shading.
  const open=cast(35/12),closed=cast(-35/12);
  assert(open>10&&closed>6&&open-closed>3.5,'the open bay extends to a recessed bulkhead');
  material.dispose();
}

for(const layout of ['classic','grand']){
  const scene=new T.Scene();
  const track=createTrack(T,scene,{circuitId:'city',layout,quickArt:true});
  const terrain=createTerrain(T,scene,track,{quickArt:true});
  await terrain.scansReady;
  const tiers=[];
  for(const low of [true,false]){
    const parent=new T.Group();
    const original=new T.LOD();
    original.name='East rail / freight office';
    original.position.set(366,2,553);
    original.addLevel(new T.Group(),0);
    parent.add(original);
    const group=await installWorkingDistrict(T,parent,{track,groundY:terrain.renderedGroundY,low,scan:false});
    const {lots,omitted}=group.userData.workingDistrict;
    assert.deepEqual(omitted,[]);
    assert.equal(original.visible,layout==='classic','the long course retires its temporary shed only after replacement');
    assert.equal(lots.length,layout==='classic'?29:88);
    assert(lots.every(l=>l.clearance>track.width+5.2));
    assert(lots.filter(l=>!l.water).every(l=>l.y<=l.max&&l.y-2.29<l.min),'footings engage the complete surveyed grade');
    assert.equal(group.children.some(m=>m.name.includes('Waterfront')),!low&&layout==='grand');
    checkDoorway(group,'North');
    if(!low&&layout==='grand')checkDoorway(group,'Waterfront');
    const footprints=new Map(lots.map(l=>[l.x+','+l.z,new T.Box3()]));
    const tx=new T.Matrix4();
    for(const mesh of group.children){
      if(!mesh.name.startsWith('Meridian / '))continue;
      assert(mesh.isInstancedMesh);
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,tx);
        const key=tx.elements[12]+','+tx.elements[14];
        footprints.get(key).union(mesh.geometry.boundingBox.clone().applyMatrix4(tx));
      }
    }
    const placed=[];
    for(const lot of lots){
      const key=lot.x+','+lot.z;
      const box=footprints.get(key);
      assert(!box.isEmpty());
      assert(!placed.some(b=>b.intersectsBox(box)),key+' keeps its neighbouring buildings clear');
      placed.push(box);
      if(lot.water){
        const [x,z,w,d]=lot.x< -455?[-513,-215,108,213]:lot.x===229?[229,-1004,52,34]:
          lot.x>0?[426,-1101,227,53]:[-382,-865,61,288];
        assert(box.min.x>=x-w/2&&box.max.x<=x+w/2&&box.min.z>=z-d/2&&box.max.z<=z+d/2,key+' fits its quay');
        assert(box.min.y<2.21);
      }
    }
    tiers.push([...footprints.keys()].sort());
  }
  assert.deepEqual(tiers[0],tiers[1],'reduced detail keeps the same streets and skyline');
}
console.log('Port Meridian manufacturing wards retain structural openings, independent footings and route clearance on both tiers.');
