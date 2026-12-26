import {quayElevations} from '../../../assets/terrain/port-industrial/quay-light.mjs';
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {EAST_CANAL,OUTER_HARBOUR,SOUTH_FITTING_POCKET,SOUTH_PONDS} from '../../../assets/terrain/estuary-landform.mjs';
import {installEstuary} from '../../../assets/terrain/estuary-extension.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'city',layout:'grand',quickArt:true});
const classic=createTrack(T,null,{circuitId:'city'});
assert(track.length>6000&&track.length<6700);
assert.equal(track.layout,'grand');
for(let s=30;s<=740;s+=5){
  const a=track.sample(s),b=classic.sample(s);
  assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.05,'The waterfront start and transfer route retain their original centre line');
}
assert(track.practiceSections.every(({start,apex,end})=>start>790&&apex>start&&end>apex));
for(let s=0;s<track.length;s+=6){
  const {x,y,z}=track.sample(s);
  assert(x> -269&&Math.max(Math.abs(x),Math.abs(z))<990,'The course stays inside the reclaimed shore and rendered apron');
  const query=track.project(x,z);
  assert(Math.abs(query.y-y)<.02);
  assert(Math.sin(Math.PI*(query.s-s)/track.length)**2<1e-10,'No branch jumps in road projection');
}

const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const groundY=terrain.renderedGroundY;
assert.equal(await installEstuary(T,scene,{track:classic,groundY}),null);
const wind={value:13.75};
const full=await installEstuary(T,scene,{track,groundY,scan:false,wind});
const highSites=full.userData.estuary.sites;
assert.equal(full.userData.estuary.skipped.length,0);
assert(highSites.filter(s=>s.gap!==null).every(s=>s.gap>=track.width+4.4));
for(const name of ['arrival tracks','intermodal sidings','customs transit shed','vapour recovery','drainage pumping station','prestressed beams','moored bulk','breakwater armour','trunk headers']){
  assert(highSites.some(s=>s.name.includes(name)),name+' sits on an installed parcel');
}
assert(highSites.some(s=>s.name.includes('refrigerated dispatch apron')),'There is a working area across from the rail exchange');
const millRail=highSites.filter(s=>s.name.includes('mill rail and dispatch approach'));
assert(millRail.length>=5&&millRail[0].z>-699&&millRail.at(-1).z<-847,'The rail serves both ends of the works');
const plateFrontage=highSites.filter(s=>s.name.includes('continuous roadside retaining strip'));
assert(plateFrontage.length>=8);
assert(track.project(plateFrontage[0].x,plateFrontage[0].z).s<3945);
assert(track.project(plateFrontage.at(-1).x,plateFrontage.at(-1).z).s>4220);
const southFrontage=highSites.filter(s=>s.name.startsWith('South working ward /'));
assert(track.project(southFrontage[0].x,southFrontage[0].z).s<3910);
assert(track.project(southFrontage.at(-1).x,southFrontage.at(-1).z).s>5000);
assert(highSites.some(s=>s.name.includes('open hull-transfer hall')));
assert(highSites.some(s=>s.name.includes('opposite machinery gallery')));
assert.equal(highSites.filter(s=>s.name.includes('sheet-pile berth wall')).length,4);
assert(highSites.some(s=>s.name.includes('pilot store and landing')));
assert.equal(highSites.filter(s=>s.name==='South slip / shipyard wall and piled delivery walk').length,3);
const northWard=highSites.filter(s=>s.name.startsWith('North working district /'));
assert(track.project(northWard[0].x,northWard[0].z).s<1350);
assert(northWard.some(s=>s.name.includes('track set into the apron')));
assert(northWard.some(s=>s.name.includes('storage cradle lanes')));
assert(northWard.some(s=>s.name.includes('Town-side cargo inspection')&&track.project(s.x,s.z).s>2225));

const returnStreets=highSites.filter(s=>s.name.startsWith('Return waterfront /'));
const returnStations=returnStreets.map(s=>track.project(s.x,s.z).s);
assert(Math.min(...returnStations)<5230&&Math.max(...returnStations)>5660,
  'The working streets connect the receiving yards to the city junction');
assert(returnStreets.some(s=>s.name.includes('covered receipt rail court')));
assert(returnStreets.every(s=>s.gap>=track.width+4.4));

const northReturns=highSites.filter(site=>site.name.startsWith('North returns /'));
assert(northReturns.some(site=>site.z>1100&&site.name.includes('grain quay service street')));
assert(northReturns.some(site=>site.z<750&&site.name.includes('rail receipt hall')));
assert(northReturns.every(site=>site.gap>=track.width+4.4));

