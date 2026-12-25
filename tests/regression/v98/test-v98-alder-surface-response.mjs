import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {alderGround} from '../../../assets/terrain/alder-ground.mjs';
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
