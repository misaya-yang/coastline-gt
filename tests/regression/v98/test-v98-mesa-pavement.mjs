import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import * as Three from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {resurfaceMesa} from '../../../assets/track/mesa-pavement/index.mjs';
import {mesaRepairs} from '../../../assets/track/mesa-pavement/repairs.mjs';

const T={...Three,TextureLoader:class {
 load(_url,ready){queueMicrotask(()=>ready(new Three.Texture()));}
}};

function shaderFor(mesh){
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const shader={vertexShader,fragmentShader,uniforms:{}};
 mesh.material.onBeforeCompile(shader,null);
 return shader;
}

for(const metres of [650,undefined]){
 const track=createTrack(T,new T.Scene(),{quickArt:true,circuitId:'desert'});
 const sampler=track.surfaceY,segment=track.sample(500);
 assert(await resurfaceMesa(T,track,{range:metres}));
 assert.equal(track.surfaceY,sampler,'art binds the original driveable mesh');
 assert.deepEqual(track.sample(500),segment);

 const road=track.root.children.find(o=>o.userData.drivingSurface==='asphalt');
 const shader=shaderFor(road);
 assert.equal(road.material.userData.mesaPavement.metres,metres??track.length);
 assert.equal(shader.uniforms.mesaPavementRange.value,metres??-1);
 assert.equal(shader.uniforms.mesaRoadLength.value,track.length);
 assert(shader.fragmentShader.includes('fract(chainage/mesaRoadLength)*6.283185307'));
 assert(shader.vertexShader.includes('(modelMatrix*vec4(position,1.)).xz'));
 assert(shader.fragmentShader.includes('mesaGrains(mesaAggregate,mesaDetail,mesaDX,mesaDY)'));
 assert(shader.fragmentShader.includes('textureGrad(scan,u,a*dx/2.2,a*dy/2.2)'));
 assert(shader.fragmentShader.includes('mesaCracks(roadLocal'));
 assert(shader.fragmentShader.includes('ivec2(cell,1)'));
 assert(shader.fragmentShader.indexOf('max(boundary.x,boundary.y)-.14>=')<
   shader.fragmentShader.indexOf('edge+=(asphaltNoise(world*4.9)-.5)'),
   'cheap geometric support rejects repair noise outside a possible contribution');
 assert(shader.fragmentShader.includes('if(blend<1.)')&&shader.fragmentShader.includes('if(blend>0.)'),
   'avoid sampling a zero-weight scan direction without changing the mixed region');
 assert(shader.fragmentShader.includes('textureGrad(mesaField,gritUV'));
 assert(shader.fragmentShader.includes('asphaltLine(joint'));
 assert(!shader.fragmentShader.includes('mesaDX*=mesaFilter'),'do not bias the resolution toward undersampled chips');
 assert(shader.fragmentShader.includes('mesaDX.x*mesaDY.y-mesaDX.y*mesaDY.x'),
  'detail fade uses the projected area without forcing the mip level');
 assert(shader.fragmentShader.includes('mesaCourseBand(chainage,vec2(2140.,2270.)'),
  'the last route quarters have their own construction finish');
 assert(shader.fragmentShader.includes('mesaCourseBand(station,vec2(2161.,2227.)'));
 assert(shader.fragmentShader.includes('mesaCourseBand(station,vec2(2264.,2358.)'));
 assert(shader.fragmentShader.includes('mesaRubber(roadLocal,stationCircle,mesaRoadPixel'));
 assert(shader.fragmentShader.includes('asphaltLine(lateral-.037,.011+.013*opening,narrow)'),
  'the seal and exposed aggregate lip are separate filtered lines');
 assert(shader.fragmentShader.includes('mesaFatigue(roadLocal,mesaRoadPixel,repair.x)'),
  'fatigue cracking shares the repair footprint and fades at a grazing angle');
 assert.equal(shader.uniforms.mesaRavelling.value.colorSpace,T.NoColorSpace);
 const plan=shader.uniforms.mesaRepairMap.value.image;
 const [pitch,count]=shader.uniforms.mesaRepairUnit.value.toArray();
 assert.equal(count,plan.width);
 assert.equal(plan.height,2);
 assert(mesaRepairs.length>=20);
 assert(mesaRepairs.at(-1).station>track.length-60);
 for(const repair of mesaRepairs){
  const column=Math.floor(repair.station/pitch)*4;
  assert(Math.abs(plan.data[column+1]-repair.station)<.0002,'dry material reads the original repair station');
  assert(Math.abs(plan.data[count*4+column+2]-repair.depth)<1e-7,'repair data follows the water field dry/film depth');
 }

 const shoulder=track.root.getObjectByName('Sealed road shoulder / camber to limestone gravel');
 const verge=shaderFor(shoulder);
 assert(verge.fragmentShader.includes('textureGrad(vgScan,vergeUV'));
 assert(verge.fragmentShader.includes('mod(elapsed,4.2)-2.1'));
 assert.deepEqual(verge.uniforms.mesaRailLeftStart.value.toArray(),track.railRanges['-1'].map(r=>r[0]*track.length));
 assert.equal(shader.uniforms.mesaAggregate.value,verge.uniforms.mesaAggregate.value);
 assert.equal(verge.uniforms.mesaRavelling,undefined,'the shoulder uses the two existing surface scans');

 const paint=track.root.children.find(o=>o.name.includes('central road paint'));
 const ink=shaderFor(paint);
 const cut=ink.fragmentShader.indexOf('oldCoat*(1.-.55*chipMap)*mix(1.,visiblePaint,scale*.97)');
 assert(cut>=0&&cut<ink.fragmentShader.indexOf('#include <alphatest_fragment>'),
  'physical paint chips and fragment coverage precede alpha testing');
 assert(ink.vertexShader.includes('attribute vec2 paintEdge;'));
 assert(ink.fragmentShader.includes('float repaint=smoothstep'));
 assert.equal(paint.geometry.attributes.paintEdge.count,paint.geometry.attributes.position.count);
 assert.equal(ink.uniforms.mesaPaintAggregate.value,shader.uniforms.mesaAggregate.value);
}

