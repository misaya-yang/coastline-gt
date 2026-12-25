import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installClassicViaduct} from '../../../assets/terrain/port-industrial/classic-viaduct.mjs';

const fetchOriginal=globalThis.fetch;
globalThis.fetch=async (input, init)=>{
  if(input instanceof URL && input.protocol==='file:')return new Response(await readFile(input));
  return fetchOriginal(input,init);
};

try {
  const bearing=new T.Vector3();
  const ray=new T.Raycaster();
  const up=new T.Vector3(0,1,0);
  const down=new T.Vector3(0,-1,0);
  for(const low of [true,false]) {
    const scene=new T.Scene();
    const track=createTrack(T,null,{circuitId:'city',layout:'classic',quickArt:true});
    const district=installClassicViaduct(T,scene,track,{low,groundY:()=>2.02});
    await district.ready;
    const crossing=district.district.getObjectByName('Riveted rail crossing');
    assert(crossing && crossing.children.length===(low?1:2));
    district.update({position:new T.Vector3().copy(district.district.position)});
    scene.updateMatrixWorld(true);
    assert.equal(district.district.children.length,14);
    const objects=[];
    district.district.traverseVisible(object=>{if(object.isMesh)objects.push(object);});

    for(let s=1202;s<=1320;s+=2) {
      const p=track.sample(s);
      for(const d of [-8.5,-4,0,4,8.5]) {
        const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
        ray.set(bearing.set(x,p.y+.07,z),up);
        const hit=ray.intersectObjects(objects,false)[0];
        if(s>=1233&&s<=1237)assert(hit && hit.distance>5 && hit.distance<8,'Clear deck spans the existing highway');
        else if(hit)assert(hit.distance>5,'No arch, wing or court projects into the driving corridor');
      }
    }
    for(let x=-61.5;x<62;x+=1.9) {
      district.district.localToWorld(bearing.set(x,15,0));
      ray.set(bearing,down);
      const hit=ray.intersectObjects(objects,false)[0];
      assert(hit && hit.point.y>=9.30,'Line stays on its own elevated deck through both approaches');
    }
    const grand=createTrack(T,null,{circuitId:'city',layout:'grand',quickArt:true});
    assert.equal(installClassicViaduct(T,scene,grand,{low}),null);
  }
} finally {
  globalThis.fetch=fetchOriginal;
}
console.log('Meridian classic elevated rail continuity and physical clearance verified at both detail tiers');
