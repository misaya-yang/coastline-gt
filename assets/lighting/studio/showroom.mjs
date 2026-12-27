import {decodeProbe} from '../automotive-light.mjs';
import {coastalTexture} from '../../terrain/coastal-scans.mjs';
import {createStudioAreaShadow,STUDIO_SHADOW_SPAN} from './area-shadow.mjs';
import {buildStudioHall,STUDIO_FLOOR_SIZE} from './hall.mjs';
import {createStudioFloorReflection} from './floor-reflection.mjs';
import {createStudioSpecular,studioCeilingStrip} from './specular-panels.mjs';
import {loadFabrication} from './fabrication.mjs';

const capturedLight=new URL('./studio-small-09.rgbe.gz',import.meta.url);
const panels=[
  {center:[-2.04,5.05,.88],width:4.98,length:8.87,tilt:1.09,radiance:[4.10,3.90,3.59]},
  {center:[4.18,4.01,-.54],width:1.52,length:7.68,tilt:-2.29,radiance:[1.71,1.53,1.22]}
];

function materialForStudio(T,shadow,reflection,small,light) {
  const scan={value:null},relief={value:null};
  const floor=new T.MeshStandardMaterial({
    name:'Showroom / satin sealed concrete',
    color:light?0x666967:0x353838,roughness:.68,metalness:0,envMapIntensity:.49
  });
  floor.userData.setMaps=(color,packed)=>{
    scan.value=color;relief.value=packed;floor.needsUpdate=true;
  };
  floor.customProgramCacheKey=()=>'studio-concrete-'+Boolean(scan.value)+Number(small);
  floor.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      studioBlocked: {value:shadow.texture},studioActive:shadow.active,studioPatch:shadow.contact,
      studioSpan:{value:new T.Vector2(...STUDIO_SHADOW_SPAN)},
      studioKey:{value:new T.Vector3(...panels[0].center)},
      studioReflection:{value:reflection.texture},studioProjection:{value:reflection.matrix}
    });
    if(scan.value)Object.assign(shader.uniforms,{studioConcrete:scan,studioSurface:relief});
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vCyc;varying vec4 studioRefUv;uniform mat4 studioProjection;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCyc=position;studioRefUv=studioProjection*vec4(position,1.);');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec3 vCyc;
varying vec4 studioRefUv;
uniform sampler2D studioBlocked;
uniform sampler2D studioReflection;
uniform vec2 studioSpan;
uniform vec4 studioPatch[4];
uniform vec3 studioKey;
uniform float studioActive;
${scan.value?'uniform sampler2D studioConcrete,studioSurface;':''}
`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec2 metre=vCyc.xz;
vec2 scanP=mat2(.936,-.352,.352,.936)*metre/2.10;
float baseTone=.95+.031*sin(metre.x*.73+metre.y*.21)+.033*cos(metre.y*.35-metre.x*.29);
vec2 saw=mat2(.964,.267,-.267,.964)*metre;
// In the Blender hall's own coordinates the floor meets four 17.5 cm
// projecting plinths. Fade the room bounce into this inside corner, not
// across a fixed screen-space strip that would travel with the camera.
vec2 wall=vec2(15.2,16.)-abs(saw);
float wallGap=min(wall.x,wall.y)-.175;
float wallLight=.35+.34*smoothstep(-.04,.38,wallGap)+.31*smoothstep(0.,2.5,wallGap);
float seam=abs(mod(saw.x+4.52,9.04)-4.52);
float bay=abs(mod(saw.y+4.18,8.36)-4.18);
float joints=(1.-smoothstep(.008,.018+fwidth(seam),seam))*smoothstep(2.6,4.5,abs(saw.y));
float bayJoint=(1.-smoothstep(.008,.017+fwidth(bay),bay))*smoothstep(2.4,4.3,abs(saw.x));
diffuseColor.rgb*=baseTone-.128*max(joints,bayJoint);
${scan.value?`vec3 measured=texture2D(studioConcrete,scanP).rgb;
float grain=dot(measured,vec3(.2126,.7152,.0722));
diffuseColor.rgb*=clamp(.81+grain*.78,.85,1.16);`:''}
`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${scan.value?`vec3 relief=texture2D(studioSurface,scanP).rgb;
roughnessFactor=mix(roughnessFactor,.41+relief.b*.45,.48);`:''}
`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
${scan.value&&!small?`float nAmt=.115*(1.-smoothstep(10.,23.,length(vViewPosition)));
vec2 slope=mat2(.936,.352,-.352,.936)*(relief.rg*2.-1.);
normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*nAmt);`:''}
`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
vec2 uv=vCyc.xz/studioSpan+.5;
float a=texture2D(studioBlocked,uv).r;
float b=texture2D(studioBlocked,uv+vec2(.00225,.00155)).r;
float c=texture2D(studioBlocked,uv-vec2(.00225,.00155)).r;
float block=(a*.72+(b+c)*.14)*studioActive;
// Resolve the last few centimetres of occlusion at each loaded tyre.
 // The large visibility map only has one texel per 26-54 mm. An analytic
 // casing cross-section also occludes light and the floor reflection.
 float rubber=0.;
 if(abs(metre.x)<1.65&&abs(metre.y)<2.2&&studioActive>.5){
  for(int i=0;i<4;i++){
   vec4 wheel=studioPatch[i];
   vec2 d=abs(metre-wheel.xy)-wheel.zw;
   vec2 outside=max(vec2(0.),d+vec2(.028,.012));
   vec2 spread=outside/vec2(.083,.147);
   float edge=length(spread);
   float penumbra=(1.-smoothstep(.2,2.6,edge));
   rubber=max(rubber,step(.014,wheel.w)*penumbra*penumbra);
  }
 }
 float contact=block*block;
