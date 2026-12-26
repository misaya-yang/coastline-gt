import {groundBounce} from './ground-bounce.mjs';
import {terrainSunView,selectTerrainCasters,terrainSunShader} from './terrain-sun.mjs';
import {readDaySky,skySectors,cloudCover,applyCover,projectSurveyClouds} from './cloud-cover.mjs';
import {analyticFogBeam} from './night-lighting.mjs';
// Static visibility of the solar disc and the diffuse sky. All nine views are
// captured once, from the course meshes, without the player or camera LOD.
// The live shadow camera is still responsible for small, moving silhouettes.
// One depth comparison atlas: a 2x2 sun tile and eight 1x1 skylight tiles.
const tiles=[[0,0,2],[2,0,1],[3,0,1],[2,1,1],[3,1,1],[0,2,1],[1,2,1],[2,2,1],[3,2,1]];
const span=2400;

export function skyViews(T,track,sun){
 const box=new T.Box3(),at=new T.Vector3();
 for(let s=0;s<track.length;s+=8)box.expandByPoint(track.sample(s));
 const centre=box.getCenter(new T.Vector3());
 const corners=[];
 box.expandByVector(new T.Vector3(123,78,123));
 for(const a of [box.min,box.max])for(const b of [box.min,box.max])for(const c of [box.min,box.max])
  corners.push(new T.Vector3(a.x,b.y,c.z));
 return tiles.map(([x,y,size],i)=>{
  // Equal projected solid angle on a horizontal receiver, stratified in
  // elevation. Rotate the second row half a sector to avoid parallel edges.
  const phi=(i-1)*Math.PI/4+.21,alt=i%2?.46:.846,r=Math.sqrt(1-alt*alt);
  const direction=i?new T.Vector3(r*Math.cos(phi),alt,r*Math.sin(phi)):
   new T.Vector3().subVectors(sun.position,sun.target.position).normalize();
  const cam=new T.OrthographicCamera(-1,1,1,-1,.1,span+.1);
  cam.position.copy(centre).addScaledVector(direction,span/2);
  cam.lookAt(centre);cam.updateMatrixWorld();
  const projected=new T.Box3();
  for(const p of corners)projected.expandByPoint(at.copy(p).applyMatrix4(cam.matrixWorldInverse));
  cam.left=projected.min.x;cam.right=projected.max.x;
  cam.bottom=projected.min.y;cam.top=projected.max.y;
  cam.updateProjectionMatrix();
  return {x,y,size,cam,direction,projection:new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)};
 });
}

