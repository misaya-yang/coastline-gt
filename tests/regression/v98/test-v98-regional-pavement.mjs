import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as Three from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {installRegionalAsphalt} from '../../../assets/track/asphalt/regional.mjs';
import {releaseWorld} from '../../../src/render/lifetime.mjs';
import {applyWeather} from '../../../src/weather/weather.mjs';
import {buildWaterField,installWaterFilm} from '../../../src/weather/water-film.mjs';
import {pavementRepairSettlement,surveyPavementRepairs} from '../../../assets/track/asphalt/repairs.mjs';
import {gravelBoundary,roadCourses} from '../../../assets/track/asphalt/regional-course.mjs';
import {installUnsealedFinish} from '../../../assets/track/asphalt/unsealed.mjs';

const loads=new Set();
const T={...Three,TextureLoader:class {
 load(url,ready){loads.add(url);queueMicrotask(()=>ready(new Three.Texture()));}
}};
const shaderFor=material=>{
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 const shader={vertexShader,fragmentShader,uniforms:{}};
 material.onBeforeCompile(shader,null);
 return shader;
};

globalThis.Image=class {};
globalThis.document={createElementNS(){},createElement(){return {getContext:()=>null};}};
globalThis.requestAnimationFrame=callback=>setImmediate(callback);
const paletteKeys=new Set();
try{
 for(const circuitId of ['ginestre','alpine','city','forest','akina','bayin','desert']){
  const scene=new T.Scene(),track=createTrack(T,scene,{circuitId,quickArt:true});
  const priorSurface=track.surfaceY;
  const wx=applyWeather(T,scene,null,track,{weather:'rain'});
  await track.scansReady;
  await track.furnitureReady;
  const requests=loads.size;
  const overlay=installRegionalAsphalt(T,track,{low:true});
  assert(await overlay.ready);
  assert.equal(loads.size,requests,'regional material reuses scans already requested by createTrack');
  assert.equal(track.surfaceY,priorSurface);
  assert.equal(installRegionalAsphalt(T,track,{low:true}),overlay);

  for(const mesh of track.root.children){
   if(!mesh.isMesh)continue;
   const kind=mesh.userData.drivingSurface;
   if(!kind&&!mesh.userData.verge)continue;
   const shader=shaderFor(mesh.material),coverage=shader.uniforms.regionalProfile;
   if(['gravel','packedGravel','channel'].includes(kind)){
    assert.equal(coverage,undefined);
    continue;
   }
   assert(coverage,`${circuitId}/${kind??'shoulder'} composes on its existing material`);
   assert(shader.fragmentShader.includes('diffuseColor.rgb=gradedRoadEdge('),'seal and shoulder share a material boundary');
   assert.equal(shader.uniforms.edgeSurvey,undefined,'low tier uses no extra edge sampler');
   assert(shader.vertexShader.includes('(modelMatrix*vec4(position,1.)).xz'));
   const metres=shader.uniforms.regionalMetres.value;
   const tile=kind?2.1:2;
   assert.equal(metres.x,tile);
   assert.equal(metres.y,track.length/Math.round(track.length/tile));
   if(kind){
    assert(shader.fragmentShader.includes('textureGrad(map,regionalUV,regionalDX,regionalDY)'));
    assert(shader.fragmentShader.includes('regionalCrack=asphaltCracks(jointsAt'));
    assert(shader.fragmentShader.includes('regionalRepair=regionalMaintenance(regionalLocal'));
    assert(shader.fragmentShader.includes('mix(diffuseColor.rgb,compactBinder,.59)'),
     'retain mid-scale aerial wear through the binder');
    const course=roadCourses[circuitId];
    assert(shader.fragmentShader.includes('max(length(dFdx(regionalWorld)),length(dFdy(regionalWorld)))'),
     'aggregate filtering follows the projected footprint of the pavement');
    assert(shader.fragmentShader.includes('sqrt(polished*polished+subpixelVariance)'),
     'unresolved aggregate slopes broaden the lobe in the mip transition');
    if(course){
     assert(shader.fragmentShader.includes('max(.70*regionalTracks,regionalCompaction.w*actualRubber)'),
      'the two masks for the same rubber deposit only affect roughness once');
     assert(shader.fragmentShader.includes('regionalWearingCourse(regionalLocal,regionalPixel'));
     assert.deepEqual(shader.uniforms.regionalRelays.value.toArray(),
      [course.relaid[0]*track.length,course.relaid[1]*track.length,course.relaid[2]]);
     assert.deepEqual(shader.uniforms.regionalGravelBoundary.value.toArray(),gravelBoundary(track)??[-1,-1]);
     if(circuitId==='bayin')assert(shader.fragmentShader.includes(
      'bayinSealJoin(regionalLocal,regionalWorld,regionalGravelBoundary)'));
    }else{
     assert.equal(shader.uniforms.regionalRelays,undefined,'the original Red Mesa material is independent');
    }
    const plan=surveyPavementRepairs(track);
    const {repairs,count,pitch}=plan;
    assert.deepEqual(shader.uniforms.regionalRepairPlan.value.toArray(),[pitch,count]);
    const data=shader.uniforms.regionalRepairMap.value.image.data;
    assert(data instanceof Float32Array);
    const i=repairs.findIndex(record=>record.active);
    assert(i>=0);
    const patch=repairs[i];
    assert(Math.abs(data[i*4+1]-patch.station)<.00025);
    assert.equal(pavementRepairSettlement(patch,patch.station,patch.d),patch.depth);
    assert.equal(pavementRepairSettlement(patch,patch.station,patch.d+1.5*patch.halfWidth),0);
    if(kind==='asphalt'){
     assert.equal(buildWaterField(track,{low:true,regional:true}).surveyed,plan,
       'drainage and colour own no independent random repair geometry');
     let active=0;
     repairs.forEach((r,j)=>{
      if(!r.active)return;
      active++;
      assert(r.station-r.halfLength>j*pitch && r.station+r.halfLength<(j+1)*pitch);
      assert(Math.abs(r.d)+r.halfWidth<=track.width);
     });
     assert(active>=3 && active<count,'distinct and spaced repair sites');
    }
    assert.equal(shader.uniforms.regionalGrainMap,undefined);
    assert(shader.fragmentShader.includes('textureGrad(normalMap,regionalUV,regionalDX,regionalDY)'));
    assert(shader.uniforms.wxFilmicNoise,'keep the installed wet shader when it is active');
    if(kind==='asphalt')paletteKeys.add(shader.uniforms.regionalBinder.value.toArray().join(','));
   }else{
    assert(shader.fragmentShader.includes('textureGrad(map,gritUV,gritDx,gritDy)'));
    assert(shader.fragmentShader.includes('mod(fromStart,4.2)-2.1'));
    assert.equal(shader.uniforms.regionalRailRuns.value.length,Math.max(track.railRanges['-1'].length,track.railRanges['1'].length));
   }
  }
  const marking=track.root.children.find(o=>o.name.startsWith('Reflective gypsum-white paint'));
  assert.equal(marking.geometry.attributes.paintEdge.count,marking.geometry.attributes.position.count);
  const paint=shaderFor(marking.material);
  assert(paint.vertexShader.includes('attribute vec2 paintEdge;'));
  const coverage=paint.fragmentShader.indexOf(circuitId==='desert'?
   'smoothstep(fray-.001,fray+.002,edgeDistance)':'smoothstep(edgeDamage-.003,edgeDamage+.004+.29*upper,edgeDistance)');
  assert(coverage>=0&&coverage<paint.fragmentShader.indexOf('#include <alphatest_fragment>'));
  if(circuitId!=='desert')assert(paint.fragmentShader.includes('float primer=.71+.29*diffuseColor.a;'),
   'the old map gives the stripe translucency without opening regularly repeated holes');
  const asphalt=track.root.children.find(o=>o.userData.drivingSurface==='asphalt').material;
  const dryShader=()=>shaderFor(asphalt).uniforms.wxFilmicNoise;
  wx.setWeather('clear');assert.equal(dryShader(),undefined,'dry weather restores opaque road');
  wx.setWeather('rain');assert(dryShader(),'rain may be restored after the regional finish attached');
  wx.dispose();
 }
 const closeGrain=new Map();
 const profiles=[['ginestre','weathered',2.20],['alpine','weathered',2.20],
  ['desert','weathered',2.20],['city','dense',2.05],['forest','woodland',2.00],
  ['akina','woodland',2.00],['bayin','weathered',2.20]];
 for(const [circuitId,scan,metres] of profiles){
  const track=createTrack(T,new T.Scene(),{circuitId,quickArt:true});
  const asphalt=track.root.children.find(o=>o.userData.drivingSurface==='asphalt').material;
  await track.scansReady;
  const pavement=installRegionalAsphalt(T,track,{low:false});
  const loadingShader=shaderFor(asphalt);
  const shoulder=track.root.children.find(o=>o.userData.verge).material;
  const edge=shaderFor(shoulder);
  assert.equal(edge.uniforms.edgeMeasured.value,0);
  assert.equal(edge.uniforms.edgeSurvey,loadingShader.uniforms.edgeSurvey);
  const key=asphalt.customProgramCacheKey();
  const loadingRevision=asphalt.version;
  assert.equal(loadingShader.uniforms.regionalGrainReady.value,0,'first compile can happen before the close scan arrives');
  assert(await pavement.firstPaint);
  assert(await pavement.ready);
  assert.equal(edge.uniforms.edgeMeasured.value,1);
  assert.equal(loadingShader.uniforms.edgeSurvey.value,shoulder.normalMap,
    'the seal reuses the existing shoulder scan, even when compiled before loading');
  assert(shoulder.normalMap.name.endsWith('shoulder-stone.webp'));
  assert.equal(asphalt.version,loadingRevision,'asynchronous close scan must not force shader recompilation');
  assert.equal(asphalt.customProgramCacheKey(),key);
  assert.equal(loadingShader.uniforms.regionalGrainReady.value,1,'a compiled program immediately receives the scan');
  assert(loadingShader.uniforms.regionalGrainMap.value.name.endsWith(scan+'-course.webp'));
  const shader=shaderFor(asphalt),grain=shader.uniforms.regionalGrainMap?.value;
  assert(grain);
  assert(grain.name.endsWith(scan+'-course.webp'));
  assert.equal(grain.colorSpace,T.NoColorSpace);
  assert(grain.generateMipmaps&&grain.anisotropy>=8);
  assert.equal(shader.uniforms.regionalGrainMetres.value,metres);
  if(closeGrain.has(scan))assert.equal(closeGrain.get(scan),grain);
  closeGrain.set(scan,grain);
  assert(shader.fragmentShader.includes('textureGrad(regionalGrainMap,closeA,closeAX,closeAY)'));
  assert(shader.fragmentShader.includes('mix(roughnessFactor,regionalClose.a,.68*regionalScanNear)'),
   'absolute roughness of the scan must not be added to already rough tarmac');
  assert(shader.fragmentShader.includes('textureGrad(regionalGrainMap,closeB,closeBX,closeBY)'));
  assert(shader.fragmentShader.indexOf('float asphaltHash(')<shader.fragmentShader.indexOf('vec4 regionalMaintenance('));
  const film=installWaterFilm(T,track,{low:false,regional:true});
  const wet=shaderFor(asphalt).fragmentShader;
  const wetBank=shaderFor(shoulder).fragmentShader;
  const masks=()=>track.root.children.filter(o=>o.userData.shoulderFilm);
  const mask=masks()[0];
  assert(mask&&mask.material.depthFunc===T.EqualDepth&&!mask.material.depthWrite,'high rain restores the film only on visible shoulder pixels');
  assert.deepEqual([mask.material.blendSrc,mask.material.blendDst,mask.material.blendSrcAlpha,mask.material.blendDstAlpha],
   [T.ZeroFactor,T.OneFactor,T.OneFactor,T.ZeroFactor],'preserve the blended bank RGB and replace only the water tag');
  const maskShader=shaderFor(mask.material);
  assert.equal(maskShader.uniforms.mesaDrainage.value,shaderFor(shoulder).uniforms.mesaDrainage.value);
  assert(maskShader.fragmentShader.includes('gl_FragColor.a=1.-mesaTraceConfidence;'));
  assert(!maskShader.fragmentShader.includes('gl_FragColor.a=vgCoverage;')&&maskShader.fragmentShader.includes('if(filmMargin>1.95)discard;'));
  assert.equal(installWaterFilm(T,track,{low:false,regional:true}),film);
  assert.equal(masks().length,track.root.children.filter(o=>o.userData.vergeSector).length);
  for(const src of [wet,wetBank]){
   const grade=src.indexOf('normal=normalize(mix(normal,clast');
   assert(grade>0&&grade<src.indexOf('vec3 mesaLevel='),'water levels the exposed aggregate');
  }
  assert(wetBank.indexOf('gl_FragColor.a=vgCoverage;')>wetBank.indexOf('gl_FragColor.a=1.-mesaTraceConfidence;'));
  const request=wet.indexOf('#define REGIONAL_GRAIN_SAMPLE');
  const sample=wet.indexOf('regionalClose=mix(');
  const consume=wet.indexOf('float crests=clamp(.5+3.34*(regionalClose.b-.5)+.63*(regionalClose.a-.86)');
  assert(request>=0&&sample>request&&consume>sample&&wet.includes('float meniscus=')&&wet.includes('glancingSheet'),
   circuitId+' must reuse the sampled grain and roughness in the wet film');
  film.dispose();
  assert.equal(masks().length,0);
  const lowFilm=installWaterFilm(T,track,{low:true,regional:true});
  assert.equal(masks().length,0,'low resolution does not run an SSR pass');
  lowFilm.dispose();
  const nextFilm=installWaterFilm(T,track,{low:false,regional:true});
  const sections=track.root.children.filter(o=>o.userData.vergeSector);
  assert.deepEqual(masks().map(o=>o.geometry),sections.map(o=>o.geometry),'returning to rain reuses exactly one copy of every visible tile');
  nextFilm.update(.1,track.sample(0));
  assert(masks().some(o=>o.visible)&&masks().some(o=>!o.visible),'skip distant regions outside the reflection budget');
  nextFilm.dispose();
  assert.equal(masks().length,0);
  await track.furnitureReady;
  const maps=[grain,shader.uniforms.pavementWearMap.value,shader.uniforms.regionalRepairMap.value,asphalt.userData.pavementWear,shoulder.normalMap];
  assert.equal(new Set(maps).size,5);
  assert.equal(asphalt.courseRelief,shader.uniforms.pavementWearMap.value);
  assert.equal(shader.uniforms.courseLarge.value,1);
  const released=maps.map(()=>0);
  maps.forEach((map,i)=>map.addEventListener('dispose',()=>released[i]++));
  releaseWorld(track.root.parent,{dispose(){}});
  assert.deepEqual(released,[1,1,1,1,1],'each measured road texture is retired once, including the shared edge and shader-only uniforms');
 }
 assert.equal(closeGrain.size,3,'one of three measured road surfaces, shared by climate');
 // The Bayin scan replaces three's stock roughness and normal chunks.
 // Verify the wheel path processing still runs after those replacements.
 const bayin=createTrack(T,null,{circuitId:'bayin'});
 const gravel=new T.MeshStandardMaterial();
 gravel.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','roughnessFactor=.83;')
   .replace('#include <normal_fragment_maps>','normal=normalize(normal);');
 };
 installUnsealedFinish(T,gravel,bayin,false);
 const shale=shaderFor(gravel);
 assert.deepEqual(shale.uniforms.looseEnds.value.toArray(),[bayin.surfaceSegments[2].start,bayin.surfaceSegments[3].end]);
 const source=shale.fragmentShader;
 assert(source.indexOf('roughnessFactor=.83;')<source.indexOf('float wheelPath=')&&source.includes('float boundBinder='));
 const compaction=source.indexOf('float packedStone=.31*wheelPath+.16*boundBinder');
 assert(compaction>=0&&source.indexOf('normal=normalize(normal);')<compaction);
 assert(source.includes('bayinSealJoin(chainage,loosePoint.xy,looseEnds)'));
}finally{
 delete globalThis.Image;
 delete globalThis.document;
 delete globalThis.requestAnimationFrame;
}
assert.equal(paletteKeys.size,7,'regional binder finish is distinct on all seven routes');
const assets=new URL('../../../assets/track/asphalt/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('COURSE-SOURCES.json',assets),'utf8'));
const requests=[...loads].filter(url=>url.endsWith('-course.webp'));
assert.equal(requests.length,3,'high-quality road material decodes only three unique scans across the seven routes');
assert(![...loads].some(url=>url.includes('/mesa-pavement/')),'canyon samples retain their separate dressing');
assert.equal(manifest.sources.length,9);
for(const [name,output] of Object.entries(manifest.outputs)){
 const file=await readFile(new URL(name,assets));
 assert.equal(file.length,output.bytes);
 assert(file.length<1_250_000);
 assert.equal(createHash('sha256').update(file).digest('hex'),output.sha256);
 assert.equal(file.toString('ascii',8,12),'WEBP');
}
console.log('PASS regional scans, shared repair positions in wet weather, wear profiles and loose-surface exclusion');
