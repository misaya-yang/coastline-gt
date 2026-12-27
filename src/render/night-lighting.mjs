import {roadSupport,roadAhead} from '../world/road-network.mjs';
// Selective practical lighting. Static pools are vertex-baked into the actual
// track. The moving projectors light the same surfaces as the rest of the scene.
import {createAkinaHeadlamps,roadScatter} from './akina-headlamps.mjs';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),unit=n=>clamp(n,0,1),fin=Number.isFinite;
const smooth=(a,b,x)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t);};
const litRoad=o=>!!o.userData?.drivingSurface||/Sealed road shoulder|amber central paint|gypsum-white paint|stencilled hill-climb|hill-climb timing paint|starting line|patched approach|drainage pockets|Tar-filled hairline/i.test(o.name);
// Optical center estimates in each *particular* mesh's measured local envelope
// (X mirrored), not a single arbitrary spot in front of every bonnet.
const optics={ // head center: height, noseZ; rear half-spacing for ground bounce, tailZ
 '930':[.58,1.96,.64,-2.05],f40:[.49,2.14,.57,-2.13],gtr:[.69,1.94,.61,-2.18],
 svj:[.60,2.08,.71,-2.40],chiron:[.64,1.96,.62,-2.14],gt3:[.69,1.82,.65,-2.07],
 r8:[.54,2.08,.70,-2.07],amggt:[.59,1.96,.70,-2.05]};
