import assert from 'node:assert/strict';
import * as Three from '../../../vendor/three/build/three.module.js';
import {paintRegion} from '../../../assets/terrain/region-light.mjs';

async function compileSource(route,skipCapture=false) {
  const requests=[];
  const T={...Three,TextureLoader:class {
    load(url,success,_progress,fail) {
      requests.push(url);
      queueMicrotask(()=>{
        if(skipCapture&&url.endsWith('-aerial-terrain.webp'))fail(new Error('Test offline capture'));
        else success(new Three.Texture());
      });
    }
  }};
  const mat = new Three.MeshStandardMaterial({vertexColors:true});
  await paintRegion(T,route,mat);
  const {vertexShader,fragmentShader} = Three.ShaderLib.standard;
  const shader={vertexShader,fragmentShader,uniforms:{}};
  mat.onBeforeCompile(shader);
  return {shader,requests};
}

for(const [route,grain,shore] of [
  ['alpine','float rgAlpineSnow','float talus96'],
  ['bayin','float dryAspect','float talus=channel'],
  ['forest','float mineralPatch','float stemCover'],
  ['desert','float courses=mesaCaprock','float varnish=']
]){
  const {shader,requests}=await compileSource(route);
  assert.equal(requests.filter(url=>url.endsWith('-aerial-terrain.webp')).length,1);
  assert(shader.uniforms.terrainAerial.value.isTexture);
  assert(shader.fragmentShader.includes(grain)&&shader.fragmentShader.includes(shore));
  assert.equal(shader.fragmentShader.includes('#define AERIAL_MOUNTAIN'),route!=='desert');
  assert(shader.fragmentShader.includes('aerialReliefNormal(normalize(mix'));
}

// Evaluate the same scalar expression that paintRegion supplies to GLSL.
// These paired inputs are rays through frame 98 of the R7 late pass, one
// on a bright wedge and one on the adjoining rock face.
const alpineShader=(await compileSource('alpine')).shader;
const snowBody=alpineShader.fragmentShader.match(/float rgAlpineSnow\([^)]*\)\s*\{([^}]+)\}/)?.[1];
assert(snowBody);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smoothstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const snow=new Function('smoothstep','mix','clamp','max','elevation','slope','warmAspect','curvature','drift','range',snowBody.replace(/\bfloat\b/g,'const'))
  .bind(null,smoothstep,mix,clamp,Math.max);
const cover=(y,slope,aspect,curv,range)=>snow(y,slope,smoothstep(-.34,.60,aspect),curv,0,range);
assert(Math.abs(cover(183.9,.282,.383,.816,1129)-cover(183.1,.307,.291,.044,1128))<.12,
  'a single coarse convexity sample must not paint a white wedge');
assert(Math.abs(cover(159.5,.287,.349,.653,1060)-cover(159.2,.295,.253,.145,1059))<.10,
  'partial snow must blend across the lower edge of the cut');
assert(cover(239,.21,-.3,.22,1200)>.94,'the upper snow ridge must remain white');
assert(cover(151,.19,-.28,.20,800)>cover(151,.19,.50,.20,800)+.19,
  'north- and south-facing slopes must retain distinct snowfall');

const printWarn=console.warn;
let offline;
try {
  console.warn=()=>{};
  offline=(await compileSource('alpine',true)).shader;
} finally {
  console.warn=printWarn;
}
assert(offline.fragmentShader.includes('float rgAlpineSnow'));
assert(!offline.fragmentShader.includes('aerialSample'));
assert.equal(offline.uniforms.terrainAerial,undefined);
console.log('Alpine and Bayin use the new terrain mixture. Desert and offline capture fallback remain separate.');
