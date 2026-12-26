// A transient layer on the registered regional daylight. Keep the original
// camera, sun bearing and baked visibility. The overcast plate is also the
// light source for the wet road and car, including when the car is stopped.
import {loadRainPlate} from './regional-rain.mjs';

const mix=(a,b,k)=>a+(b-a)*k;
const vertexShader=`
 varying vec3 direction;
 void main(){
  direction=position;
  vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=clip.xyww;
 }`;
const fragmentShader=`
 varying vec3 direction;
 uniform sampler2D rainSky;
 uniform vec4 registration;
 uniform vec3 horizon,ground;
 uniform float skyTime,coverage,airDepth;
 void main(){
  vec3 ray=normalize(direction);
  vec3 up=normalize(ray-vec3(registration.z,0.,registration.w)*skyTime*.00013);
  vec2 polar=vec2(atan(up.z,up.x)*.159154943+.5+registration.x,
                  asin(clamp(up.y,0.,1.))*.636619772);
  vec3 sky=(exp2(texture2D(rainSky,polar).rgb*7.6)-1.)*.2*registration.y;
  #ifdef NIGHT_FRONT
   sky=mix(sky,sky.b*vec3(.49,.78,1.18),.91);
  #endif
  // The advancing edge travels with the wind rather than uniformly
  // greying the sky. Dense cloud closes the sunlit opening last.
  float thickness=dot(sky,vec3(.2126,.7152,.0722))/registration.y;
  float edge=dot(ray.xz,normalize(registration.zw))*.31
            +.17*(smoothstep(.11,.60,thickness)-.5);
  float cloud=smoothstep(0.,1.,coverage+4.*coverage*(1.-coverage)*edge);
  // A low sightline to the cloud base crosses the same aerosol as
  // a neighbouring hillside. Fade the cloud contrast with optical path
  // to avoid a solid pale ridge cut against a dark, unattenuated sky.
  float path=exp(-airDepth/max(.025,ray.y));
  vec3 light=mix(horizon,sky,smoothstep(-.004,.19,ray.y)*path);
  gl_FragColor=vec4(mix(ground,light,smoothstep(-.14,.003,ray.y)),cloud);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

// Pre-filter two endpoints exactly once. One small linear atlas blend during
// a transition costs no extra samplers in car/terrain programs. This matters
// for highland PBR meshes that already occupy all 16 fragment texture units.
function filteredSky(T,renderer,scene,dome){
 const dry=scene.environment;
 if(dry?.mapping!==T.CubeUVReflectionMapping||!dry.isRenderTargetTexture||
    !renderer.extensions.has('EXT_color_buffer_float'))return;
 const {width,height}=dry.image;
 const overcast=new T.Scene(),generator=new T.PMREMGenerator(renderer);
 const cloud=new T.Mesh(dome.geometry,new T.ShaderMaterial({
  uniforms:{...dome.material.uniforms,coverage:{value:1}},defines:dome.material.defines,
  vertexShader,fragmentShader,side:T.BackSide,blending:T.NoBlending,depthWrite:false
 }));
 cloud.frustumCulled=false;
 overcast.add(cloud);
 let wet;
 try{wet=generator.fromScene(overcast,0,.1,20,{size:height/4});}
 finally{cloud.material.dispose();generator.dispose();}
 if(wet.width!==width||wet.height!==height){wet.dispose();return;}
 const atlas=new T.WebGLRenderTarget(width,height,{type:dry.type,depthBuffer:false});
 atlas.texture.mapping=T.CubeUVReflectionMapping;
 atlas.texture.name='Weather / interpolated sky radiance';
 const amount={value:-1};
 const plane=new T.PlaneGeometry(2,2),camera=new T.OrthographicCamera();
 const material=new T.ShaderMaterial({
  depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false,
  uniforms:{sunny:{value:dry},cloudy:{value:wet.texture},amount},
  vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 v;uniform sampler2D sunny,cloudy;uniform float amount;
   void main(){gl_FragColor=mix(texture2D(sunny,v),texture2D(cloudy,v),amount);}`
 });
 const quad=new T.Mesh(plane,material);
 quad.frustumCulled=false;
 return {
  set(k){
   if(k===amount.value||(Math.abs(k-amount.value)<.012&&k!==0&&k!==1))return;
   const current=renderer.getRenderTarget();
   amount.value=k;
   try{renderer.setRenderTarget(atlas);renderer.render(quad,camera);}
   finally{renderer.setRenderTarget(current);}
   scene.environment=atlas.texture;
  },
  dispose(){
   if(scene.environment===atlas.texture)scene.environment=dry;
   wet.dispose();atlas.dispose();plane.dispose();material.dispose();
  }
 };
}