const low=await installEstuary(T,scene,{track,groundY,low:true,scan:false});
assert.deepEqual(low.userData.estuary.sites.map(s=>s.name),highSites.map(s=>s.name));
assert(low.children.find(x=>x.name.includes('mixed salt grasses')).levels[0].object.isInstancedMesh);
assert(!low.children.some(x=>x.levels?.length>2),'Low quality only keeps one model per render range');

for(const port of [full,low]){
 const highBay=port.userData.estuary.sites.find(a=>a.name.includes('open hull-transfer hall'));
 assert(highBay.span[1][1]>27,'The crane and extraction gallery remain visible over the southern slip');
 const headland=port.getObjectByName('South narrows / former aggregate workings');
 assert(headland.geometry.boundingBox.max.y>55&&headland.geometry.boundingBox.max.z<=-1116);
 const normals=headland.geometry.getAttribute('normal');
 for(let i=0;i<normals.count;i+=37)assert(normals.getY(i)>0,'Headland faces the sky');
}
const atlas=quayElevations(T,full);
const {data,width,height}=atlas.image;
assert.equal(data.length,width*height*2);
const cover=(x,z)=>data[2*(Math.floor((x+368)/2)+width*Math.floor((z+1280)/2))]*.5;
assert(cover(461,-960)>18,'Roof survey captures the fitting shop at its rotated site');
assert.equal(cover(1055,753),0,'Navigable water is clear in the glass reflection survey');
atlas.dispose();

const westQuay='West freight harbour / piled deep-water quay and two berth cranes';
const westVessel=highSites.find(site=>site.name==='Outer berths / moored coaster');
assert(westVessel&&groundY(westVessel.x,westVessel.z)<OUTER_HARBOUR.tide-2.5,
  'The west quay vessel floats over a real deep-water berth');
for(const port of [full,low]){
  port.updateMatrixWorld(true);
  const quay=port.getObjectByName(westQuay);
  assert(quay?.isLOD);
  const structures=quay.levels.filter(({object})=>object.children.length>0);
  for(const {object} of structures)for(const [x,z] of [[-286,-827],[-286,-801],[-286,-782]]){
    const ray=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0),0,2);
    const hit=ray.intersectObject(object,true)[0];
    assert(hit&&Math.abs(hit.point.y-(OUTER_HARBOUR.tide+3))<.03,
      'Working quay panels keep the same raised chart datum at both quality tiers');
  }
}

const water=full.getObjectByName('East canal / surface at tidal datum');
for(const name of ['South repair / inner working basin','South repair / secondary slip basin',
 'East harbour / working basin','South outer harbour / estuary at chart datum']){
  const surface=full.getObjectByName(name);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  surface.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.eWind?.value,wind.value,name+' tracks wind instead of a flat material clone');
  assert.equal(shader.uniforms.eWind,wind,'Shared wind updates reach the outer water every frame');
  assert.match(shader.fragmentShader,/mat3\(viewMatrix\)\*perturb/);
}
const plateRail=highSites.find(s=>s.name==='East slip / heavy rail feeding the plate and hull shops');
for(let z=-80;z<=80;z+=2)for(const x of [-8.2,0,8.2]){
  const c=Math.cos(plateRail.yaw),s=Math.sin(plateRail.yaw);
  const h=groundY(plateRail.x+c*x+s*z,plateRail.z-s*x+c*z);
  assert(h>OUTER_HARBOUR.tide+1.65,'Plate receipt rails follow the dry bank instead of crossing a dredged inlet');
}
const underwater=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
full.updateMatrixWorld(true);
const eastLanding='East Basin / canal gate apron and canal-side train bank';
for(const port of [full,low]){
  const quay=port.getObjectByName(eastLanding);
  assert(quay?.isLOD);
  for(const {object} of quay.levels.filter(level=>level.object.children.length)){
    underwater.ray.origin.set(913,7,130);
    const hit=underwater.intersectObject(object,true)[0];
    assert(hit&&Math.abs(hit.point.y-(OUTER_HARBOUR.tide+2.66))<.05,
      'The canal bank train floor reaches the supported loading deck at both tiers');
  }
}
const pocket=full.getObjectByName('South fitting ward / inlet surface');
const middlePocket=(SOUTH_FITTING_POCKET.left+SOUTH_FITTING_POCKET.right)*.5;
assert(groundY(middlePocket,-998)<OUTER_HARBOUR.tide-2,'The fitting pocket has an excavated mouth');
assert(groundY(middlePocket,-964)>1.6,'The dry road-side work bench lies behind the basin head');
underwater.ray.origin.set(middlePocket,12,-973.5);
const newBasin=underwater.intersectObject(pocket)[0];
assert(newBasin&&Math.abs(newBasin.point.y-OUTER_HARBOUR.tide)<.002,'The recess adjoins the existing tidal plane');
for(const x of [705,790,842,925,1020,1095]){
  const z=EAST_CANAL.centre(x);
  assert(groundY(x,z)<EAST_CANAL.level-.4,'Engineered canal is cut into the actual rendered terrain');
  underwater.ray.origin.set(x,12,z);
  const h=underwater.intersectObject(water)[0];
  assert(h&&Math.abs(h.point.y-EAST_CANAL.level)<.002,'Tidal mesh covers the canal at the drainage datum');
}
for(const [name,x,z] of [
  ['East harbour / working basin',1055,753],
  ['South repair / dredged berth',829,-697],
  ['South repair / inner working basin',676,-783],
  ['South repair / secondary slip basin',620,-886],
  ['South repair / wet fitting dock',469,-918],
  ['South outer harbour / estuary at chart datum',318,-1130]
]){
  assert(groundY(x,z)<OUTER_HARBOUR.tide-1.2,'The port basin removes dry land rather than overlaying it with water');
  underwater.ray.origin.set(x,12,z);
  const surface=underwater.intersectObject(full.getObjectByName(name))[0];
  assert(surface&&Math.abs(surface.point.y-OUTER_HARBOUR.tide)<.002);
}
for(const pond of SOUTH_PONDS){
  assert(groundY(pond.x,pond.z)<pond.level-.38,'Pond is cut below its independent water level');
}

