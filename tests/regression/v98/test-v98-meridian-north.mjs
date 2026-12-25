import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {installEstuary} from '../../../assets/terrain/estuary-extension.mjs';
import {OUTER_HARBOUR,estuaryHeight} from '../../../assets/terrain/estuary-landform.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';

const footprint=[];
for(const low of [true,false]){
  const scene=new T.Scene();
  const track=createTrack(T,scene,{circuitId:'city',layout:'grand',quickArt:true});
  const terrain=createTerrain(T,scene,track,{quickArt:true,low});
  await terrain.scansReady;
  const groundY=terrain.renderedGroundY;
  const wind={value:2.7};
  const port=await installEstuary(T,scene,{track,groundY,wind,low,scan:false});
  port.updateMatrixWorld(true);
  const {sites,skipped}=port.userData.estuary;
  assert.deepEqual(skipped,[]);
  for(const [name,sections] of [
    ['Customs bowl / raised timber reeving and lorry dispatch bank',5],
    ['North interchange / upper wagon standing and fabrication bank',6]
  ]){
    const bank=sites.filter(site=>site.name===name);
    assert.equal(bank.length,sections);
    assert(bank.every(site=>site.gap>=track.width+4.4&&site.span[1][1]-site.span[0][1]>7),
      'Full working decks retain their structural height and course setback at both levels');
  }
  const carriageHall=sites.find(site=>site.name==='North working district / heavy carriage apron and storage cradle lanes');
  assert(carriageHall&&carriageHall.span[1][1]-carriageHall.span[0][1]>12,
    'Carriage apron retains the roof over its storage cradle lanes at both levels');
  const surface=port.getObjectByName('North channel / turning basin at chart datum');
  assert(surface?.isMesh);
  for(const [x,z] of [[189,1019],[272,1019],[156,1042],[354,980],[224,965]]){
    assert(groundY(x,z)<OUTER_HARBOUR.tide-2.5,'Hull and pier clearance in actual height mesh');
    const ray=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0));
    assert(Math.abs(ray.intersectObject(surface)[0].point.y-OUTER_HARBOUR.tide)<1e-5);
  }
  const channel=port.getObjectByName('East reach / tidal fairway');
  const viaduct=port.getObjectByName('East reach / twin-pylon freight viaduct');
  const feeder=port.getObjectByName('East reach / coastal feeder and eight working bays');
  assert(viaduct?.isLOD && channel?.isMesh && feeder?.isLOD);
  for(const [x,z] of [[1160,-9],[1160,-137],[1042,-36],[1042,-120],[1134,-238]]){
    assert(groundY(x,z)<OUTER_HARBOUR.tide-2.45,'Real depth beneath the eastern shipping channel');
    const ray=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0));
    assert(Math.abs(ray.intersectObject(channel)[0].point.y-OUTER_HARBOUR.tide)<1e-5);
  }
  for(const layer of viaduct.levels.filter(l=>l.object.children.length)){
    for(const x of [1079,1119,1134,1194]){
      const ray=new T.Raycaster(new T.Vector3(x,40,-238),new T.Vector3(0,-1,0));
      const y=ray.intersectObject(layer.object,true)[0]?.point.y;
      assert(y>18 && y<19,'Deck continuity at both tiers');
    }
  }
  const shader={...T.ShaderLib.standard,uniforms:{}};
  surface.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.eWind,wind);
  for(const [x,z] of [[347,917],[346,930],[362,930],[354,923],[268,1140]]){
    assert(groundY(x,z)>1.5,'Tide house and elevator retain their own footings');
  }
  for(let s=1260;s<1840;s+=2){
    const p=track.sample(s);
    for(const d of [-11,0,11]){
      const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
      assert.equal(estuaryHeight(x,z,Math.abs(d),p.y),p.y);
    }
  }
  const additions=sites.filter(s=>s.name.startsWith('North channel /')||s.name.includes('gauge pier')||s.name.includes('slipway tracks'));
  assert(additions.some(s=>s.name.includes('slipway tracks')));
  assert(additions.some(s=>s.name.includes('grain elevator')));
  assert(additions.every(s=>s.gap>=track.width+4.4));
  footprint.push(additions.map(s=>[s.name,s.x,s.z,s.yaw]));
  const reeds=port.children.filter(o=>o.name.includes('salt grass')||o.name.includes('salt meadow'));
  assert(reeds.some(o=>o.name.startsWith('North'))&&reeds.some(o=>o.name.startsWith('South')));
  const mat=new T.Matrix4();
  for(const lod of reeds){
    const grass=lod.levels[0].object;
    const colors=grass.geometry.getAttribute('color');
    assert(grass.material.vertexColors&&colors?.count===grass.geometry.getAttribute('position').count);
    assert(colors.getY(colors.count-1)>colors.getY(1));
    for(let i=0;i<grass.count;i+=13){
      grass.getMatrixAt(i,mat);
      const [x,y,z]=mat.elements.slice(12);
      const gap=y-groundY(x+lod.position.x,z+lod.position.z);
      assert(gap<.001&&gap>-.04,'Reeds anchored at each stem rather than at a cluster centroid');
    }
  }
}
assert.deepEqual(footprint[0],footprint[1]);
console.log('North channel draft, grounded marsh, launch cradle, industrial site envelopes and quality parity verified');