function surveyScene(T,terrain,track){
 const scene=new T.Scene(),cutouts=new Map(),staged=[],emitters=new WeakMap();
 const opaque=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false});
 const limits=new T.Vector3(),basis=new T.Vector3(),m=new T.Matrix4();
 function add(o){
  if(!o.isMesh||o.isSkinnedMesh||o.geometry.isInstancedBufferGeometry)return;
  const instances=o.userData.skyOccluders,src=o.material;
  if(Array.isArray(src)||!src.visible||src.transparent||src.isShaderMaterial||!src.depthWrite)return;
  if(!o.layers.isEnabled(0)||o.userData.auditMeshOnly||src.userData.subpixelShadow)return;
  // Refracting water still writes depth for the driver. Its bounding
  // triangles must not become opaque ceilings in the sky survey.
  if(o.userData.skyOccluder===false)return;
  const g=o.geometry;
  if(o.isInstancedMesh&&!instances){
   // Dynamic buffers here contain only objects visible to the *driver*.
   if(!o.count||o.instanceMatrix.usage===T.DynamicDrawUsage||!o.frustumCulled)return;
   if(!g.boundingBox)g.computeBoundingBox();
   g.boundingBox.getSize(limits);
   let reaches=false;
   for(let k=0;k<o.count;k+=Math.max(1,Math.floor(o.count/12))){
    o.getMatrixAt(k,m);basis.setFromMatrixScale(m).multiply(limits);
    if(basis.y>.52&&Math.max(basis.x,basis.z)>.38){reaches=true;break;}
   }
   if(!reaches)return;
  }
  // Thousands of scanned clasts sit on the same measured bed already
  // captured by this pass. Only shade their fine contacts in the near field.
  if(o.isInstancedMesh&&o.material.name.startsWith('Mesa photogrammetry /'))return;
  let depth=opaque;
  const custom=o.customDepthMaterial;
  if(custom?.isMeshDepthMaterial&&custom.onBeforeCompile!==T.Material.prototype.onBeforeCompile){
   // A procedural cutout (including the coastal sprigs) can have no
   // material.map at all. Reuse its actual clip and deformation hooks,
   // without changing the live shadow pass or disposing its textures.
   if(!cutouts.has(custom)){
    const copy=custom.clone();
    copy.onBeforeCompile=custom.onBeforeCompile;
    copy.customProgramCacheKey=custom.customProgramCacheKey;
    copy.colorWrite=false;copy.side=T.DoubleSide;
    cutouts.set(custom,copy);
   }
   depth=cutouts.get(custom);
  }else if(src.alphaTest>0&&(src.map||src.alphaMap)){
   if(!cutouts.has(src))cutouts.set(src,new T.MeshDepthMaterial({map:src.map,
    alphaMap:src.alphaMap,alphaTest:src.alphaTest,side:T.DoubleSide,colorWrite:false}));
   depth=cutouts.get(src);
  }
  const proxy=o.isInstancedMesh?new T.InstancedMesh(g,depth,instances?.length||0):new T.Mesh(g,depth);
  if(instances){
   for(let k=0;k<instances.length;k++)proxy.setMatrixAt(k,instances[k]);
   staged.push(proxy);
  }else if(o.isInstancedMesh){
   proxy.instanceMatrix=o.instanceMatrix;
   proxy.count=o.count;
  }
  proxy.matrixAutoUpdate=false;proxy.matrix.copy(o.matrixWorld);proxy.frustumCulled=false;
  scene.add(proxy);emitters.set(proxy,o);
 }
 for(const root of [terrain.group,track.root]){
  root.updateWorldMatrix(true,true);root.traverse(add);
 }
 return {scene,emitters,dispose(){
  for(const obj of staged)obj.dispose();
  opaque.dispose();for(const m of cutouts.values())m.dispose();
 }};
}