// The stock scans gate installation without serialising the optional scan
// requests. Keep the material identical while the combined fetch is pending.
{
 const requests=[];
 const T={...Three,TextureLoader:class {
  load(url,ready){requests.push(url);queueMicrotask(()=>ready(new Three.Texture()));}
 }};
 const track=createTrack(T,new T.Scene(),{quickArt:true,circuitId:'desert'});
 const road=track.root.children.find(o=>o.userData.drivingSurface==='asphalt');
 const original=road.material.onBeforeCompile;
 let stockReady;
 track.scansReady=new Promise(resolve=>{stockReady=resolve;});
 const regional=resurfaceMesa(T,track);
 assert.equal(requests.length,3,'both original photo scans and the shared ravel scan start before the stock scans complete');
 assert.equal(new Set(requests).size,3);
 assert(new URL(requests[2]).pathname.endsWith('/asphalt/weathered-course.webp'));
 assert.equal(road.material.onBeforeCompile,original);
 stockReady();
 assert(await regional);
 assert.notEqual(road.material.onBeforeCompile,original);
}

const dir=new URL('../../../assets/track/mesa-pavement/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('SOURCES.json',dir)));
const aggregate=await readFile(new URL('aggregate.webp',dir));
const asset=manifest.outputs['aggregate.webp'];
assert.equal(asset.bytes,aggregate.length);
assert.equal(asset.sha256,createHash('sha256').update(aggregate).digest('hex'));
assert.deepEqual(asset.size,[1024,1024]);
assert.equal(asset.physicalWidthMetres,2.2);
assert(aggregate.length<850*1024);
assert(aggregate.includes(Buffer.from('VP8L')),'packed normal/roughness channels cannot use YUV WebP coding');
console.log('PASS Mesa pavement preview, full route, ground contact, painted wear, rail contact and scan budget');