// These two process bridges cross the actual line. Check the visible
// opening at road height, including both shoulders and both LODs.
const process=full.children.filter(o=>o.name.startsWith('Meridian process /'));
assert.equal(process.length,2);
for(const bridge of process){
 const station=track.project(bridge.position.x,bridge.position.z).s;
 for(const {object:model} of bridge.levels.slice(0,2)){
  const upward=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0),0,24);
  for(const d of [-track.width-2,0,track.width+2]){
   let gap=Infinity;
   for(let t=station-9;t<=station+9;t+=.3){
    const q=track.sample(t);
    upward.ray.origin.set(q.x+Math.cos(q.yaw)*d,track.surfaceY(t,d),q.z-Math.sin(q.yaw)*d);
    gap=Math.min(gap,upward.intersectObject(model,true)[0]?.distance??Infinity);
   }
   assert(gap>7.9&&gap<14,bridge.name+' has a clear overhead span at '+d+' m, found '+gap);
  }
 }
}
const hall=full.getObjectByName('North terminal / inbound inspection shed');
for(const {object:model} of hall.levels){
  if(model.children.length===0)continue;
  const direction=new T.Vector3(0,0,-1).transformDirection(hall.matrixWorld);
  const look=x=>{
    const origin=new T.Vector3(x,2.12,18.5).applyMatrix4(hall.matrixWorld);
    return new T.Raycaster(origin,direction,0,13).intersectObject(model,true)[0];
  };
  assert(look(-26.4)?.distance<4.1,'Closed loading bay has a real shutter');
  const open=look(-20.1);
  assert(!open||open.distance>6.5,'Open loading bay has unobstructed depth behind the jamb');
}

const crane=full.getObjectByName('Outer harbour / shore-to-vessel handling crane');
const pier=(OUTER_HARBOUR.tide+2.36)-crane.position.y;
for(const {object:model} of crane.levels){
  if(model.children.length===0)continue;
  const origin=new T.Vector3(.36,pier+34.24,8.04).applyMatrix4(crane.matrixWorld);
  const direction=new T.Vector3(0,0,-1).transformDirection(crane.matrixWorld);
  const ray=new T.Raycaster(origin,direction,0,3.5);
  assert(ray.intersectObject(model,true).length>0,'Leg and head beam join at the seaward end of each crane LOD');
}

const span=full.getObjectByName('East causeway / prestressed beams and reinforced piers');
const middle=track.project(842,EAST_CANAL.centre(842)).s;
const down=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,2.6);
for(const lod of span.levels){
  if(lod.object.children.length===0)continue;
  for(let s=middle-41;s<middle+41;s+=.69)for(const d of [-6,-4,-1,0,3,5.8]){
    const p=track.sample(s);
    const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d,y=track.surfaceY(s,d);
    down.ray.origin.set(x,y+.46,z);
    const h=down.intersectObject(lod.object,true)[0];
    assert(h&&h.point.y<y-.035&&h.point.y>y-.43,'The curved bridge deck supports and clears the asphalt at '+s.toFixed(2)+' m');
  }
}
console.log('Meridian extended route: original waterfront, continuous projection, road-clear parcels, rendered tidal channels and supported causeway');