const skyShader=`
 #ifdef PASS_WET_APERTURE
 float passWetAperture=1.;
 #endif
 uniform highp sampler2DShadow siteDepth;
 uniform mat4 siteClip[9];
 // xyz ray direction. w holds the solar texel width in metres for
 // the first tile, relative sky radiance for the eight diffuse tiles.
 uniform vec4 siteDir[9];
 #ifdef SITE_LEAF
  uniform vec3 crownIrradiance;
  float rearAccess;
 #endif
 uniform float siteSun;
 #ifdef TERRAIN_SUN
  const vec2 siteChart=vec2(4.);
 #else
  const vec2 siteChart=vec2(4.,3.);
 #endif
 float sector(int i,vec3 p,vec2 tile,float size){
   vec3 clip=(siteClip[i]*vec4(p,1.)).xyz;
   float rim=max(abs(clip.z),max(abs(clip.x),abs(clip.y)));
   if(rim>.997)return 1.;
   vec2 uv=(tile+size*(clip.xy*.5+.5))/siteChart;
   float lit=texture(siteDepth,vec3(uv,clip.z*.5+.5));
   return mix(lit,1.,smoothstep(.86,.997,rim));
 }
 #ifdef TERRAIN_SUN
 uniform mat4 terrainClip;
 uniform vec3 rangePixelX,rangePixelY;
 uniform vec2 rangePitch;
 float mountainBeam(vec3 q){
   vec3 c=(terrainClip*vec4(q,1.)).xyz;
   float rim=max(abs(c.z),max(abs(c.x),abs(c.y)));
   if(rim>=.997)return 1.;
   float open=texture(siteDepth,vec3(vec2(.75,.25)+c.xy*.25,.5+.5*c.z-1.35*rangePitch.y));
   return mix(open,1.,smoothstep(.87,.997,rim));
 }
 #endif
 // Four short-range quadrature samples through the existing solar tile.
 // Keep the sample centres close to the eye on long views. A branch can
 // shade the first few metres of a valley, never the mountain behind it.
 float columnSun(vec3 ray,float distanceM){
   float span=min(distanceM,154.);
   vec3 path=ray*(span/distanceM);
   vec3 origin=cameraPosition+.28*siteDir[0].xyz;
   float through=.25*(sector(0,origin+path*.125,vec2(0.),2.)+
                     sector(0,origin+path*.375,vec2(0.),2.)+
                     sector(0,origin+path*.625,vec2(0.),2.)+
                     sector(0,origin+path*.875,vec2(0.),2.));
   float beyond=1.;
   #ifdef TERRAIN_SUN
    if(distanceM>154.){
     vec3 top=origin+path;
     vec3 tail=ray-path;
     // A gorge shades entire columns of air behind the local canopy.
     // Store world-space shafts, including in the rear-view and cube probes.
     beyond=.25*(mountainBeam(top+.125*tail)+mountainBeam(top+.375*tail)+
                  mountainBeam(top+.625*tail)+mountainBeam(top+.875*tail));
    }
   #endif
   return mix(beyond,through,span/distanceM*smoothstep(24.,62.,distanceM));
 }
 // The moving near shadow is an orthographic map. Let the static survey
 // carry the outer edge, including along cliffs at a grazing sun angle.
 float localShadowWeight(vec4 coord){
   vec2 offset=abs(coord.xy/coord.w-.5);
   return 1.-smoothstep(.395,.491,max(offset.x,offset.y));
 }
 // A single texel of the static sun map can cover more than a metre.
 // Compare each texel centre against the corresponding point on the
 // receiver's tangent plane. A constant depth for all taps bands the road.
 uniform vec3 sunPixelX,sunPixelY;
 float solarTap(vec3 centre,vec2 cell,vec2 slope,vec2 scale){
   vec2 tap=floor(centre.xy)+cell;
   float z=centre.z+dot(tap-centre.xy,slope);
   return texture(siteDepth,vec3((tap+.5)*scale,z));
 }
 ${terrainSunShader}
 float siteSunlight(vec3 p,vec3 n,float liveKey){
   vec3 dir=siteDir[0].xyz;
   #ifdef SITE_HEIGHTFIELD
    // A DEM's face normals alternate across a grazing ridge. The signed
    // inverse slope of either triangle diverges at the terminator. Use
    // the continuous survey normal, regularize the inverse there and
    // set the clearance in world metres relative to one atlas texel.
    float incidence=dot(n,dir);
    float divisor=incidence/(incidence*incidence+.0049);
    vec3 surface=n;
    // On a broad shallow slope the smooth tangent differs from each
    // rendered facet. Bound the depth error over a tap's diagonal by
    // their normal difference. A single bias misses alternating rows.
    vec3 face=cross(dFdx(p),dFdy(p));
    face*=inversesqrt(max(1.e-18,dot(face,face)));
    float spread=length(n-(dot(face,n)<0.?-face:face));
    float grazing=1.-smoothstep(.06,.48,abs(incidence));
    float lift=.055+min(.52,siteDir[0].w*(.24*grazing+min(.36,1.4142*spread)));
   #else
    // Retain the exact planar slope for hard edges, asphalt and markings.
    vec3 surface=cross(dFdx(p),dFdy(p));
    float incidence=dot(surface,dir);
    float divisor=sign(incidence)/max(1.e-12,abs(incidence));
    float lift=.055;
   #endif
   vec2 slope=vec2(dot(surface,sunPixelX),dot(surface,sunPixelY))*divisor;
   slope=clamp(slope,vec2(-.003),vec2(.003));
   vec3 projected=(siteClip[0]*vec4(p+lift*n+.069*dir,1.)).xyz;
   float rim=max(abs(projected.z),max(abs(projected.x),abs(projected.y)));
   #ifdef TERRAIN_SUN
    float local=1.-smoothstep(.86,.997,rim);
    float deep=rangeLight(p,n,local);
    if(rim>.997)return mix(1.,deep,siteSun);
   #else
   if(rim>.997)return 1.;
   #endif
   vec2 scale=1./vec2(textureSize(siteDepth,0));
   vec3 centre=vec3((projected.xy+1.)/(siteChart*scale)-.5,.5+.5*projected.z);
   vec2 f=fract(centre.xy);
   float a=mix(solarTap(centre,vec2(0.,0.),slope,scale),solarTap(centre,vec2(1.,0.),slope,scale),f.x);
   float b=mix(solarTap(centre,vec2(0.,1.),slope,scale),solarTap(centre,vec2(1.,1.),slope,scale),f.x);
   float solar=mix(mix(a,b,f.y),1.,smoothstep(.86,.997,rim));
   #ifdef SITE_LEAF
    // The static survey uses the distant crown. Estimate how much of
    // its shade lies in the last two metres of foliage. A distant cliff
    // still blocks the beam, while the live shadow resolves local twigs.
    float edge=texture(siteDepth,vec3((centre.xy+.5)*scale,centre.z-2./${span}.));
    solar+=.44*max(0.,edge-solar);
   #endif
   #ifdef MILL_SUN
    // Under the canopy the coarse survey often reports one opaque crown
    // where the local map resolves the opening between two live branches.
    // Only return the part of the beam lost to an occluder within 32 m.
    // A key absent on this tier, a headlamp and a distant slope get no lift.
    if(liveKey>.001&&solar<.99){
     float farKey=texture(siteDepth,vec3((centre.xy+.5)*scale,centre.z-32./${span}.));
     solar+=.83*liveKey*max(0.,farKey-solar);
    }
   #endif
   #ifdef TERRAIN_SUN
    // Local leaf transmission cannot open up a distant mountain shadow.
    solar=min(solar,deep);
   #endif
   return mix(1.,solar,siteSun);
 }
 float skyAccess(vec3 p,vec3 n){
   #ifdef SITE_LEAF
    rearAccess=0.;
   #endif
   float area=.0,openSky=.0;
   #ifdef PASS_WET_APERTURE
    // Look along the reflected view. On a bend this distinguishes a cut
    // from a gap over the opposite verge. Reuse the eight sky depth taps.
    vec3 bounced=reflect(normalize(p-cameraPosition),n);
    float aperture=.0,total=.0;
   #endif
   for(int i=1;i<=8;i++){
    #ifdef TERRAIN_SUN
     vec2 tile=vec2((i-1)%4,2+(i-1)/4);
    #else
    vec2 tile=i<=4 ? vec2(2+(i-1)%2,(i-1)/2):vec2(i-5,2);
    #endif
    vec3 ray=siteDir[i].xyz;
    float cosine=dot(ray,n);
    float w=(.065+max(0.,cosine)/ray.y)*siteDir[i].w;
    #ifdef SITE_LEAF
     // Both sides of a branch see the same opening. Offset towards that
     // opening rather than along a camera-facing cutout normal.
     float transmitted=sector(i,p+ray*1.24,tile,1.);
     rearAccess+=siteDir[i].w*(.12+max(0.,-cosine)/ray.y)*transmitted;
    #else
     float transmitted=sector(i,p+n*.86+ray*.46,tile,1.);
    #endif
    openSky+=w*transmitted;area+=w;
    #ifdef PASS_WET_APERTURE
     float match=max(.0,dot(bounced,ray));
     float cone=.012+match*match*match*match;
     aperture+=cone*transmitted;
     total+=cone;
    #endif
   }
   #ifdef PASS_WET_APERTURE
    passWetAperture=aperture/total;
   #endif
   return openSky/area;
 }`;

