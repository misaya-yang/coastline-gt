import {decodeProbe} from '../automotive-light.mjs';
import {coastalTexture} from '../../terrain/coastal-scans.mjs';
import {createStudioAreaShadow,STUDIO_SHADOW_SPAN} from './area-shadow.mjs';

const capturedLight=new URL('./studio-small-09.rgbe.gz',import.meta.url);
const panels=[
  {center:[-2.34,5.65,1.12],width:4.16,length:8.35,tilt:.92,radiance:[2.94,2.77,2.54]},
  {center:[3.55,4.32,-2.22],width:1.90,length:6.52,tilt:-1.14,radiance:[1.10,1.28,1.47]}
];

function cyclorama(T) {
  const positions=[],normals=[],indices=[];
  const sections=96,radius=15.4,sweep=3.65,floorY=-.012;
  const rings=[[0,floorY,0],[radius,floorY,0]];
  for(let j=1;j<=12;j++) {
    const a=j*Math.PI/24;
    rings.push([radius+sweep*Math.sin(a),floorY+sweep*(1-Math.cos(a)),a]);
  }
  rings.push([radius+sweep,11,Math.PI/2]);
  for(const [r,y,slope] of rings) for(let i=0;i<sections;i++) {
    const a=i/sections*Math.PI*2;
    positions.push(r*Math.cos(a),y,r*Math.sin(a));
    normals.push(-Math.sin(slope)*Math.cos(a),Math.cos(slope),-Math.sin(slope)*Math.sin(a));
  }
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<sections;i++) {
    const a=j*sections+i,b=j*sections+(i+1)%sections,c=a+sections,d=b+sections;
    indices.push(a,b,d,a,d,c);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function materialForStudio(T,shadow,small) {
  const scan={value:null},relief={value:null};
  const floor=new T.MeshStandardMaterial({
    name:'Showroom / painted concrete sweeping up the cove',
    color:0x565a5f,roughness:.81,metalness:0,envMapIntensity:.74
  });
  floor.userData.setMaps=(color,packed)=>{
    scan.value=color;relief.value=packed;floor.needsUpdate=true;
  };
  floor.customProgramCacheKey=()=>'studio-cove-'+Boolean(scan.value)+Number(small);
  floor.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      studioBlocked: {value:shadow.texture},studioActive:shadow.active,
      studioSpan:{value:new T.Vector2(...STUDIO_SHADOW_SPAN)},
      studioKey:{value:new T.Vector3(...panels[0].center)}
    });
    if(scan.value)Object.assign(shader.uniforms,{studioConcrete:scan,studioSurface:relief});
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vCyc;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCyc=position;');
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
varying vec3 vCyc;
uniform sampler2D studioBlocked;
uniform vec2 studioSpan;
uniform vec3 studioKey;
uniform float studioActive;
${scan.value?'uniform sampler2D studioConcrete,studioSurface;':''}
`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec2 metre=vCyc.xz;
vec2 scanP=mat2(.936,-.352,.352,.936)*metre/2.10;
float horizontal=1.-smoothstep(.014,.44,vCyc.y);
// Leveled matte paint blurs the caster's footprint. The real substrate
// stays behind near aggregate detail and fades out up the cove wall.
float baseTone=.92+.042*sin(metre.x*.73+metre.y*.21)+.053*cos(metre.y*.35-metre.x*.29);
float wallTone=mix(.69,.85,smoothstep(-2.,7.,vCyc.y));
float wear=(.48+.52*sin(metre.y*.701+cos(metre.x*.42)*.46))*.058;
float joints=1.-smoothstep(.004,.014+fwidth(metre.x),abs(abs(metre.x)-5.38));
joints*=1.-smoothstep(.28,.75,sin(metre.y*.69)*.49+.40);
diffuseColor.rgb*=mix(wallTone,baseTone-wear-.046*joints,horizontal);
${scan.value?`vec3 measured=texture2D(studioConcrete,scanP).rgb;
float grain=dot(measured,vec3(.2126,.7152,.0722));
diffuseColor.rgb*=mix(1.,clamp(.762+grain*.90,.84,1.16),horizontal*.70);`:''}
`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${scan.value?`vec3 relief=texture2D(studioSurface,scanP).rgb;
roughnessFactor=mix(roughnessFactor,.50+relief.b*.46,horizontal*.46);`:''}
`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
${scan.value&&!small?`float nAmt=horizontal*.166*(1.-smoothstep(10.,23.,length(vViewPosition)));
vec2 slope=mat2(.936,.352,-.352,.936)*(relief.rg*2.-1.);
normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y)*nAmt);`:''}
`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
vec2 uv=vCyc.xz/studioSpan+.5;
float a=texture2D(studioBlocked,uv).r;
float b=texture2D(studioBlocked,uv+vec2(.00225,.00155)).r;
float c=texture2D(studioBlocked,uv-vec2(.00225,.00155)).r;
float block=(a*.64+(b+c)*.18)*studioActive*horizontal;
float contact=block*block;
vec3 distanceToKey=studioKey-vCyc;
float falloff=clamp((studioKey.y*studioKey.y+14.)/(dot(distanceToKey,distanceToKey)+14.),.06,1.);
reflectedLight.directDiffuse *= (1.-.92*block)*(.23+.77*falloff);
reflectedLight.indirectDiffuse *= (1.-.42*block-.25*contact)*(.78+.22*falloff);
reflectedLight.indirectSpecular *= 1.-.84*block;
reflectedLight.directSpecular *= 1.-.95*block;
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

