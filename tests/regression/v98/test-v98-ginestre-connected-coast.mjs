import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {paintGinestreCapes} from '../../../assets/terrain/ginestre-districts.mjs';
import {installHeightAtmosphere} from '../../../src/render/height-atmosphere.mjs';

const scene=new T.Scene(), track=createTrack(T,scene,{circuitId:'ginestre',quickArt:true});
const land=createTerrain(T,scene,track,{quickArt:true,photographicSky:true,coastArt});
const capes=land.group.children.filter(m=>m.userData.geography?.startsWith('survey-coastal-chain'));
assert.equal(capes.length,2,'compose the five surveys into two connected coastal arms');
assert.equal(land.group.children.filter(m=>m.userData.geography?.startsWith('asymmetric-bedded-cape')).length,0);
const forward=capes.find(m=>m.userData.geography.endsWith('levante'));
const levels=forward.geometry.attributes.position;
let highest=-Infinity, below=0, near=0;
for(let i=0;i<levels.count;i++){
 highest=Math.max(highest,levels.getY(i));
 if(levels.getY(i)<-17)below++;
 if(levels.getY(i)>-17&&levels.getY(i)<2)near++;
}
assert(highest>75&&highest<96,'levante uses a broad coastal ridge and not the former 142 m spikes');
assert(below>500&&near>500,'the ridge meets a varied, meshed strandline');
const canopy=forward.getObjectByName('Ginestre / Levante cape evergreen groves');
assert(canopy&&canopy.geometry.index.count>=300,'the dry coastal ridge has 3D evergreen groves');
assert(canopy.geometry.index.count/3<4000,'cape canopy mesh preserves the far-scene triangle budget');
assert(capes.every(m=>m.geometry.attributes.position.count*6>m.geometry.index.count),
 'the inner terrain is indexed and trimmed to its active shoreline');

const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
for(const [x,z] of [[-141,608],[-297,750],[-448,931],[-560,1130],[-760,1445]]){
 ray.ray.origin.set(x,180,z);
 const surface=ray.intersectObject(forward)[0];
 assert(surface&&surface.point.y>-13,'the measured window backs are connected to mainland ground');
}
assert(land.renderedGroundY(-141,608)>-17);

// Approximate the captured chase bearing and pitch from its logged position,
// observed horizon and vertical FOV. These two rays hit 124 m and 133 m
// exposed spikes on the old offshore cape at launch.
const cam=new T.PerspectiveCamera(51.65009,16/9,.1,4500);
cam.position.set(-207.99654,10.57995,-164.36485);
cam.lookAt(cam.position.x+1.2,cam.position.y-11.75,cam.position.z+100);
cam.updateMatrixWorld();
function launchRay(x,y) {
 ray.setFromCamera(new T.Vector2(x/720-1,1-y/405),cam);
 return ray.intersectObject(forward)[0];
}
assert(!launchRay(958,240)&&!launchRay(1154,245));
assert(launchRay(929,282),'a headland still silhouettes the far shoreline');

const coastRow=land.sea.material.uniforms.coastT.value.image.data;
for(const i of [390,420,470,520]){
 const x=-540+620*(coastRow[i*4]*256+coastRow[i*4+1])/65535;
 const z=-1500+3600*(i+.5)/1024;
 assert(Math.abs(land.renderedGroundY(x,z)+17)<.80,'breakers align with the actual terrain/water intersection');
}
const albedo=new T.Texture(),packed=new T.Texture(),mat=forward.material;
const shader={...T.ShaderLib.standard,uniforms:{}};
// Simulate the actual loading order: the atmosphere is present when the
// texture promise resolves. The explicit refresh must preserve both hooks.
const atmosphere=installHeightAtmosphere(T,scene,land,track);
paintGinestreCapes(mat,albedo,packed);
atmosphere.refresh();
mat.onBeforeCompile(shader);
assert.equal(shader.uniforms.capeRock.value,albedo);
assert.equal(shader.uniforms.capeSurface.value,packed);
assert(shader.fragmentShader.includes('packedX.rg*2.-1.')&&shader.fragmentShader.includes('packedZ.b'));
assert(shader.fragmentShader.includes('coastAirBlend(gl_FragColor.rgb,coastRay,coastAirRho)'));
assert(shader.uniforms.coastAirRho);
atmosphere.dispose();
console.log('PASS Ginestre continuous surveyed coast, launch silhouette, real waterline and reuse of packed scan relief');