// Do not modulate emissive output, headlamps, or the sharp local reflection
// a second time. Rough IBL and diffuse irradiance come from a distant probe.
const attenuate=`
 #include <lights_fragment_end>
 {
   vec3 siteP=cameraPosition+geometryPosition*mat3(viewMatrix);
   #ifdef SITE_LEAF
    vec3 siteN=geometryNormal*mat3(viewMatrix);
   #else
    vec3 siteN=nonPerturbedNormal*mat3(viewMatrix);
   #endif
   float losses=1.-skyAccess(siteP,siteN);
   #ifdef SITE_LEAF
    // Transmission of diffuse skylight through the shoots. The direct
    // beam is already scattered by lightFoliage. Neither term is emissive.
    float leafT=mix(.23,.47,foliageVolume.w)*rearAccess/8.;
    reflectedLight.indirectDiffuse*=1.-losses*vec3(.55,.51,.60);
    reflectedLight.indirectDiffuse+=material.diffuseColor*crownIrradiance*vec3(.91,1.,.64)*(leafT/PI);
   #else
    #ifdef MEASURED_SKY
     // The lower lobe of the probe sees reflected ground. The mountains
     // and buildings in the upper hemisphere cannot obscure it.
     float facing=clamp(.5+.5*siteN.y,0.,1.);
     losses*=mix(.22,1.,facing/(.19+.81*facing));
    #endif
    reflectedLight.indirectDiffuse*=1.-losses*vec3(.76,.79,.81);
   #endif
   reflectedLight.indirectSpecular*=1.-.59*losses;
 }`;

