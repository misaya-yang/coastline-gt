// The route can be traversable in physics yet covered by the old main
// shoulder. Check the actual indexed strips, including the fitted bank.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {offsetPoint,roadSupport} from '../../../src/world/road-network.mjs';
import {finishFork} from '../../../src/world/branch-roads.mjs';
import {installUnsealedFinish} from '../../../assets/track/asphalt/unsealed.mjs';
import {installRegionalAsphalt} from '../../../assets/track/asphalt/regional.mjs';
import {paveBayin} from '../../../assets/terrain/region-light.mjs';
import {applyWeather} from '../../../src/weather/weather.mjs';
import {installWaterFilm} from '../../../src/weather/water-film.mjs';

function checkWinding(mesh){
 const {position:p,uv}=mesh.geometry.attributes,idx=mesh.geometry.index.array;
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2];
  const up=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
  const texture=(uv.getY(b)-uv.getY(a))*(uv.getX(c)-uv.getX(a))-(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a));
  assert.ok(up>0&&texture>0,mesh.name+' folded face or reversed UV at index '+i);
 }
}

const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,12);
for(const [circuitId,layout,count] of [['alpine','classic',2],['desert','grand',1],['city','grand',1]]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId,layout,quickArt:true});
 assert.equal(track.branches?.length,count);
 const land=createTerrain(T,scene,track,{low:true});
 await land.scansReady;
 track.conformShoulderToGround(land.groundY,land);
 scene.updateMatrixWorld(true);
 const road=track.root.children.filter(o=>o.userData.drivingSurface);
 const banks=track.root.children.filter(o=>o.userData.vergeSector||o.name.startsWith('Branch embankment /'));
 // Keep the full driven shoulder on the original route, particularly the
 // uphill return where the branch skirt used to cut a step into it.
 const main=track.root.children.find(o=>o.userData.verge).geometry.attributes;
 const pitch=track.length/Math.round(track.length/2);
 for(let i=0;i<main.position.count;i++){
  const offset=main.vergeBand.getX(i);
  if(offset<.001||offset>1.951)continue;
  const s=main.uv.getY(i)*pitch,d=main.uv.getX(i)*2;
  if(track.inJunction(s,Math.sign(d))){
   assert.ok(Math.abs(main.position.getY(i)-track.surfaceY(s,d))<.001,circuitId+' altered main shoulder at '+s);
  }
 }
 // In the browser these two scans arrive asynchronously. Compose the same
 // material here without trying to decode WebP in Node.
 for(const mesh of road.filter(o=>o.userData.drivingSurface==='packedGravel')){
  const loader={...T,TextureLoader:class {load(url,ready){ready(new T.Texture());}}};
  await paveBayin(loader,mesh.material,'packedGravel');
  installUnsealedFinish(T,mesh.material,track,true);
  finishFork(mesh.material,true);
 }
 const weather=applyWeather(T,scene,null,track,{weather:'clear',physicalRain:true});
 await installRegionalAsphalt(T,track,{low:true}).ready;
 const dry=road.map(o=>o.material.roughness);
 weather.setWeather('rain');
 const rain=installWaterFilm(T,track,{low:true,regional:true});
 for(const edge of track.branches){
  const deck=road.find(o=>o.userData.branchId===edge.id);
  const bank=banks.find(o=>o.userData.branchId===edge.id);
  assert.equal(deck.userData.drivingSurface,edge.surface);
  assert.ok(bank,'no fitted bank for '+edge.id);
  checkWinding(deck);checkWinding(bank);
  const {position,vergeContact,vergeBand,uv}=bank.geometry.attributes;
  const stations=deck.geometry.attributes.uv1;
  for(const i of new Set(bank.geometry.index.array)){
   assert.ok(Math.abs(Math.abs(uv.getX(i)*2)-track.width-vergeBand.getX(i))<.001,'wrong lateral edge distance');
   const s=uv.getY(i)*pitch-track.length;
   assert.ok(s>=0&&Math.abs(s-stations.getY(i)*track.length)<.002,'overlapping rail survey or stretched scan');
  }
  let seated=0;
  for(let i=0;i<position.count;i++)if(vergeContact.getX(i)===1){
   const ground=land.renderedGroundY(position.getX(i),position.getZ(i));
   assert.ok(position.getY(i)<ground,edge.id+' floating fill at '+i);
   seated++;
  }
  assert.ok(seated>edge.length,'both banks must tie into the ground');
  const shader={...T.ShaderLib.standard,uniforms:{}};
  deck.material.onBeforeCompile(shader,null);
  assert.equal(shader.uniforms.forkPitch.value,track.length/Math.round(track.length/2.1));
  if(edge.surface==='packedGravel'){
   assert.ok(deck.material.roughness<dry[road.indexOf(deck)],'wet gravel must receive rain');
   assert.ok(!shader.uniforms.mesaDrainage,'unsealed shoulders must not carry a paved mirror');
   const source=shader.fragmentShader,clasts=source.indexOf('float gritCover=');
   for(const variable of ['aggregate','wheelPath','wetSediment','rutWater']){
    const at=source.indexOf('float '+variable+'=');
    assert.ok(at>=0&&at<clasts,'missing compacted course input '+variable);
   }
  }else{
   assert.ok(shader.uniforms.mesaDrainage,'worn asphalt must retain calibrated water film');
   assert.equal(shader.uniforms.regionalRoadWidth.value,edge.halfWidth);
  }
  for(const mouth of edge.mouths){
   for(let k=3;k<mouth.d+4;k+=3.8)for(const v of [-.96,0,.96]){
    const s=mouth.atEnd?edge.length-k:k;
    const {x,z}=offsetPoint(edge.sample(s),v*edge.halfWidth);
    const q=track.project(x,z),support=roadSupport(track,q);
    ray.ray.origin.set(x,support+4,z);
    const top=ray.intersectObjects(road,false)[0],toe=ray.intersectObjects(banks,false)[0];
    assert.ok(top&&Math.abs(top.point.y-support)<.026,edge.id+' lip gap at '+s);
    assert.ok(!toe||toe.point.y<top.point.y+.003,edge.id+' covered by shoulder at '+s);
   }
  }
 }
 rain.dispose();weather.setWeather('clear');weather.dispose();
 assert.deepEqual(road.map(o=>o.material.roughness),dry);
}
console.log('PASS four branch surfaces, oriented triangles and UVs, grounded banks, junction support and rain');
