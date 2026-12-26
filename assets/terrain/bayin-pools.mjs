import {bayinPools,bayinPoolSpan} from './bayin-alluvium.mjs';
import {bayinFloodWater} from './bayin-reach.mjs';

// The main HDR pass reserves [3,4) for open water (pavement film is
// below 1 and brake hardware is 2). Send the actual animated deflection
// of the reflected ray in elevation, which dominates at grazing angles.
// Direct-to-screen and low profiles retain the fully shaded bank/IBL path.
function markSurface(shader){
 shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
  vec3 waterUp=viewMatrix[1].xyz;
  vec3 incidentWater=-normalize(vViewPosition);
  float bend=dot(waterUp,reflect(incidentWater,normal)-reflect(incidentWater,waterUp));
  gl_FragColor.a=3.5+clamp(3.8*bend,-.42,.42);`);
}

// Filter each wave in its projected direction. A range fade alone leaves
// sharp parallel aliases where the camera grazes a channel round a bend.
const waterWind=`
 float bayinWave(float phase){
  float band=length(vec2(dFdx(phase),dFdy(phase)));
  return cos(phase)*(1.-smoothstep(.83,2.94,band));
 }
 // Bounded gradient of a wind patch. Use metre-space derivatives, not
 // screen pixels, so an oblique view never turns wind into a comb.
 vec2 bayinChop(vec2 p){
  vec2 root=floor(p),x=fract(p);
  vec4 q=dot(root,vec2(43.71,91.17))+vec4(0.,43.71,91.17,134.88);
  q=fract(q*.01917);
  q=fract((q*37.7+17.)*q);q=fract((q*31.8+5.6)*q);
  vec2 f=x*x*(3.-2.*x);
  return 6.*x*(1.-x)*vec2(mix(q.y-q.x,q.w-q.z,f.y),mix(q.z-q.x,q.w-q.y,f.x));
 }
 vec2 bayinSurfaceWind(vec2 p,float time){
  vec2 curl=vec2(sin(dot(p,vec2(.22,.17))+.39*time),cos(dot(p,vec2(-.18,.31))-.21*time));
  curl+=.65*vec2(cos(.63*p.x-.37*p.y-.8*time),sin(.41*p.x+.77*p.y+.6*time));
  vec2 crest=vec2(.48,1.17),crosswind=vec2(-1.63,.85),capillary=vec2(3.71,5.43);
  float fetch=.66+.30*sin(dot(p,vec2(.29,-.18))-.59*time+.77*curl.y);
  vec2 eddy=.59*curl+.83*bayinChop(p*.97+curl+vec2(-.21,.17)*time);
  vec2 ripple=p+eddy*.19;
  const mat2 turn=mat2(.84,.54,-.54,.84);
  vec2 drift=vec2(.81,.36)*time;
  vec2 finer=transpose(turn)*bayinChop(turn*ripple*2.48-drift)+
     .72*turn*bayinChop(transpose(turn)*ripple*6.61+.8*drift);
  float detail=1.-smoothstep(.12,1.,length(fwidth(p)));
  return fetch*(.010*crest*bayinWave(dot(crest,p+eddy)-1.9*time)
    +.005*crosswind*bayinWave(dot(crosswind,p-.91*eddy)+2.4*time)
    +.0026*capillary*bayinWave(dot(capillary,p+.48*eddy)-3.7*time))
    +.016*detail*finer+.004*eddy;
 }
`;

// Renew the reflections on the original Kaidu ribbon using the measured
// water column. Its width, grade, existing geometry and road stay fixed.
export function installBayinRiverSurface(T,mesh,surface,weather){
 const original=mesh.material,geometry=mesh.geometry,positions=geometry.getAttribute('position');
 const waterColumn=new Float32Array(positions.count);
 for(let i=0;i<positions.count;i++){
  const y=surface(positions.getX(i),positions.getZ(i));
  waterColumn[i]=Math.max(0,positions.getY(i)-y);
 }
 geometry.setAttribute('bayinRiverColumn',new T.BufferAttribute(waterColumn,1));
 geometry.setAttribute('bayinBanks',new T.Uint8BufferAttribute(
   bayinWaterShelter(positions.array,waterColumn,surface,false),4,true));
 const rain=weather==='rain';
 const material=new T.MeshStandardMaterial({name:'Bayanbulak / measured Kaidu shoals',color:0xffffff,
  metalness:0,roughness:rain?.34:.25,envMapIntensity:.88,side:T.DoubleSide});
 const clock={value:0};
 material.customProgramCacheKey=()=> 'bayin-river-water-column-'+rain;
 material.onBeforeCompile=shader=>{
  shader.uniforms.bayinRiverTime=clock;
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
   attribute float bayinRiverColumn;
   attribute vec4 bayinBanks;
   varying vec4 kaiduBanks;
   varying float kaiduDepth;
   varying vec2 kaiduWorld,kaiduSurvey;`).replace('#include <begin_vertex>',`#include <begin_vertex>
   kaiduWorld=(modelMatrix*vec4(position,1.)).xz;
   kaiduSurvey=uv;
   kaiduBanks=bayinBanks;
   kaiduDepth=bayinRiverColumn;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   ${waterWind}
   uniform float bayinRiverTime;
   varying vec4 kaiduBanks;
   varying float kaiduDepth;
   varying vec2 kaiduWorld,kaiduSurvey;`).replace('#include <color_fragment>',`#include <color_fragment>
   float bed=1.-exp(-1.80*kaiduDepth);
   float shelf=1.-smoothstep(.025,.52,kaiduDepth);
   float edge=smoothstep(.61,.995,abs(kaiduSurvey.y));
   float shoal=.58*sin(dot(kaiduWorld,vec2(.77,-.48))+.76*sin(kaiduWorld.y*.57))
             +.42*sin(dot(kaiduWorld,vec2(1.41,1.74)));
   vec3 silt=mix(vec3(.058,.060,.033),vec3(.105,.092,.052),.52+.31*shoal);
   vec3 water=mix(vec3(.022,.073,.069),vec3(.012,.050,.053),bed);
   diffuseColor.rgb=mix(water,silt,shelf*(.68+.26*edge));`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=mix(${rain?'.31':'.217'},${rain?'.56':'.47'},shelf*(.83+.17*edge))+.028*shoal;`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float kaiduRange=length(vViewPosition);
   float kaiduTime=bayinRiverTime;
   float difference=sin(dot(kaiduWorld,vec2(.27,.95))+.48*kaiduTime);
   vec2 slopes=bayinSurfaceWind(kaiduWorld,kaiduTime);
   float damp=(1.-.58*shelf)*(1.-smoothstep(67.,221.,kaiduRange))*(.91+.09*difference);
   normal=normalize(mat3(viewMatrix)*vec3(slopes.x*damp,1.,slopes.y*damp));`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   vec3 rayK=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   vec4 lookK=max(vec4(rayK.xz,-rayK.xz),vec4(0.));
   float horizonK=dot(kaiduBanks,lookK*lookK)/max(.01,dot(lookK,lookK));
   float elevationK=rayK.y/max(.01,length(rayK.xz));
   float oppositeBank=smoothstep(-.109,.141,horizonK-elevationK);
   reflectedLight.indirectSpecular*=mix(vec3(.87,.94,.97),vec3(.26,.31,.18),oppositeBank);
   reflectedLight.indirectSpecular*=1.-.42*shelf;`);
  markSurface(shader);
 };
 mesh.material=material;
 return {update(time){clock.value=time;},dispose(){
  if(mesh.material===material)mesh.material=original;
  geometry.deleteAttribute('bayinRiverColumn');
  geometry.deleteAttribute('bayinBanks');
  material.dispose();
 }};
}

// Elevation tangents toward the four horizon quadrants. The lobe looking
// across a narrow channel sees the near bank instead of unbroken sky.
// Sample the installed terrain once at load, including the closest slopes.
export function bayinWaterShelter(pos,depths,surface,low){
 const data=new Uint8Array(depths.length*4);
 const distances=low?[14,42,126]:[7,15,27,45,73,121,214];
 for(let i=0;i<depths.length;i++){
  if(depths[i]<-.22)continue;
  const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];
  let east=0,south=0,west=0,north=0;
  for(const d of distances){
   east=Math.max(east,(surface(x+d,z)-y)/d);
   south=Math.max(south,(surface(x,z+d)-y)/d);
   west=Math.max(west,(surface(x-d,z)-y)/d);
   north=Math.max(north,(surface(x,z-d)-y)/d);
  }
  data[i*4]=Math.min(255,east*255);
  data[i*4+1]=Math.min(255,south*255);
  data[i*4+2]=Math.min(255,west*255);
  data[i*4+3]=Math.min(255,north*255);
 }
 return data;
}

// Shoreline tint and roughness follow the depth above the rendered bed.
export function buildBayinPools(T,group,track,datum,surface,low,weather='clear',reaches,belt){
 const pos=[],depths=[],flood=[],current=[],index=[],step=low?4:2.5;
 for(const pool of bayinPools){
  const size=Math.ceil(Math.hypot(pool.rx,pool.rz)/step)*2+2;
  const offset=pos.length/3;
  for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
   const x=pool.x+(i-size/2)*step,z=pool.z+(j-size/2)*step;
   pos.push(x,pool.y,z);
   flood.push(0);
   current.push(0,0);
   const setback=datum.near(x,z).d;
   const margin=.98-bayinPoolSpan(pool,x,z);
   depths.push(setback>track.width+18?Math.min(margin*8,pool.y-surface(x,z)):-1);
   if(j&&i){
    const b=offset+j*(size+1)+i,a=b-size-2;
    if(depths[a]>-.19||depths[b]>-.19||depths[b-1]>-.19||depths[a+1]>-.19){
     index.push(a,b-1,a+1,a+1,b-1,b);
    }
   }
  }
 }
 const oldReaches=track.layout==='grand'?bayinFloodWater(low):[];
 const sculptedReaches=track.layout==='grand'&&reaches?reaches.water(low):[];
 for(const [kind,channels] of [[1,oldReaches],[2,sculptedReaches],[4,belt??[]]])for(const path of channels){
  const secondary=kind===4;
  const rows=secondary&&low?path.filter((_,i)=>i%2===0):path;
  const lanes=secondary?(low?5:9):kind===2?(low?8:12):(low?4:6);
  for(let i=0;i<rows.length;i++){
   const {x,z,y,dx,dz,width,flow}=rows[i];
   const east=x>410&&x<1060&&z>272&&z<741;
   const fen=kind===2&&x>680&&x<920&&z>-295&&z<-72;
   const upstream=rows[Math.max(0,i-1)],downstream=rows[Math.min(rows.length-1,i+1)];
   const sign=upstream.y>=downstream.y?1:-1;
   const drop=Math.abs(upstream.y-downstream.y);
   const run=Math.hypot(upstream.x-downstream.x,upstream.z-downstream.z);
   const velocity=secondary?flow*Math.min(.81,.21+16*drop/Math.max(1,run)):fen?flow*Math.min(.62,.24+4.7*drop/Math.max(1,run)):east?flow:0;
   for(let j=0;j<=lanes;j++){
    const across=2*j/lanes-1,k=pos.length/3;
    const xx=x+dx*across*1.32*width,zz=z+dz*across*1.32*width;
    pos.push(xx,y,zz);
    flood.push(fen?3:kind);
    current.push(dz*velocity*sign,-dx*velocity*sign);
    const margin=datum.near(xx,zz).d-track.width;
    const overlap=bayinPools.some(pool=>bayinPoolSpan(pool,xx,zz)<.94&&surface(xx,zz)<pool.y-.038);
    depths.push(margin>22&&flow>.44&&!overlap?Math.min(y-surface(xx,zz),1.81*(1-Math.abs(across))):-.70);
    if(i&&j){
     const a=k-lanes-2,b=k-lanes-1,c=k-1;
     if(depths[a]>0||depths[b]>0||depths[c]>0||depths[k]>0)index.push(a,b,c,b,k,c);
    }
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geometry.setAttribute('bayinWaterDepth',new T.Float32BufferAttribute(depths,1));
 geometry.setAttribute('bayinWaterReach',new T.Uint8BufferAttribute(flood,1));
 geometry.setAttribute('bayinCurrent',new T.Float32BufferAttribute(current,2));
 geometry.setAttribute('bayinBanks',new T.Uint8BufferAttribute(bayinWaterShelter(pos,depths,surface,low),4,true));
 geometry.setIndex(index);
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const clock={value:0};
 const rain=weather==='rain';
 const material=new T.MeshStandardMaterial({
  name:'Bayanbulak / still abandoned channels',color:0xffffff,roughness:.21,metalness:0,envMapIntensity:1.08,
 });
 material.customProgramCacheKey=()=>rain?'bayin-rain-oxbows':'bayin-clear-oxbows';
 material.onBeforeCompile=shader=>{
  shader.uniforms.bayinPoolClock=clock;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
    attribute float bayinWaterDepth,bayinWaterReach;
    attribute vec2 bayinCurrent;attribute vec4 bayinBanks;varying vec4 bankElevation;
    varying vec3 poolLocation;varying float poolDepth,floodReach;varying vec2 poolCurrent;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    poolLocation=(modelMatrix*vec4(position,1.)).xyz;poolDepth=bayinWaterDepth;floodReach=bayinWaterReach;
    poolCurrent=bayinCurrent;bankElevation=bayinBanks;`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    ${waterWind}
    uniform float bayinPoolClock;varying vec4 bankElevation;varying vec3 poolLocation;varying float poolDepth,floodReach;
    varying vec2 poolCurrent;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    if(poolDepth<.038)discard;
    float floodplain=clamp(floodReach,0.,1.), bakedPool=smoothstep(1.,2.,floodReach);
    float depth=max(0.,poolDepth-.036);
    float flowing=clamp(length(poolCurrent),0.,1.);
    float absorption=mix(2.50,mix(1.40,1.10,bakedPool),floodplain);
    float bed=1.-exp(-absorption*depth);
    float streak=.62*sin(.24*poolLocation.x+.13*poolLocation.z+.8*sin(poolLocation.z*.37))
                 +.38*sin(.74*poolLocation.x-.27*poolLocation.z);
    vec3 shallows=mix(vec3(.069,.058,.031),vec3(.139,.119,.063),.5+.5*streak);
    vec3 floodSilt=mix(vec3(.080,.073,.044),vec3(.151,.131,.080),.48+.22*streak);
    vec2 xy=poolLocation.xz;
    float grain=.58*sin(dot(xy,vec2(2.83,-1.7))+.86*sin(xy.y*2.14))
               +.42*sin(dot(xy,vec2(-1.22,3.23))+.54*sin(xy.x*2.94));
    floodSilt*=mix(.78,1.14,.5+.50*grain);
    vec3 creekFloor=mix(vec3(.078,.067,.044),vec3(.179,.151,.084),.49+.24*streak+.18*grain);
    shallows=mix(shallows,mix(floodSilt,creekFloor,bakedPool),floodplain);
    vec3 deeper=mix(vec3(.027,.045,.036),vec3(.019,.041,.035),floodplain);
    float gravelFen=smoothstep(2.5,2.98,floodReach)*(1.-smoothstep(3.,4.,floodReach));
    deeper=mix(deeper,vec3(.022,.061,.063),gravelFen);
    // Fine glacial suspension is green-blue at depth. The thin fringe
    // over an abandoned gravel bar picks up the warm riverbed instead.
    deeper=mix(deeper,vec3(.021,.086,.081),.73*bed);
    diffuseColor.rgb=mix(shallows,deeper,bed);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float windFetch=smoothstep(-.5,.84,streak);
    roughnessFactor=mix(.49,${rain?'.22':'.13'}+windFetch*.11,smoothstep(.15,.92,poolDepth));
    float siltShelf=1.-smoothstep(.12,.76+.25*bakedPool+.28*flowing,depth);
    float openRoughness=${rain?'.28':'.205'}+.08*windFetch-.024*gravelFen;
    roughnessFactor=mix(roughnessFactor,mix(openRoughness,.53,siltShelf),floodplain);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 cell=poolLocation.xz;
    vec2 capillary=bayinSurfaceWind(cell,bayinPoolClock);
    float ripple=(${rain?'.045':'.025'}+.022*windFetch)
      *(1.-smoothstep(110.,320.,length(vViewPosition)))*bed;
    vec2 across=capillary*(ripple*27.);
    // Advect the low-amplitude ripples along the actual falling bed. The
    // cross-stream component slows as it runs onto the shallow silt shelf.
    vec2 path=poolCurrent/max(flowing,.001),bankNormal=vec2(-path.y,path.x);
    vec2 waterPhase=vec2(dot(cell,path),dot(cell,bankNormal));
    float drift=waterPhase.x*.58-bayinPoolClock*flowing*(.41+.44*bed);
    float wake=waterPhase.y*2.2+.78*sin(drift*.63)+.28*cos(waterPhase.x*.22);
    vec2 advected=.013*path*bayinWave(drift+wake*.24)+.006*bankNormal*bayinWave(wake-drift*.48);
    vec2 chopField=mix(capillary,advected,flowing*.72);
    across=mix(across,chopField*(.22+.78*bed)*(1.-smoothstep(78.,280.,length(vViewPosition))),floodplain);
    normal=normalize(mat3(viewMatrix)*vec3(across.x,1.,across.y));`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    // Shallow silt and emergent stubble break up the continuous sky glint.
    vec3 reflectedRay=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    vec4 lobes=max(vec4(reflectedRay.xz,-reflectedRay.xz),vec4(0.));
    float incline=dot(bankElevation,lobes*lobes)/max(.01,dot(lobes,lobes));
    float sight=reflectedRay.y/max(.01,length(reflectedRay.xz));
    float shore=smoothstep(-.061,.089,incline-sight);
    float cover=shore*(.93+.06*windFetch);
    // Attenuate the sky by the soil and reed return at blocked angles.
    // The directional lobe varies with the moving water normal and camera.
    vec3 returnTint=mix(vec3(.19,.22,.145),vec3(.47,.40,.25),
      clamp(.52+.68*incline-.44*bankElevation.x+.15*streak,0.,1.));
    reflectedLight.indirectSpecular*=mix(vec3(1.),returnTint,cover);
    reflectedLight.indirectSpecular*=1.-(.25+.22*flowing)*floodplain*siltShelf;
    reflectedLight.directSpecular*=1.-.22*bakedPool*siltShelf;`);
  markSurface(shader);
 };
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Bayanbulak lakes / shallow oxbows';
 mesh.userData.skyOccluder=false;
 mesh.receiveShadow=true;
 group.add(mesh);
 return {
  update(time,camera){
   clock.value=time;
   if(!camera?.position)return;
   const bounds=geometry.boundingSphere;
   mesh.visible=(bounds.center.x-camera.position.x)**2+(bounds.center.z-camera.position.z)**2<
     ((low?350:550)+bounds.radius)**2;
  },
  dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();},
 };
}