export function bakeSkyVisibility(T,renderer,scene,terrain,track,weather){
 const size=1024;
 if(renderer.capabilities.maxTextureSize<4*size||!terrain.sun)return;
 const layout=skyViews(T,track,terrain.sun);
 const daylight=weather==='clear'&&(track.circuitId!=='akina'||track.day);
 const photo=daylight?readDaySky(terrain.sky):null;
 const sectors=photo?skySectors(photo,layout):null;
 const crown=sectors?new T.Vector3(...sectors.incident)
  .multiplyScalar(scene.environmentIntensity*(terrain.sky.material.uniforms.level?.value??1)):null;
 const sky=daylight&&(terrain.climate||photo?.sheet)?cloudCover(T,track,terrain.sky,layout[0].direction,photo):null;
 const bounce=weather==='clear'&&(track.day||['ginestre','city','alpine','bayin','forest'].includes(track.circuitId)||terrain.sky?.material?.uniforms?.layerHaze)?
  groundBounce(T,renderer,track,terrain.sun,layout[0],sky):null;
 const distant=daylight&&terrain.sky&&!terrain.air?terrainSunView(T,layout[0]):null;
 // Storm volumes and compact renderers retain the original 4 by 3 atlas.
 // In clear daylight pack the sky sectors in two rows above the suns.
 const rows=distant?4:3;
 if(distant)for(let i=1;i<layout.length;i++){
  layout[i].x=(i-1)%4;
  layout[i].y=2+Math.floor((i-1)/4);
 }
 const depth=new T.DepthTexture(size*4,size*rows,T.UnsignedShortType);
 depth.compareFunction=T.LessEqualCompare;
 depth.minFilter=depth.magFilter=T.LinearFilter;
 depth.name='World / sunlight and open sky';
 const atlas=new T.WebGLRenderTarget(size*4,size*rows,{depthTexture:depth,format:T.RedFormat,depthBuffer:true});
 const {cam,size:tilesAcross}=layout[0];
 const metresToDepth=1/((cam.far-cam.near)*tilesAcross*size);
 const sunTexel=Math.max(cam.right-cam.left,cam.top-cam.bottom)/(tilesAcross*size);
 const uniforms={
  sunPixelX:{value:new T.Vector3().setFromMatrixColumn(cam.matrixWorld,0).multiplyScalar((cam.right-cam.left)*metresToDepth)},
  sunPixelY:{value:new T.Vector3().setFromMatrixColumn(cam.matrixWorld,1).multiplyScalar((cam.top-cam.bottom)*metresToDepth)},
  siteDepth:{value:depth},siteClip:{value:layout.map(v=>v.projection)},
  siteDir:{value:layout.map(({direction:d},i)=>new T.Vector4(d.x,d.y,d.z,i===0?sunTexel:(sectors?.weights[i-1]??1)))},
  siteSun:{value:track.circuitId==='akina'&&!track.day?0:weather==='clear'?.90:.35}};
 const survey=sky&&['bayin','alpine'].includes(track.circuitId)?projectSurveyClouds(T,terrain.group,sky):null;
 if(distant){
  const c=distant.cam,w=(c.right-c.left)/(2*size),h=(c.top-c.bottom)/(2*size),z=c.far-c.near;
  uniforms.terrainClip={value:distant.projection};
  uniforms.rangePitch={value:new T.Vector2(Math.max(w,h),1/z)};
  uniforms.rangePixelX={value:new T.Vector3().setFromMatrixColumn(c.matrixWorld,0).multiplyScalar(w/z)};
  uniforms.rangePixelY={value:new T.Vector3().setFromMatrixColumn(c.matrixWorld,1).multiplyScalar(h/z)};
 }
 const direct='getDirectionalLightInfo( directionalLight, directLight );';
 const patched=new WeakSet();
 function attach(m){
  if(!m?.isMeshStandardMaterial||patched.has(m))return;
  patched.add(m);
  const old=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.onBeforeCompile=function(s,r){
   old.call(this,s,r);
   if(!s.fragmentShader.includes('#include <lights_fragment_end>'))return;
   Object.assign(s.uniforms,uniforms);
   if(distant)s.defines={...s.defines,TERRAIN_SUN:1};
   if(weather==='rain'&&s.uniforms.mesaDrainage)
    s.defines={...s.defines,PASS_WET_APERTURE:1};
   // Scope the horizon to daylight. Fog lamps and headlamps must still
   // illuminate a shadowed corner even at the bottom of a ravine.
   s.fragmentShader='#define STATIC_SITE_LIGHT\n'+skyShader+'\n'+s.fragmentShader
    .replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin)
    .replace('directionalLightShadow.shadowIntensity,',
     'directionalLightShadow.shadowIntensity*localShadowWeight(vDirectionalShadowCoord[ i ]),')
    .replace(direct,direct+`
     directLight.color*=siteSunlight(cameraPosition+geometryPosition*mat3(viewMatrix),
                                    nonPerturbedNormal*mat3(viewMatrix),
     #if defined(MILL_SUN) && defined(USE_SHADOWMAP) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
      receiveShadow?localShadowWeight(vDirectionalShadowCoord[ i ])*(1.-smoothstep(12.,34.,length(geometryPosition))):0.
     #else
      0.
     #endif
     )${sky?'*cloudLight':''};`)
    .replace('#include <lights_fragment_end>',attenuate);
   // The Alpine headwall uses two additional schist samplers. As for the
   // other survey meshes, evaluate the fog lamp distribution analytically
   // so the heightfield, cliff normals and visibility atlas all stay bound.
   if(weather==='fog'&&(s.uniforms.mesaTerrain||s.uniforms.bayinCover||s.uniforms.galibierCover))
    s.fragmentShader=analyticFogBeam(s.fragmentShader);
   // Cirque additions are separate receiver meshes and do not carry
   // the base grid's coverMap. Apply the slope-aware terrain bias there
   // too. At grazing angles an exact face bias aliases into snow bands.
   const reliefTile=track.circuitId==='alpine'&&(s.uniforms.cirqueGrain||s.uniforms.galibierCover);
   if(daylight&&reliefTile)s.defines={...s.defines,GLACIAL_SLOPE:1};
   if(daylight&&(s.uniforms.coverMap||reliefTile)&&track.circuitId!=='city')
    s.defines={...s.defines,SITE_HEIGHTFIELD:1};
   if(track.circuitId==='forest'&&weather==='clear'&&
    (s.uniforms.regionalRoadWidth||s.uniforms.coverMap||s.vertexShader.includes('paintEdge')))
    s.defines={...s.defines,MILL_SUN:1};
   if(sectors)s.defines={...s.defines,MEASURED_SKY:1};
   if(crown&&s.fragmentShader.includes('varying vec4 foliageVolume;')){
    s.defines={...s.defines,SITE_LEAF:1};
    s.uniforms.crownIrradiance={value:crown};
   }
   if(sky)applyCover(s,sky,survey?.has(m));
   if(bounce)bounce.attach(s,m);
  };
  m.customProgramCacheKey=()=>key+'|site-visibility/'+weather+(track.circuitId==='forest'&&weather==='clear'?'|alder-near-sun':'')+(distant?'|terrain-sun':'')+(sectors?'|measured-sky':'')+(sky?'|projected-clouds':'')+(bounce?'|ground-return':'');
  m.needsUpdate=true;
 }
 function capture(){
  const survey=surveyScene(T,terrain,track),previous=renderer.getRenderTarget(),auto=renderer.autoClear;
  try{
   renderer.autoClear=false;
   atlas.viewport.set(0,0,atlas.width,atlas.height);
   renderer.setRenderTarget(atlas);renderer.clear();
   for(const {x,y,size:n,cam} of layout){
    atlas.viewport.set(x*size,y*size,n*size,n*size);
    renderer.setRenderTarget(atlas);
    renderer.render(survey.scene,cam);
   }
   if(distant&&selectTerrainCasters(survey.scene)){
    atlas.viewport.set(2*size,0,2*size,2*size);
    renderer.setRenderTarget(atlas);
    renderer.render(survey.scene,distant.cam);
   }
   bounce?.capture(survey);
  }finally{
   renderer.setRenderTarget(previous);renderer.autoClear=auto;
   survey.dispose();
  }
  scene.traverse(o=>{if(Array.isArray(o.material))o.material.forEach(attach);else attach(o.material);});
 }
 return {capture,depth,clip:layout[0].projection,direction:layout[0].direction,dispose(){bounce?.dispose();sky?.texture.dispose();atlas.dispose();}};
}
