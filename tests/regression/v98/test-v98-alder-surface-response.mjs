import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderGround,stampAlder} from '../../../assets/terrain/alder-ground.mjs';
import {celestialDirection} from '../../../assets/lighting/sky/registered-light.mjs';
import {lightAlderNeedles} from '../../../assets/terrain/woodland-v98/alder-needle-light.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';

const makeShader=()=>({...T.ShaderLib.standard,uniforms:{}});
const soil=new T.MeshStandardMaterial({vertexColors:true});
soil.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
  '#include <color_fragment>\ndiffuseColor.rgb=terrainBase*(.90+.17*broadN+.043*fineN);');
};
alderGround(T,soil);
const ground=makeShader();
soil.onBeforeCompile(ground);
const shader=ground.fragmentShader;
assert.match(shader,/float litterRelief/);
assert.match(shader,/float soilRelief/);
assert.ok(shader.indexOf('litterRelief')<shader.indexOf('#include <lights_physical_fragment>'));
assert.ok(shader.indexOf('soilRelief')<shader.indexOf('#include <lights_physical_fragment>'));
assert.match(shader,/reflectedLight\.indirectSpecular\*=localSky/);
assert.doesNotMatch(shader,/outgoingLight\s*\*=/);
assert.deepEqual(Object.keys(ground.uniforms).sort(),['alderAO','alderFloorMap','alderFloorReady','alderRect'].sort());
assert.match(soil.customProgramCacheKey(),/alder-duff-response/);

const needles=new T.MeshStandardMaterial({side:T.DoubleSide});
lightFoliage(T,needles,{center:.47,spread:1.93,transmission:.17});
const baseKey=needles.customProgramCacheKey();
lightAlderNeedles(needles);
const leaves=makeShader();
needles.onBeforeCompile(leaves);
assert.notEqual(needles.customProgramCacheKey(),baseKey);
assert.match(leaves.fragmentShader,/vec3 sprayNormal=normal/);
assert.match(leaves.fragmentShader,/dot\(normal, directLight\.direction\)/);
assert.match(leaves.fragmentShader,/reflectedLight\.indirectSpecular\*=mix\(\.16,\.74,crownSky\)/);
assert.ok(leaves.fragmentShader.indexOf('float sprayCoverage')<leaves.fragmentShader.indexOf('#include <lights_physical_fragment>'));
assert.deepEqual(leaves.uniforms,{});
assert.doesNotMatch(leaves.vertexShader,/branchSky/,'the compact tier has no dependence on the extra vertex channel');
const canopy=new T.MeshStandardMaterial({side:T.DoubleSide});
lightFoliage(T,canopy,{center:.47,spread:1.93,transmission:.17});
lightAlderNeedles(canopy,true);
const crown=makeShader();
canopy.onBeforeCompile(crown);
assert.match(crown.vertexShader,/attribute vec4 branchSky/);
assert.match(crown.vertexShader,/normalMatrix\*opening/);
assert.match(crown.fragmentShader,/smoothstep\(alphaTest-edgeWidth,alphaTest\+edgeWidth/);
assert.match(crown.fragmentShader,/!defined\(SITE_LEAF\) && NUM_HEMI_LIGHTS > 0/);
assert.match(crown.fragmentShader,/indirectDiffuse\+=material\.diffuseColor\*hemisphereLights\[0\]\.skyColor/);
assert.notEqual(canopy.customProgramCacheKey(),needles.customProgramCacheKey());
console.log('Alder scan normals and roughness feed the physical lobe before lighting; canopy occlusion remains in reflected light.');

const {shapeAlderCrown}=await import('../../../assets/terrain/woodland-v98/alder-needle-light.mjs');
const shadow=new T.MeshDepthMaterial();
const depth={...T.ShaderLib.depth,uniforms:{}};
shapeAlderCrown(T,shadow);
shapeAlderCrown(T,needles);
shadow.onBeforeCompile(depth);
const main=makeShader();
needles.onBeforeCompile(main);
const growth=source=>source.match(/vec3 habit=[\s\S]+?transformed\.xz\+=stalk[^;]+;/)?.[0];
assert.ok(growth(main.vertexShader),'world-rooted lateral growth remains active');
assert.equal(growth(main.vertexShader),growth(depth.vertexShader),'depth and beauty passes must agree');
assert.match(main.fragmentShader,/float upward=dot\(branchNormal,upDirection\)/);
assert.match(shader,/growthNormal=rgBasis\(vb,-vViewPosition,mossUV\)/);
assert.match(main.vertexShader,/vNormalMapUv.y=abs\(vNormalMapUv.y\)/);
assert.match(shader,/!defined\(STATIC_SITE_LIGHT\)[^#]+float canopyShadow/);
const key=new T.DirectionalLight();
key.target.position.set(47,19,-86);
function transferredShadow(direction){
 key.position.copy(key.target.position).addScaledVector(direction,124);
 stampAlder(T,soil,[[0,0,4,18]],'grove',()=>0,key);
 stampAlder(T,soil,[[-16,-21,2]],'late gravel');
 const [x,z,sx,sz]=ground.uniforms.alderRect.value.toArray();
 const {width:w,height:h,data}=ground.uniforms.alderAO.value.image;
 return (u,v)=>data[4*(Math.floor((u-x)*sx*w)+w*Math.floor((v-z)*sz*h))+1];
}
// Keep the previous 116° bearing and 48° elevation as a known reference.
const original=new T.Vector3().setFromSphericalCoords(1,42*Math.PI/180,-26*Math.PI/180);
const shadowAt=transferredShadow(original);
assert.ok(shadowAt(4.35,-8.96)>180,'registered sun lands east of this tree despite camera translation');
assert.equal(shadowAt(-12,-14),0,'no ghost of the old westward shadow');
const morning=transferredShadow(new T.Vector3(...celestialDirection('forest')));
assert.ok(morning(-9.8,-17.7)>180,'the 28.52° sun projects the 18 m tree into the opposite bank');
assert.equal(morning(4.35,-8.96),0,'no stale afternoon silhouettes');
