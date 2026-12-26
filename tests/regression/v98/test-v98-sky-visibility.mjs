import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from '../../../vendor/three/build/three.module.js';
import {skyViews,bakeSkyVisibility} from '../../../src/render/sky-visibility.mjs';
import {estimateCover} from '../../../src/render/cloud-cover.mjs';
import {solarRegistration,regionalPlateFile} from '../../../assets/lighting/sky/regional-sky.mjs';
import {celestialDirection} from '../../../assets/lighting/sky/registered-light.mjs';
import {closeCoachwork,focusSun} from '../../../src/render/sun-shadow.mjs';
import {harunaMasts} from '../../../src/render/practical-light.mjs';
import {humidityLattice} from '../../../src/render/airlight.mjs';
import {createTrack} from '../../../src/world/track.mjs';

const base=new URL('../../../assets/lighting/sky/',import.meta.url);
const skies=JSON.parse(await readFile(new URL('CELESTIAL.json',base)));
assert.deepEqual(Object.keys(skies).sort(),['akina','city','ginestre']);
for(const [id,sky] of Object.entries(skies)){
 const dir=new T.Vector3(...celestialDirection(id));
 assert(Math.abs(dir.length()-1)<1e-8);
 assert(Math.abs(Math.atan2(dir.z,dir.x)*180/Math.PI-sky.worldAzimuthDeg)<1e-7);
 assert(Math.abs(Math.asin(dir.y)*180/Math.PI-sky.sourceElevationDeg)<1e-7);
 assert(sky.low.width===2048&&sky.width===4096&&sky.low.bytes<sky.bytes);
 for(const item of [sky,sky.low]){
  const bytes=await readFile(new URL(item.file,base));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);
  assert.equal(bytes.length,item.bytes);
  if(id==='city'){
   // VP8 chroma blocks are visible after expanding the sunset's log radiance.
   assert.equal(bytes.toString('ascii',12,16),'VP8L','Sunset must retain RGB at both resolutions');
  }
 }
}
assert(estimateCover([.20,.36,.78])<.1&&estimateCover([.4,.45,.46])>.85);
for(const [id,key,u,elevation] of [['desert','canyon',.6722412109375,.31396484375],
 ['desert','canyonLow',.6722412109375,.31396484375],['forest','forest',.5999755859375,.82763671875]]){
 const dir=new T.Vector3(...celestialDirection(id));
 const plate=solarRegistration(T,key,dir);
 assert(Math.abs((Math.atan2(dir.z,dir.x)/(2*Math.PI)+.5+plate.x)-u)<1e-8);
 assert(Math.abs(plate.y-elevation)<1e-7);
 assert(Math.abs(plate.z-Math.asin(dir.y)/(Math.PI/2))<1e-7);
 assert((await readFile(new URL(regionalPlateFile(key),base))).length>500);
}
const scene=new T.Scene(),group=new T.Group(),sun=new T.DirectionalLight();
sun.position.fromArray(celestialDirection('city')).multiplyScalar(124);
group.add(sun);scene.add(group);
const material=new T.MeshStandardMaterial(),g=new T.BoxGeometry(3,5,1);
const part=new T.InstancedMesh(g,material,2);
part.userData.skyOccluders=[new T.Matrix4(),new T.Matrix4().makeTranslation(-37,0,17)];
part.count=0;part.visible=false;
group.add(part);
const audit=new T.Mesh(g,material),retired=new T.Mesh(g,material),wire=new T.Mesh(g,material.clone());
audit.userData.auditMeshOnly=true;
retired.layers.disable(0);
wire.material.userData.subpixelShadow=true;
group.add(audit,retired,wire);
const terrain={group,sun},track=createTrack(T,null,{circuitId:'city'});
track.root=new T.Group();
const layout=skyViews(T,track,sun);
const cells=new Set();
for(const {x,y,size,projection} of layout){
 for(let r=x;r<x+size;r++)for(let t=y;t<y+size;t++){
  assert(!cells.has(r+t*4));cells.add(r+t*4);
 }
 for(let s=0;s<track.length;s+=13){
  const {x,y,z}=track.sample(s);
  const clip=new T.Vector3(x,y,z).applyMatrix4(projection);
  assert(Math.max(...clip.toArray().map(Math.abs))<.97,'each light sector covers the whole driving line');
 }
}
assert.equal(cells.size,12);
const before=new T.WebGLRenderTarget(2,2);
let calls=0,target=before;
const renderer={autoClear:true,getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
 capabilities:{maxTextureSize:4096},clear(){},render(s){
  assert(target.depthTexture?.compareFunction===T.LessEqualCompare);
  assert.equal(s.children.length,1);
  assert.equal(s.children[0].count,2,'the player camera culling must not remove shade trees');
  calls++;
 }};