vec3 distanceToKey=studioKey-vCyc;
float falloff=clamp((studioKey.y*studioKey.y+14.)/(dot(distanceToKey,distanceToKey)+14.),.06,1.);
reflectedLight.directDiffuse *= (1.-.92*block)*(.14+.86*falloff)*wallLight;
reflectedLight.indirectDiffuse *= (1.-.42*block-.25*contact)*(.55+.45*falloff)*wallLight;
reflectedLight.indirectSpecular *= (1.-.77*block)*.81*wallLight;
reflectedLight.directSpecular *= (1.-.95*block)*wallLight;
vec2 refUV=studioRefUv.xy/studioRefUv.w;
float border=smoothstep(0.,.035,min(min(refUV.x,1.-refUV.x),min(refUV.y,1.-refUV.y)));
float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float polishedArea=1.-smoothstep(6.8,14.5,length(metre));
float reflectance=.038+.12*grazing*grazing;
// Close to the tyres there is little space for reflected rays to spread.
// Let the reflection broaden towards the foreground, using the mip chain
// of the existing planar target rather than blurring the whole floor.
float beyond=length(max(abs(metre)-vec2(.97,2.1),vec2(0.)));
float blur=roughnessFactor*(2.75+2.5*smoothstep(.08,1.9,beyond));
vec3 echo=texture2D(studioReflection,refUV,blur).rgb;
float glare=max(0.,max(echo.r,max(echo.g,echo.b))-.38);
echo/=1.+.52*glare;
reflectedLight.indirectSpecular+=echo*border*polishedArea*reflectance*(1.-.38*block)*studioActive;
reflectedLight.directDiffuse*=1.-.76*rubber;
reflectedLight.indirectDiffuse*=1.-.91*rubber;
reflectedLight.directSpecular*=1.-.85*rubber;
reflectedLight.indirectSpecular*=1.-.95*rubber;
`);
  };
  return floor;
}

function diffusionPanel(T,p) {
  const geometry=new T.PlaneGeometry(Math.hypot(p.width,p.tilt),p.length);
  const angle=Math.atan2(p.tilt,p.width);
  geometry.rotateX(Math.PI/2);
  geometry.rotateZ(angle);
  const color=new T.Color(...p.radiance);
  const material=new T.ShaderMaterial({
    side:T.FrontSide,toneMapped:false,uniforms:{radiance:{value:color}},
    vertexShader:'varying vec2 vPanel;void main(){vPanel=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 vPanel;uniform vec3 radiance;
      void main(){
        vec2 p=abs(vPanel*2.-1.);
        float trim=1.-.79*smoothstep(.66,1.,max(p.x,p.y));
        float fabric=.93+.10*exp(-2.8*dot(p,p));
        gl_FragColor=vec4(radiance*trim*fabric,1.);
      }
    `
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.position.fromArray(p.center);
  return mesh;
}