async function photographicLight(T) {
  const response=await fetch(capturedLight,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Photographic studio light '+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer());
  const raw=bytes[0]===31&&bytes[1]===139
    ?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    :bytes;
  const tex=decodeProbe(T,raw);
  tex.name='Studio Small 09 / Sergej Majboroda / CC0';
  return tex;
}

export function createShowroomStudio(T,renderer,scene,makeProbe,{small=false}={}) {
  scene.background=new T.Color(0x343c44);
  const rig=new T.Scene();
  const ambient=new T.Color(.26,.238,.224);
  rig.background=ambient;
  for(const panel of panels)rig.add(diffusionPanel(T,panel));
  const shadow=createStudioAreaShadow(T,renderer,panels,small);
  const floor=new T.Mesh(cyclorama(T),materialForStudio(T,shadow,small));
  floor.name='Showroom / matte concrete cyclorama';
  scene.add(floor);
  const hemi=new T.HemisphereLight(0xf2f1ed,0x434953,.58);
  scene.add(hemi);
  // A modest resolved key also provides shadowing on the car itself. The
  // broad studio panels supply most reflected light. The cove receives the
  // area-averaged shadow independently from car-to-car shadow mapping.
  const key=new T.DirectionalLight(0xfff2e1,1.47);
  key.position.fromArray(panels[0].center);
  key.castShadow=true;
  key.shadow.mapSize.set(small?512:1024,small?512:1024);
  Object.assign(key.shadow.camera,{left:-3.66,right:3.66,top:3.66,bottom:-3.66,near:.25,far:14});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.018;key.shadow.bias=-.00044;key.shadow.radius=2;
  key.shadow.autoUpdate=false;
  scene.add(key,key.target);
  const rim=new T.DirectionalLight(0xe6eeff,.48);
  rim.position.fromArray(panels[1].center);scene.add(rim);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  let capture=null,probe=null,model=null,dirty=false;

  function restore(contextRestored=true) {
    const bake=makeProbe();
    try {
      rig.background=capture||ambient;
      const next=bake.fromScene(rig,.049,.1,20,{size:small?64:128});
      scene.environment=next.texture;
      scene.environmentIntensity=1.0;
      probe?.dispose();
      probe=next;
    } finally {
      bake.dispose();
    }
    if(contextRestored){
      dirty=!!model;key.shadow.needsUpdate=true;
    }
  }
  restore();
  function load(ready) {
    // Interactive fallback is already lit. All network failures keep it
    // usable, including a context loss during texture decode.
    const probeTask=photographicLight(T).then(tex=>{
      capture=tex;
      if(!renderer.getContext().isContextLost())restore(false);
      ready();
    }).catch(e=>console.warn('Optional showroom HDRI unavailable:',e.message));
    const finishTask=Promise.all([
      coastalTexture(T,'regions/city-albedo.webp',true,true),
      coastalTexture(T,'regions/city-relief.webp',false,true)
    ]).then(([a,b])=>{
      floor.material.userData.setMaps(a,b);ready();
    }).catch(e=>console.warn('Optional showroom surface unavailable:',e.message));
    return Promise.all([probeTask,finishTask]);
  }
  function setCar(root) {
    model=root;dirty=!!root;
    if(!root)shadow.active.value=0;
    key.shadow.needsUpdate=true;
  }
  function prepare() {
    if(!dirty)return;
    dirty=false;
    shadow.bake(model);
    key.shadow.needsUpdate=true;
  }
  return {load,restore,setCar,prepare};
}