const light=bakeSkyVisibility(T,renderer,scene,terrain,track,'clear');
light.capture();
assert.equal(calls,9);
assert.equal(target,before);assert(renderer.autoClear);
const s={...T.ShaderLib.standard,uniforms:{}};
material.onBeforeCompile(s,renderer);
assert.equal(s.uniforms.siteDepth.value,light.depth);
assert.match(s.fragmentShader,/solarTap\(centre/);
assert.match(s.fragmentShader,/shadowIntensity\*localShadowWeight/);
const sunView=layout[0].cam;
const xStep=s.uniforms.sunPixelX.value,yStep=s.uniforms.sunPixelY.value;
assert(Math.abs(xStep.length()-(sunView.right-sunView.left)/2048/(sunView.far-sunView.near))<1e-10);
assert(Math.abs(yStep.dot(layout[0].direction))<1e-10&&Math.abs(xStep.dot(yStep))<1e-10);
assert.match(s.fragmentShader,/getDirectionalLightInfo\( directionalLight, directLight \);\s*directLight.color\*=siteSunlight/);
assert(!s.fragmentShader.includes('reflectedLight.directDiffuse*=visibility'),'do not mask artificial lamps with the solar horizon');
light.dispose();
focusSun(terrain,track,'clear');
assert((sun.shadow.camera.right-sun.shadow.camera.left)/sun.shadow.mapSize.x<.04);
const body=new T.Mesh(g,new T.MeshStandardMaterial()),windscreen=new T.Mesh(g,new T.MeshStandardMaterial({transparent:true}));
body.castShadow=windscreen.castShadow=true;body.add(windscreen);closeCoachwork(T,{root:body});
assert.equal(body.material.shadowSide,T.DoubleSide);
assert.equal(windscreen.material.shadowSide,null);
const akina=createTrack(T,null,{circuitId:'akina'});
const masts=harunaMasts(T,akina,{groundY:(x,z)=>akina.sample(akina.project(x,z).s).y});
assert(masts.length>=15);
const east=masts.filter(o=>o.s>3190&&o.s<3390);
assert(east.some(o=>o.inward.x>0)&&east.some(o=>o.inward.x<0),'light both outer banks of the returning S bend');
for(const lamp of east){
 const a=akina.sample(lamp.s);
 assert(Math.hypot(lamp.x+lamp.inward.x*2.14-a.x,lamp.z+lamp.inward.z*2.14-a.z)<akina.width+.5);
}
for(const p of masts)assert(Math.abs(akina.project(p.x,p.z).lateral)>akina.width+.85);
const a=humidityLattice(T),b=humidityLattice(T);
assert.deepEqual(a.image.data,b.image.data);
assert(a.isData3DTexture&&a.wrapR===T.RepeatWrapping);
console.log('PASS celestial registration, projected sky, closed body shadow, lamp setback and repeatable vapour');

// Fog adds a spotlight map to the survey shaders already using 16
// fragment units. Check against the actual Three.js light loop in vendor/.
const {analyticFogBeam,createNightLighting}=await import('../../../src/render/night-lighting.mjs');
const {mountAirlight}=await import('../../../src/render/airlight.mjs');
const lights=analyticFogBeam(T.ShaderChunk.lights_fragment_begin);
assert.doesNotMatch(lights,/texture2D\( spotLightMap/);
assert.match(lights,/spotColor = dippedBeam\(spotLightCoord.xy\)/);
// Exercise the actual material hook as well as the helper. A newly mapped
// slope may otherwise compile in daylight and exceed 16 samplers in fog.
const fogReceivers=new T.Scene();
for(const name of ['galibierCover','mesaTerrain','bayinCover','regularPavement']){
 const m=new T.MeshStandardMaterial();
 m.name=name;
 m.onBeforeCompile=shader=>{shader.uniforms[name]={value:null};};
 fogReceivers.add(new T.Mesh(g,m));
}
const fogView=bakeSkyVisibility(T,renderer,fogReceivers,terrain,track,'fog');
fogView.capture();
for(const {material:m} of fogReceivers.children){
 const shader={...T.ShaderLib.standard,uniforms:{}};
 m.onBeforeCompile(shader,renderer);
 const survey=m.name!=='regularPavement';
 assert.equal(shader.fragmentShader.includes('texture2D( spotLightMap'),!survey,m.name);
 assert.equal(shader.fragmentShader.includes('spotColor = dippedBeam(spotLightCoord.xy)'),survey,m.name);
 m.dispose();
}
fogView.dispose();
const rig=createNightLighting(T,scene,track,{terrain,weather:'fog'});
const fogMaterial={fragmentShader:'void main(){gl_FragColor=vec4(col,1.);}'},wet={};
const volume=mountAirlight(T,fogMaterial,wet,{depth:light.depth,clip:layout[0].projection,direction:layout[0].direction},
 'city',rig.fogProjectors);
const oldLamp=wet.airLamp.value.clone();
rig.update({...track.sample(75),s:75,roadPitch:.08},null,0,true);
assert(wet.airLamp.value.distanceTo(oldLamp)>35);
assert(wet.airAxis.value.y>0);
assert.match(fogMaterial.fragmentShader,/fogLights\(eye,dir,dist\)/);
volume.dispose();rig.dispose();

const {projectSurveyClouds,applyCover}=await import('../../../src/render/cloud-cover.mjs');
const incidence=new T.Group(),bed=new T.BufferGeometry();
bed.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.25,0,-.25,.25,0,.25],3));
bed.setAttribute('basinHorizon',new T.Uint8BufferAttribute([1,2,3,4,5,6],2,true));
const cover={texture:new T.DataTexture(new Uint8Array([0,127,128,255]),2,2,T.RedFormat),
 offset:new T.Vector4(.5,.5,1,.57),coordinates:new T.Vector2(.7,.4)};
incidence.add(new T.Mesh(bed,material));
assert(projectSurveyClouds(T,incidence,cover).has(material));
assert.deepEqual([...bed.attributes.surveyCloud.array],[128,0,255]);
const projected={...T.ShaderLib.standard,uniforms:{}};
applyCover(projected,cover,true);
assert(!projected.vertexShader.includes('sampler2D cloudOpacity'));
assert.match(projected.vertexShader,/float coverage=surveyCloud/);