function beamPattern(T,leftTraffic){
 const W=128,H=80,p=new Uint8Array(W*H*4);
 // Two low-beam projector lobes send flux to the middle distance, not a white
 // disk under the bonnet. A weak feathered foreground fan carries near-field paint.
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const x=(i+.5)/W*2-1,y=(j+.5)/H*2-1,shoulder=(leftTraffic?-1:1)*x;
  const cut=.042+smooth(-.035,.44,shoulder)*.067, edge=1-smooth(cut-.034,cut+.045,y);
  const low=Math.max(0,-y),reach=.105+.895*Math.exp(-((low/.245)**1.75));
  const lobe=Math.exp(-(((x-.17)/.284)**2))+Math.exp(-(((x+.17)/.284)**2));
  const wide=Math.exp(-((x/.625)**4)),warmFilm=.8+.2*Math.exp(-((x/.65)**2));
  const f=unit((.37*wide+.285*lobe)*edge*reach + .008*warmFilm*Math.exp(-3.15*(x*x+y*y))),v=Math.round(255*f),k=4*(i+j*W);
  p[k]=p[k+1]=p[k+2]=v;p[k+3]=255;
 }
 const tex=new T.DataTexture(p,W,H,T.RGBAFormat);tex.minFilter=tex.magFilter=T.LinearFilter;tex.generateMipmaps=false;
 tex.colorSpace=T.NoColorSpace;tex.needsUpdate=true;tex.name='Low-beam photometric distribution / compound cutoff';return tex;
}
// Surveyed terrain can use all sixteen fragment texture units with the
// visibility atlas. Evaluate the same cutoff and lens pair on the receiving
// surface in fog. Other materials retain the cheaper precomputed cookie.
export function analyticFogBeam(source){
 const lookup='texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy )';
 if(!source.includes(lookup))return source;
 return `
 vec4 dippedBeam(vec2 uv){
   vec2 xy=clamp(uv,vec2(.5/128.,.5/80.),vec2(1.-.5/128.,1.-.5/80.))*2.-1.;
   float cut=.042+.067*smoothstep(-.035,.44,xy.x);
   float edge=1.-smoothstep(cut-.034,cut+.045,xy.y);
   float reach=.105+.895*exp(-pow(max(0.,-xy.y)/.245,1.75));
   vec2 lenses=(xy.xx+vec2(-.17,.17))/.284;
   float lobe=dot(exp(-lenses*lenses),vec2(1.));
   float wide=exp(-pow(abs(xy.x)/.625,4.));
   float skirt=.8+.2*exp(-xy.x*xy.x/(.65*.65));
   float beam=(.37*wide+.285*lobe)*edge*reach+.008*skirt*exp(-3.15*dot(xy,xy));
   return vec4(vec3(min(1.,beam)),1.);
 }
 `+source.replace(lookup,'dippedBeam(spotLightCoord.xy)');
}
function patchMaterial(obj,augment,tag){
 const m=obj.material,oldFn=m.onBeforeCompile,oldKey=m.customProgramCacheKey;
 const f=function(s,r){oldFn.call(this,s,r);augment(s,m);};
 const key=function(){return oldKey.call(this)+'|cgt-practical-'+tag;};m.onBeforeCompile=f;m.customProgramCacheKey=key;m.needsUpdate=true;
 return()=>{if(m.onBeforeCompile===f)m.onBeforeCompile=oldFn;if(m.customProgramCacheKey===key)m.customProgramCacheKey=oldKey;m.needsUpdate=true;};
}
function patchRetro(o,U,tag){
 return patchMaterial(o,s=>{
  Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 ntSheetPos;')
   .replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
    vec4 ntLocal=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      ntLocal=instanceMatrix*ntLocal;
    #endif
    ntSheetPos=(modelMatrix*ntLocal).xyz;`);
  // Directional retroreflection: light returns primarily toward the source.
  // Chase and cockpit align; free camera across the road does not "light up" signs.
  // Colors are sampled from the printed sign texture; dark lettering stays dark.
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 ntSheetPos;uniform vec3 ntOrigin;uniform vec3 ntAxis;uniform float ntRetro,ntReach;`)
   .replace('#include <opaque_fragment>',`{
    vec3 v=ntSheetPos-ntOrigin;float d2=dot(v,v);float inv=inversesqrt(max(.04,d2));vec3 ray=v*inv;
    float facing=dot(ray,ntAxis), ret=dot(normalize(cameraPosition-ntSheetPos),-ray);
    float lens=smoothstep(.83,.966,facing)*(1.-smoothstep(.60*ntReach,ntReach,d2*inv));
    float result=smoothstep(.890,.995,ret)*lens*ntRetro;
    ${tag==='sign'?'result*=float(gl_FrontFacing);':''}
    vec3 ink=diffuseColor.rgb;float white=max(ink.r,max(ink.g,ink.b));
    outgoingLight+=ink*(.25+.75*sqrt(clamp(white,0.,1.)))*result;
    }\n#include <opaque_fragment>`);
 },'retro-'+tag);
}
function makeTail(T){
 const geo=new T.PlaneGeometry(1,1);geo.rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
  uniforms:{ntRear:{value:new T.Vector2()},ntBrake:{value:0},ntWet:{value:0}},
  vertexShader:`varying vec2 ntUv;void main(){ntUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 ntUv;uniform vec2 ntRear;uniform float ntBrake,ntWet;
  void main(){vec2 p=vec2((ntUv.x-.5)*ntRear.x,ntUv.y*ntRear.y);
   float lampGap=ntRear.x*.25;float q=abs(abs(p.x)-lampGap);
   float lane=.15+.19*ntUv.y;float lobes=exp(-(q*q)/(lane*lane))+.13*exp(-p.x*p.x/.9);
   float away=ntUv.y,fall=exp(-away*(4.6-1.5*ntWet))*smoothstep(.01,.31,ntUv.y)*smoothstep(0.,.12,1.-ntUv.y);
   float shape=lobes*fall;if(shape<.003)discard;
   // Dark, short diffuse return on dry tarmac; longer narrow streaks when wet.
   // Dry mineral aggregate only scatters a small fraction. A wet lane
   // extends the footprint; the actual lamp image is handled by the depth pass.
   float op=shape*(.009+.082*ntBrake)*(.27+.64*ntWet);
   gl_FragColor=vec4(vec3(.94,.027,.009),op);
   #include <colorspace_fragment>
  }`});
 const m=new T.Mesh(geo,mat);m.name='Stop lamps / reflected spill on actual road plane';m.renderOrder=2;m.frustumCulled=true;return m;
}
// One static GL_POINTS draw for the optically lit lens halo at all actual
// fixtures. Its apparent diameter scales in world metres, not fixed "UI flare"
// pixels. Terrain/buildings in front of the lens occlude it; no rays through hills.
function makeFixtureGlints(T){
 const g=new T.BufferGeometry(),mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,
  uniforms:{ntPixel:{value:390},ntHaze:{value:.6}},
  vertexShader:`uniform float ntPixel;varying float ntAlpha;void main(){vec4 pv=modelViewMatrix*vec4(position,1.);float depth=-pv.z;
   gl_PointSize=clamp(2.0*ntPixel/max(1.,depth),1.,36.);ntAlpha=(1.-smoothstep(98.,186.,depth))*smoothstep(.0,4.,depth);
   gl_Position=projectionMatrix*pv;}`,
  fragmentShader:`varying float ntAlpha;uniform float ntHaze;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);
    float a=ntAlpha*ntHaze*(.15*exp(-r*r*7.)+.045*exp(-r*4.))*(1.-smoothstep(.74,1.,r));if(a<.001)discard;
    gl_FragColor=vec4(vec3(1.,.53,.20),a);
    #include <colorspace_fragment>
   }`});
 const o=new T.Points(g,mat);o.frustumCulled=true;o.name='Practical luminaires / local optical halation only';o.renderOrder=3;o.visible=false;return o;
}
export function createNightLighting(T,scene,track,{terrain,weather='clear',footprint={},night=false,reducedEffects=false}={}){
 const id=track.circuitId,active=(night||(id==='akina'&&!track.day)||id==='city'||weather==='fog'),urban=id==='city',mountain=id==='akina'&&!track.day,wet=weather==='rain';
 if(!active)return {update(){},refresh(){},setReducedEffects(){},dispose(){},stats(){return{active:false,range:0,lights:0,fixtureCount:0,extraDraws:0,retro:[]};}};
 let disposed=false,reduced=!!reducedEffects,fixtures=[],roads=[],hidden=[],bindings=[],patched=new Set(),roadRows=new Map(),activeRetro=[];
 const root=new T.Group();root.name='Practical light rig';scene.add(root);
 const model=footprint?.model,len=footprint?.length||4.64,wid=footprint?.width||1.90;
 let [hy,hz,rx,rz]=optics[model]||[.61,len*.427,wid*.34,-len*.458];
 const mountainLamps=mountain?createAkinaHeadlamps(T,root,weather,wid*.335,model):null;
 const cookie=mountainLamps?null:beamPattern(T,false);
 const lamp=mountainLamps?null:new T.SpotLight(0xf8f4e5,night?373:urban?218:147,60,.665,.71,1.18);
 if(lamp){
  lamp.name='Player / photometric low beam – 60 m';lamp.castShadow=false;lamp.map=cookie;
  lamp.shadow.camera.near=.30;lamp.shadow.focus=1.;root.add(lamp,lamp.target);
 }
 const U={ntOrigin:{value:new T.Vector3()},ntAxis:{value:new T.Vector3(0,0,1)},
  ntRetro:{value:mountain?1.91:night?2.4:urban?1.75:1.32},ntReach:{value:mountain?78:60}};
 const projectorSide={value:new T.Vector3(1,0,0)};
 const tail=makeTail(T),glows=makeFixtureGlints(T);root.add(tail,glows);
 const tw=rx*4;let tl=wet?3.35:2.05;tail.scale.set(tw,1,tl);tail.material.uniforms.ntRear.value.set(tw,tl);
 tail.material.uniforms.ntWet.value=wet?1:0;
 // Test/host menu lighting initially points at the vehicle's spawn, not world origin.
 const forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),groundNormal=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),mat=new T.Matrix4(),matIdentity=new T.Matrix4();
 let airborne=false,tailValid=false,lastX=NaN,lastZ=NaN,lastA=NaN,tailSrf=null;
 function update(p,cam,braking,volumeLights=false){
  if(disposed||!p||!fin(p.x)||!fin(p.z)||!fin(p.yaw))return;
  const y=fin(p.y)?p.y:0,a=p.yaw;
  if(weather==='dynamic'){
   if(rainProjectors){
    const column=Math.min(1,(p.precipitation??0)+.64*(p.fogBank??0));
    rainProjectors.flux.value=mountainLamps.lights[0].intensity/654*column;
   }
   tl=2.05+1.30*(p.wetness??0);
   tail.material.uniforms.ntWet.value=p.wetness??0;
   tail.material.uniforms.ntRear.value.y=tail.scale.z=tl;
  }
  let slope=fin(p.roadPitch)?p.roadPitch:0,bank=fin(p.roadBank)?p.roadBank:0;
  q.setFromEuler(e.set(-slope,a,bank,'YXZ'));forward.set(0,0,1).applyQuaternion(q);up.set(0,1,0).applyQuaternion(q);
  U.ntOrigin.value.set(p.x,y,p.z).addScaledVector(up,hy).addScaledVector(forward,hz);
  right.set(1,0,0).applyQuaternion(q);
  projectorSide.value.copy(right);
  if(mountainLamps){
   // Measure curvature between road samples. Moving laterally on a straight
   // must not steer the lamps back toward the centre stripe.
   const lead=clamp(Math.abs(p.speed||0)*.21,0,11);
   const here=fin(p.s)?roadAhead(track,p,0):null;
   const near=fin(p.s)?roadAhead(track,p,14+lead*.42):null;
   const far=fin(p.s)?roadAhead(track,p,27+lead):null;
   // Project both chords in the banked coordinate frame of the housings.
   const path=(sample,axis,offset)=>sample&&here?
    (sample.x-here.x)*axis.x+(sample.y-here.y)*axis.y+(sample.z-here.z)*axis.z-offset:0;
   const depth=Math.max(9,path(far,forward,hz));
   const sideRatio=.32*path(near,right,0)/Math.max(7,path(near,forward,hz))+.68*path(far,right,0)/depth;
   const follow=!far||p.airborne?0:smooth(1.,8.,p.speed||0)*(1.-.73*unit(Math.abs(p.slip||0)));
   const bend=.31*Math.tanh(1.1*sideRatio/.31)*follow;
   const grade=(.021*Math.tanh(path(far,up,0)/(.021*depth))-.006)*follow;
   U.ntAxis.value.copy(mountainLamps.aim(U.ntOrigin.value,forward,right,up,bend,volumeLights||reduced||p.airborne,grade));
   projectorSide.value.projectOnPlane(U.ntAxis.value).normalize();
  }else{
   lamp.position.copy(U.ntOrigin.value);
   U.ntAxis.value.copy(forward).addScaledVector(up,-.039).normalize();
   lamp.target.position.copy(lamp.position).addScaledVector(U.ntAxis.value,37);
  }
  // Target and source are scene-root children; matrixWorld is updated by Three.
  if(cam?.position){
   const h=typeof window!=='undefined'?(window.innerHeight||650):650,pr=typeof window!=='undefined'?clamp(window.devicePixelRatio||1,.6,1.65):1;
   glows.material.uniforms.ntPixel.value=h*.5*pr/Math.tan((cam.fov||56)*Math.PI/360);
  }
  tail.material.uniforms.ntBrake.value=unit(fin(braking)?braking:fin(p.brake)?p.brake:fin(p.braking)?p.braking:0);
  // No red puddle that follows an airborne car, or hangs in mid-air next to a
  // high track embankment. Ground query is cached while parked.
  const changed=!fin(lastX)||(p.x-lastX)**2+(p.z-lastZ)**2>.006**2||Math.abs(a-lastA)>.002;
  if(changed||!tailSrf){
   const tx=p.x+(rz-tl*.5+.11)*Math.sin(a),tz=p.z+(rz-tl*.5+.11)*Math.cos(a);
   const hit=track.project?.(tx,tz);if(hit&&fin(hit.s)){
    const y0=roadSupport(track,hit),dy=roadSupport(track,hit,hit.lateral,.3)-roadSupport(track,hit,hit.lateral,-.3),
     dx=roadSupport(track,hit,hit.lateral+.22)-roadSupport(track,hit,hit.lateral-.22),
     worldX=Math.sin(hit.yaw)*dy/.6+Math.cos(hit.yaw)*dx/.44,worldZ=Math.cos(hit.yaw)*dy/.6-Math.sin(hit.yaw)*dx/.44;
    groundNormal.set(-worldX,1,-worldZ).normalize();right.set(Math.cos(a),0,-Math.sin(a)).projectOnPlane(groundNormal).normalize();
    forward.crossVectors(right,groundNormal).normalize();tail.quaternion.setFromRotationMatrix(mat.makeBasis(right,groundNormal,forward));
    tail.position.set(tx,y0+.024,tz);tailValid=Math.abs(hit.lateral)<(hit.width??track.width??6.2)+.16;
   }else{tailValid=false;}
   tailSrf=true;lastX=p.x;lastZ=p.z;lastA=a;
  }
  airborne=!!p.airborne;tail.visible=tailValid&&!airborne&&!reduced;glows.visible=fixtures.length>0&&!reduced;
 }
 function restoreRow(row){
  if(row.geom.getAttribute('ntSodium')===row.att){if(row.prior)row.geom.setAttribute('ntSodium',row.prior);else row.geom.deleteAttribute('ntSodium');}
 }
 function bake(o,lamps){
  const geo=o.geometry;if(!geo||!o.material?.isMeshStandardMaterial)return;
  if(!roadRows.has(geo)){
   const pos=geo.getAttribute('position');if(!pos)return;
   const data=new Uint8Array(pos.count),att=new T.BufferAttribute(data,1,true);
   // Static fixture grid: at most ~3 nearby window tests per vertex instead of
   // doing a full-route sum per point or adding one light per mast.
   const direct=lamps.length<10,cell=32,stride=4096,cells=new Map(),ix=v=>Math.floor(v/cell),grid=(x,z)=>(x+2048)*stride+z+2048;
   // Register each small light with all grid cells covered by its bounded footprint.
   // Thus each vertex does ONE hash lookup, not nine surrounding-cell lookups.
   // No index at all for the three mountain lanterns; a max-radius reject is cheaper.
   if(!direct)for(const h of lamps){const bound=22;for(let x=ix(h.x-bound);x<=ix(h.x+bound);x++)for(let z=ix(h.z-bound);z<=ix(h.z+bound);z++){
    const k=grid(x,z),v=cells.get(k);if(v)v.push(h);else cells.set(k,[h]);}}
   const world=new T.Vector3();o.updateWorldMatrix(true,false);const idWorld=o.matrixWorld.equals(matIdentity);
   for(let i=0;i<pos.count;i++){world.fromBufferAttribute(pos,i);if(!idWorld)world.applyMatrix4(o.matrixWorld);
    let intensity=0;const near=direct?lamps:cells.get(grid(ix(world.x),ix(world.z)));if(!near)continue;
    for(let j=0;j<near.length;j++){const h=near[j];
     const x=world.x-h.x,z=world.z-h.z;if(Math.abs(x)>22||Math.abs(z)>22)continue;
     const dy=h.y-world.y;if(dy<.8||dy>18)continue;
     const a=x*h.cx-z*h.sx,b=x*h.sx+z*h.cx,rad=dy*1.36;
     const d=(a/rad)**2+(b/(rad*1.34))**2;if(d>2.6)continue;
     intensity+=1.1*Math.exp(-1.9*d)/(1+.19*d);
    }
    data[i]=Math.round(255*unit(intensity));
   }
   const prior=geo.getAttribute('ntSodium');geo.setAttribute('ntSodium',att);roadRows.set(geo,{geom:geo,att,prior});
  }
  if(!patched.has(o.material)){patched.add(o.material);bindings.push(patchMaterial(o,s=>{
   if(mountain)roadScatter(T,s);
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float ntSodium;varying float ntPool;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nntPool=ntSodium;');
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float ntPool;')
    .replace('#include <opaque_fragment>',`outgoingLight+=diffuseColor.rgb*vec3(1.,.449,.145)*ntPool*${urban?'.90':'1.47'};
     #include <opaque_fragment>`);
  },mountain?'sodium-pools+aggregate':'sodium-pools'));}
 }
 function refresh(){
  if(disposed)return;
  // Refresh only on creation and once optional POIs arrive, never per frame.
  // Original Akina code moves its own fallback source: leave its baseline intact
  // on dispose, but it cannot become a second scene light.
  const old=terrain?.group?.getObjectByName('Akina / shared low-beam spread')||scene.getObjectByName('Akina / shared low-beam spread');
  if(old&&old!==lamp&&!hidden.some(x=>x.o===old)){hidden.push({o:old,v:old.visible});old.visible=false;}
  let ff=[];const m=new T.Matrix4(),v=new T.Vector3();
  if(urban||mountain)terrain?.group?.traverse(o=>{
   const city=o.name==='Wharf lamps / opal luminaires',ak=/^sodiumStand\d+ \/ box$/.test(o.name)&&o.material?.isMeshBasicMaterial;
   if(!o.isInstancedMesh||(!city&&!ak))return;o.updateWorldMatrix(true,false);
   for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);v.setFromMatrixPosition(m);
    // Horizontal fall aligned to its actual shade. Centers are at the lamp head,
    // not guessed at some percentage of the circuit.
    const n=Math.hypot(m.elements[0],m.elements[2])||1;ff.push({x:v.x,y:v.y,z:v.z,cx:m.elements[0]/n,sx:-m.elements[2]/n});
   }
  });
  if(ff.length!==fixtures.length){fixtures=ff;
   for(const row of roadRows.values())restoreRow(row);roadRows.clear();roads=[];
   if(ff.length){
    track.root?.traverse(o=>{if(o.isMesh&&litRoad(o)&&o.material?.isMeshStandardMaterial){roads.push(o);bake(o,ff);}});
    const pos=[];for(const h of ff)pos.push(h.x,h.y-.10,h.z);glows.geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    glows.geometry.computeBoundingSphere();glows.material.uniforms.ntHaze.value=weather==='fog'?1.:urban?.59:.86;
   }
  }
  function patchReceiver(o){
   if(!o.isMesh||!o.material?.isMeshStandardMaterial||patched.has(o.material))return;
   const sign=o.name==='Direction plaques and curve chevrons',stud=/Amber cats-eyes|Oxblood red retroreflectors|Glass studs and face reflectors/.test(o.name);
   if(!sign&&!stud)return;
   patched.add(o.material);activeRetro.push(o.name);bindings.push(patchRetro(o,U,sign?'sign':'stud'));
  }
  track.root?.traverse(patchReceiver);
  if(mountain)terrain?.group?.getObjectByName('Haruna / pressed roadside signs')?.traverse(patchReceiver);
  glows.visible=fixtures.length>0&&!reduced;
 }
 refresh();terrain?.scansReady?.then(refresh,()=>{});
 const fogProjectors={origin:U.ntOrigin,axis:U.ntAxis,side:projectorSide,spacing:{value:wid*.335}};
 const rainProjectors=mountainLamps&&(wet||weather==='dynamic')?{...fogProjectors,profile:{value:mountainLamps.map},tint:{value:mountainLamps.lights[0].color},flux:{value:mountainLamps.lights[0].intensity/654}}:null;
 const start=track.sample?.(0);if(start)update(start);
 function setFootprint(f){
  // Keep the road bake and the volume pass. They share these uniform objects.
  const spacing=f.width*.335;
  [hy,hz,rx,rz]=optics[f.model]||[.61,f.length*.427,f.width*.34,-f.length*.458];
  tail.material.uniforms.ntRear.value.x=tail.scale.x=rx*4;
  tailSrf=null;
  fogProjectors.spacing.value=spacing;
  mountainLamps?.setCar(f.model,spacing);
  if(rainProjectors)rainProjectors.flux.value=mountainLamps.lights[0].intensity/654;
 }
 return {update,refresh,fogProjectors,rainProjectors,setFootprint,setReducedEffects(v){reduced=!!v;glows.visible=fixtures.length>0&&!reduced;tail.visible=tailValid&&!airborne&&!reduced;mountainLamps?.reduce(reduced||airborne);},
  stats(){const scatter=mountainLamps?.scatterVisible()??false;return {active:true,lights:mountainLamps?2:1,range:mountainLamps?.range??lamp.distance,shadow:false,fixtures:fixtures.map(h=>[h.x,h.y,h.z]),fixtureCount:fixtures.length,bakedReceivers:roads.length,retro:activeRetro.slice(),glow:glows.visible,tail:tail.visible,tailPower:tail.material.uniforms.ntBrake.value,reduced,scatter,extraDraws:Number(glows.visible)+Number(tail.visible)+Number(scatter),legacyDisabled:hidden.length};},
  dispose(){if(disposed)return;disposed=true;for(const rem of bindings.reverse())rem();for(const row of roadRows.values())restoreRow(row);for(const h of hidden)h.o.visible=h.v;
   cookie?.dispose();mountainLamps?.dispose();glows.geometry.dispose();glows.material.dispose();tail.geometry.dispose();tail.material.dispose();root.removeFromParent();}};
}