async function photographicLight(T,signal) {
  const response=await fetch(capturedLight,{signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])});
  if(!response.ok)throw Error('Photographic studio light '+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer());
  const raw=bytes[0]===31&&bytes[1]===139
    ?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    :bytes;
  const tex=decodeProbe(T,raw);
  tex.name='Studio Small 09 / Sergej Majboroda / CC0';
  return tex;
}

export function createShowroomStudio(T,renderer,scene,makeProbe,{small=false,light=false}={}) {
  const previousBackground=scene.background,previousEnvironment=scene.environment;
  const background=new T.Color(light?0x525654:0x21292d);
  scene.background=background;
  const rig=new T.Scene();
  const ambient=new T.Color(.15,.16,.17);
  rig.background=ambient;
  const lighting=new T.Group();
  lighting.name='Showroom / isolated photography rig';
  scene.add(lighting);
  const geometricHall=buildStudioHall(T,lighting,rig,{light});
  for(const panel of panels){
    rig.add(diffusionPanel(T,{...panel,radiance:panel.radiance.map(channel=>channel*.59)}));
    lighting.add(diffusionPanel(T,panel));
  }
  lighting.add(studioCeilingStrip(T));
  const shadow=createStudioAreaShadow(T,renderer,panels,small);
  const reflection=createStudioFloorReflection(T,renderer,{small});
  const specular=createStudioSpecular(T);
  const slab=new T.PlaneGeometry(...STUDIO_FLOOR_SIZE).rotateX(-Math.PI*.5);
  const floor=new T.Mesh(slab,materialForStudio(T,shadow,reflection,small,light));
  floor.name='Showroom / polished concrete and live contact reflection';
  floor.onBeforeRender=(_,world,camera)=>reflection.update(world,camera,floor);
  lighting.add(floor);
  const hemi=new T.HemisphereLight(0xf3f3ef,0x3f4347,.39);
  lighting.add(hemi);
  // A modest resolved key also provides shadowing on the car itself. The
  // broad studio panels supply most reflected light. The cove receives the
  // area-averaged shadow independently from car-to-car shadow mapping.
  const key=new T.DirectionalLight(0xfff1e5,1.37);
  key.position.fromArray(panels[0].center);
  key.castShadow=true;
  key.shadow.mapSize.set(small?512:1024,small?512:1024);
  Object.assign(key.shadow.camera,{left:-3.66,right:3.66,top:3.66,bottom:-3.66,near:.25,far:14});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.018;key.shadow.bias=-.00044;key.shadow.radius=2;
  key.shadow.autoUpdate=false;
  lighting.add(key,key.target);
  const rim=new T.DirectionalLight(0xffe5c4,.69);
  rim.position.fromArray(panels[1].center);lighting.add(rim);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  let capture=null,probe=null,model=null,pending=null,dirty=false,disposed=false,contextLost=false;
  const assets=new AbortController(),concrete=[];

  function loseContext() {
    if(disposed||contextLost)return;
    contextLost=true;
    // Detach the target's old renderer listeners before Three initializes
    // the replacement context. Its CPU-side source can rebuild the probe.
    if(probe){
      if(scene.environment===probe.texture)scene.environment=previousEnvironment;
      probe.dispose();probe=null;
    }
  }

  function restore(contextRestored=true) {
    if(disposed||contextLost&&!contextRestored)return;
    if(contextRestored)contextLost=false;
    const bake=makeProbe();
    try {
      rig.background=capture||ambient;
      const next=bake.fromScene(rig,.033,.1,24,{size:small?64:128});
      scene.environment=next.texture;
      scene.environmentIntensity=1.0;
      probe?.dispose();
      probe=next;
    } finally {
      bake.dispose();
    }
    if(contextRestored){
      dirty=!!model;key.shadow.needsUpdate=true;reflection.invalidate();
    }
  }
  restore();
  function load(ready) {
    if(disposed)return Promise.resolve([]);
    if(pending)return pending;
    // Architectural detail can arrive independently of the first live car.
    // If optional data fails, the existing shell remains in and around view.
    loadFabrication(T,{small,light,signal:assets.signal}).then(hall=>{
      if(!hall)return;
      if(disposed){
        for(const mesh of hall.children){mesh.geometry.dispose();mesh.material.dispose();}
        return;
      }
      lighting.add(hall);geometricHall.visible=false;
      reflection.invalidate();ready();
    }).catch(error=>{if(!disposed)console.warn('Optional showroom structure unavailable:',error.message);});
    // Interactive fallback is already lit. All network failures keep it
    // usable, including a context loss during texture decode.
    const probeTask=photographicLight(T,assets.signal).then(tex=>{
      if(disposed){tex.dispose();return;}
      capture=tex;
      if(!contextLost&&!renderer.getContext().isContextLost())restore(false);
      reflection.invalidate();
      ready();
    }).catch(e=>{if(!disposed)console.warn('Optional showroom HDRI unavailable:',e.message);});
    const finishTask=Promise.allSettled([
      coastalTexture(T,'regions/city-albedo.webp',true,true),
      coastalTexture(T,'regions/city-relief.webp',false,true)
    ]).then(results=>{
      const loaded=results.filter(result=>result.status==='fulfilled').map(result=>result.value);
      const error=results.find(result=>result.status==='rejected');
      if(disposed||error){
        for(const tex of loaded)tex.dispose();
        if(!disposed)console.warn('Optional showroom surface unavailable:',error.reason.message);
        return;
      }
      concrete.push(...loaded);
      floor.material.userData.setMaps(...loaded);reflection.invalidate();ready();
    });
    pending=Promise.all([probeTask,finishTask]);
    return pending;
  }
  function setCar(root) {
    if(disposed)return;
    model=root;dirty=!!root;reflection.invalidate(!!root);specular.mount(root);
    if(!root)shadow.active.value=0;
    key.shadow.needsUpdate=true;
  }
  function prepare() {
    if(!dirty)return;
    dirty=false;
    shadow.bake(model);
    key.shadow.needsUpdate=true;
  }
  async function compileAsync(camera,current) {
    if(disposed||contextLost||!current())return;
    const programs=new Set();
    const compile=(view,mirror=false)=>{
      // Compile the meshes actually drawn by this camera. The scene supplies
      // the lights and environment without including parked or hidden cars.
      const subject={traverse:visit=>scene.traverseVisible(object=>{
        if(object.isMesh&&(!mirror||object!==floor))visit(object);
      }),traverseVisible(){}};
      for(const material of renderer.compile(subject,view,scene)){
        for(const program of renderer.properties.get(material).programs?.values()??[])programs.add(program);
      }
    };
    camera.updateMatrixWorld();
    compile(camera);
    reflection.compile(camera,view=>compile(view,true));
    const deadline=performance.now()+4500;
    // Three's compileAsync polls each material's mutable currentProgram and
    // leaves uniform reflection until the first render. Keep both program
    // variants and stop polling on selection changes or context loss.
    while(programs.size&&current()&&!disposed&&performance.now()<deadline){
      const budget=performance.now()+5;
      for(const program of programs){
        if(!program.program||program.isReady()){
          if(program.program)program.getUniforms();
          programs.delete(program);
        }
        if(performance.now()>budget)break;
      }
      if(programs.size)await new Promise(requestAnimationFrame);
    }
  }
  function invalidateAppearance(){if(!disposed){specular.mount(model);reflection.invalidate();}}
  function dispose() {
    if(disposed)return;
    disposed=true;dirty=false;model=null;
    assets.abort();
    specular.dispose();reflection.dispose();shadow.dispose();key.shadow.dispose();
    if(scene.environment===probe?.texture)scene.environment=previousEnvironment;
    if(scene.background===background)scene.background=previousBackground;
    probe?.dispose();capture?.dispose();
    for(const texture of concrete)texture.dispose();
    const geometries=new Set(),materials=new Set();
    for(const stage of [lighting,rig])stage.traverse(object=>{
      if(!object.isMesh)return;
      geometries.add(object.geometry);materials.add(object.material);
    });
    for(const geometry of geometries)geometry.dispose();
    for(const material of materials)material.dispose();
    lighting.removeFromParent();lighting.clear();rig.clear();
  }
  return {load,loseContext,restore,setCar,prepare,compileAsync,invalidateAppearance,dispose};
}