// The calibrated road has its own drainage shader. Gravel, exposed ground
// and line paint retain a thinner film and should not become mirrors.
function bindAbsorbentSurfaces(track,terrain){
 const porous={value:0},patched=new Set();
 function layer(mesh){
  const m=mesh.material;
  if(!m?.isMeshStandardMaterial||patched.has(m)||m.transparent)return;
  const loose=['packedGravel','gravel'].includes(mesh.userData.drivingSurface)||
   mesh.name.startsWith('Branch embankment /')||/verge gravel|gravel shoulder/i.test(mesh.name);
  const paint=/gypsum-white paint|stencilled hill-climb|timing paint|amber central paint/i.test(mesh.name);
  const land=!!(m.userData.vergeScan||m.userData.yunlingCanopy||m.userData.flow||m.userData.shoreTile);
  if(!loose&&!paint&&!land)return;
  patched.add(m);
  const before=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.onBeforeCompile=function(shader,r){
   before.call(this,shader,r);
   if(shader.uniforms.mesaDrainage)return;
   shader.uniforms.poreWater=porous;
   shader.fragmentShader='uniform float poreWater;\n'+shader.fragmentShader.replace(
    '#include <lights_physical_fragment>',`
    float wetSlope=abs((normal*mat3(viewMatrix)).y);
    float absorb=poreWater*(.62+.38*wetSlope);
    ${land?'absorb*=1.-.82*smoothstep(.39,.69,diffuseColor.g);':''}
    diffuseColor.rgb*=1.-${paint?'.16':loose?'.36':'.25'}*absorb;
    roughnessFactor=mix(roughnessFactor,min(roughnessFactor,${paint?'.40':loose?'.66':'.72'}),absorb);
    #include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey=()=>key+'|absorbed-'+(paint?'paint':loose?'grit':'ground');
  m.needsUpdate=true;
 }
 terrain.group.traverse(layer);track.root.traverse(layer);
 return porous;
}

export async function prepareFront(T,renderer,scene,terrain,track,id,heightAir,profile,mesa){
 const photo=await loadRainPlate(T,id,{fallback:true});
 const horizon=new T.Color().setRGB(...photo.horizon);
 const uniforms={
  rainSky:{value:photo.map},registration:{value:new T.Vector4(photo.azimuth,photo.intensity,...photo.wind)},
  ground:{value:new T.Color().setRGB(...photo.soil)},horizon:{value:horizon.clone()},
  skyTime:{value:0},coverage:{value:0},airDepth:{value:.11}
 };
 const dome=new T.Mesh(new T.BoxGeometry(4,4,4),new T.ShaderMaterial({
  uniforms,vertexShader,fragmentShader,defines:id==='akina'?{NIGHT_FRONT:1}:{},
  side:T.BackSide,depthTest:true,depthWrite:false,fog:false,
  // Draw over the existing sky only, behind the opaque depth buffer.
  // Preserve the HDR alpha channel reserved for water film confidence.
  blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
  blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor
 }));
 dome.frustumCulled=false;dome.renderOrder=10001;
 dome.name='Weather / passing regional cloud bank';
 scene.add(dome);
 const sun=terrain.sun,fill=terrain.group.getObjectByProperty('isHemisphereLight',true);
 const sea=terrain.sea?.material?.uniforms;
 if(sea?.coastShower){
  sea.coastShower.value.copy(uniforms.registration.value);
  sea.coastRainHorizon.value.copy(horizon);
  sea.coastFrontClock=uniforms.skyTime;
  sea.coastStormPlate=uniforms.rainSky;
  terrain.sea.material.defines.COAST_FRONT=1;
 }
 const keyTint=new T.Color().setRGB(...profile.tint),fillTint=new T.Color().setRGB(...profile.sky);
 const ground=new T.Color().setRGB(...profile.soil);
 let base,air,probe,porous;
 function prepare(){
  probe?.dispose();
  // WebGL context restoration must not sample the current storm as the
  // dry endpoint. The lighting references survive context loss.
  base??={
   sun:sun.color.clone(),key:sun.intensity,shadow:sun.shadow.intensity,
   bounce:fill.color.clone(),ground:fill.groundColor.clone(),fill:fill.intensity,
   exposure:renderer.toneMappingExposure,ibl:scene.environmentIntensity,
   fog:scene.fog.color.clone(),density:scene.fog.density
  };
  air??=heightAir.changingAir();
  porous??=bindAbsorbentSurfaces(track,terrain);
  try{
   probe=filteredSky(T,renderer,scene,dome);
   probe?.set(0);
  }catch(error){
   probe?.dispose();probe=null;
   console.warn('Using the base reflection probe during the shower',error);
  }
 }
 function update(s,calm){
  if(!base)return;
  dome.visible=s.cloudCover>.0001;
  const cover=s.cloudCover,mist=s.fogBank,rain=s.precipitation;
  const scatter=cover+.45*mist*(1-cover);
  const key=1-(1-cover)*(1-cover);
  const depth=photo.density*cover+.00082*rain+.0032*mist;
  uniforms.skyTime.value=calm?0:s.weatherTime;
  uniforms.coverage.value=cover;
  uniforms.airDepth.value=Math.min(.42,(base.density+depth)*photo.scale);
  uniforms.horizon.value.copy(horizon).multiplyScalar(1+.22*mist);
  air(scatter,uniforms.horizon.value,depth,photo.scale*(1-.44*mist),mist,photo.wind,uniforms.skyTime.value);
  porous.value=s.roadFilm;
  probe?.set(cover);
  sun.color.copy(base.sun).lerp(keyTint,key);
  // Keep the original sun direction so shadows never rotate with the
  // front. Divide by its elevation to conserve horizontal irradiance.
  const solar=(sun.position.y-sun.target.position.y)/Math.max(1,sun.position.distanceTo(sun.target.position));
  const overcastKey=Math.min(profile.key*profile.direction[1]/Math.max(.25,solar),1.05);
  sun.intensity=mix(base.key,overcastKey,key);
  sun.shadow.intensity=mix(base.shadow,.34,key);
  fill.intensity=mix(base.fill,profile.fill,scatter);
  fill.color.copy(base.bounce).lerp(fillTint,scatter);
  fill.groundColor.copy(base.ground).lerp(ground,scatter);
  scene.environmentIntensity=mix(base.ibl,probe?profile.intensity:.71*base.ibl,cover);
  scene.fog.color.copy(base.fog).lerp(uniforms.horizon.value,scatter);
  scene.fog.density=base.density+depth;
  if(!mesa)renderer.toneMappingExposure=base.exposure*(1+.064*scatter-.036*mist);
  if(sea?.stormWind)sea.stormWind.value=cover;
 }
 return {prepare,update,dispose(){probe?.dispose();},
  inspect:()=>({filtered:!!probe,extinction:heightAir.mainDensity.value,sun:sun.intensity,
   fill:fill.intensity,exposure:renderer.toneMappingExposure,skyMix:uniforms.coverage.value})};
}
