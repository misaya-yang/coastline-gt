export {weatherBeds} from './erosion.mjs';
import {coastalTexture} from '../coastal-scans.mjs';
import {sedimentSection} from '../../../src/world/mesa/strata.mjs';
import {loadBeds,loadScree} from '../mesa-beds/index.mjs';

const smooth = (a,b,x) => {
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return t*t*(3-2*t);
};
// Weak beds between erosion-resistant sandstone. The dip and degree of
// relief vary by exposure. The terrain and pigment use the same section.
const beds=[
 [24.7,4.3,2.86],[36.1,7.6,5.25],[52.7,8.1,5.71],[69.0,6.3,4.37],
 [83.4,8.2,5.82],[98.1,5.3,3.31],[120.2,8.7,4.78],[149.4,7.2,3.74]
];
const bedDip=(x,z)=>.024*x-.017*z+1.55*Math.sin(.012*x+.008*z);
// The exposed tops fracture into separate blocks. Sample in metres along
// two oblique joint sets rather than repeating a sinusoidal notch at each bed.
function jointField(u,v){
 const i=Math.floor(u),j=Math.floor(v),a=smooth(0,1,u-i),b=smooth(0,1,v-j);
 function noise(x,z){
  let h=Math.imul(x,0x53a91cb5)^Math.imul(z,0x1b873593);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  return (h^(h>>>15))/2147483648;
 }
 return (noise(i,j)*(1-a)+noise(i+1,j)*a)*(1-b)+(noise(i,j+1)*(1-a)+noise(i+1,j+1)*a)*b;
}
const sectionGLSL=`
float redCanyonStrata(vec3 point){
 float h=point.y+.024*point.x-.017*point.z+1.55*sin(.012*point.x+.008*point.z);
 return min(1.,${beds.map(([y,w])=>{
  const lo=(y-w*.93).toFixed(3),start=(y-.12*w).toFixed(3),top=(y+.1*w).toFixed(3),end=(y+w*.49).toFixed(3);
  return `smoothstep(${lo},${start},h)*(1.-smoothstep(${top},${end},h))`;
 }).join('+')});
}
`;

export function decodeRedCanyon(buffer){
 const data=new DataView(buffer);
 if(data.byteLength<16||data.getUint32(0)!==0x52445332)throw Error('Invalid Red Canyon survey header');
 const origin=data.getInt32(4,true),step=data.getInt32(8,true),size=data.getInt32(12,true);
 const count=size*size;
 if(origin!==-1320||step!==4||size!==661||data.byteLength!==16+count*4)
  throw Error('Invalid Red Canyon survey bounds');
 const heights=new Int16Array(count);
 for(let i=0;i<count;i++)heights[i]=data.getInt16(16+i*2,true);
 const confidence=new Uint8Array(buffer,16+count*2,count);
 const canopy=new Uint8Array(buffer,16+count*3,count);
 const end=origin+step*(size-1);
 return function sample(x,z,out={}){
  out.y=out.weight=out.grade=out.canopy=0;
  if(!Number.isFinite(x)||!Number.isFinite(z)||x<=origin||z<=origin||x>=end||z>=end)return out;
  const u=(x-origin)/step,v=(z-origin)/step,i=Math.floor(u),j=Math.floor(v);
  const a=u-i,b=v-j,k=i+j*size;
  const blend=raw=>(raw[k]*(1-a)+raw[k+1]*a)*(1-b)+(raw[k+size]*(1-a)+raw[k+size+1]*a)*b;
  out.y=blend(heights)/16;
  const dx=((heights[k+1]-heights[k])*(1-b)+(heights[k+size+1]-heights[k+size])*b)/(step*16);
  const dz=((heights[k+size]-heights[k])*(1-a)+(heights[k+size+1]-heights[k+1])*a)/(step*16);
  out.grade=Math.hypot(dx,dz);
  out.canopy=blend(canopy)/255;
  out.weight=blend(confidence)/255*(1-smooth(1050,1320,Math.max(Math.abs(x),Math.abs(z))));
  return out;
 };
}

export function surveyedRedCanyonHeight(x,z,hit,previous,profile){
 const weight=profile.weight*smooth(29,116,hit.d);
 if(weight<=0)return previous;
 // Use a graded cut rather than capping the whole slope to the same
 // rise. The former cap concentrated up to 50 m of relief at one radius.
 const crest=profile.y-previous;
 const nearCut=smooth(28,95,hit.d);
 const limit=Math.max(0,(hit.d-23)*(.32+.61*nearCut));
 const grade=previous+weight*Math.max(-limit,Math.min(crest,limit+200*smooth(78,130,hit.d)));
 const drop=grade+bedDip(x,z);
 const rise=smooth(.06,.53,profile.grade)+.65*smooth(9,43,Math.abs(crest));
 const rock=smooth(30,63,hit.d)*Math.min(1,rise)*smooth(11,38,grade);
 const seam=.60*Math.sin(.041*x+.052*z)+.40*Math.sin(.107*x-.068*z);
 const joints=Math.sin(.212*x+.053*z+1.8*Math.sin(z*.048)+.39*seam);
 const gullies=smooth(.63,.99,joints)*smooth(.08,.49,profile.grade+.12*seam);
 let cutting=0;
 for(const [height,span,depth] of beds){
  const t=(drop-height+.86*seam)/span;
  // Deeper recesses in the soft bed, an abrupt break below the cap,
  // and a gentler depositional apron along the next contact.
  cutting+=depth*(.91+.19*seam)*smooth(-1.56,-.58,t)*(1-smooth(-.28,.18,t));
 }
 // Preserve the survey cuts and their foundations. Above the second fan
 // the same bed splits into tilted remnants and broader drainage slots.
 let fracture=0;
 if(hit.d>88&&rock>0){
  const strike=.936*x+.352*z,down=.936*z-.352*x;
  const fold=jointField(.012*strike,.016*down);
  const across=jointField(.059*strike+.52*fold,.023*down);
  const cross=jointField(.018*x,.054*z+.34*across);
  const slot=1-smooth(.02,.29,Math.min(Math.abs(across+.16*fold),Math.abs(cross)*1.4));
  const buttress=smooth(.08,.41,across-.16*cross);
  const broken=smooth(.08,.50,profile.grade+.15*fold);
  const exposure=smooth(88,155,hit.d)*(.34+.66*broken);
  fracture=exposure*(6.7*slot+2.1*cross-3.5*buttress+cutting*(.47-.69*buttress));
 }
 return grade-profile.weight*rock*(cutting+1.85*gullies+fracture);
}

// The close exposures sample the same photographed cliffs as the DEM.
const archiveByProfile=new WeakMap();
export const canyonPhotographs=sample=>archiveByProfile.get(sample);
// Photo maps and fan geometry stream concurrently. Provide the unwrapped
// survey shader whether the wall or the fan finishes first. A later scene
// lighting pass independently decorates each material.
const canyonPrograms=new WeakMap(),waitingFans=new WeakMap();
export function onCanyonMaterial(base,attach){
 const ready=canyonPrograms.get(base);
 if(ready)attach(ready);
 else waitingFans.set(base,attach);
}
export async function loadRedCanyon(T,{low=false}={}){
 const response=fetch(new URL('./red-canyon-height.bin.gz',import.meta.url),{signal:AbortSignal.timeout(16000)})
  .then(r=>{
   if(!r.ok)throw Error('Red Canyon elevation HTTP '+r.status);
   return r.body.pipeThrough(new DecompressionStream('gzip'));
  }).then(s=>new Response(s).arrayBuffer()).then(decodeRedCanyon);
 const atlas=coastalTexture(T,'desert-survey/red-canyon-albedo'+(low?'-low':'')+'.webp',true);
 // The coastal fill source is nearly featureless in light sand. Replace
 // both ground slots with the captured 2.5 m gravel rather than adding
 // samplers to the already full fog program.
 const gravel=Promise.all([
  coastalTexture(T,'mesa-wash/gravel-albedo-low.webp',true,true),
  coastalTexture(T,'mesa-wash/gravel-relief-low.webp',false,true)
 ]).catch(error=>console.warn('Red Canyon gravel unavailable',error));
 const [sample,map,photographs,scree,stones]=await Promise.all([response,atlas,loadBeds(T,low),loadScree(T),gravel]);
 map.flipY=false;map.anisotropy=low?2:8;map.needsUpdate=true;
 for(const {map} of photographs){map.wrapS=map.wrapT=T.MirroredRepeatWrapping;map.needsUpdate=true;}
 const scale=new T.Vector4(...photographs.flatMap(o=>o.metres.map(n=>1/n)));
 archiveByProfile.set(sample,{photographs,scree});
 return {sample,map,photographs,scale,scree,low,stones};
}

/** Keep the previously embedded depth for original cactus and boulder models. */
export function regroundRedMesa(T,group,ground,rebuild){
 const mat=new T.Matrix4();
 const anchors=group.children.filter(m=>m.isInstancedMesh&&/^(Saguaro|Red Mesa dry wash|Verge \/ embedded)/.test(m.name));
 const old=anchors.map(mesh=>{
  const y=new Float32Array(mesh.count);
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,mat);
   y[i]=ground(mat.elements[12],mat.elements[14]);
  }
  return y;
 });
 rebuild();
 for(const [j,mesh] of anchors.entries()){
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,mat);
   const p=mat.elements;
   p[13]+=ground(p[12],p[14])-old[j][i];
   mesh.setMatrixAt(i,mat);
  }
  mesh.instanceMatrix.needsUpdate=true;
  mesh.computeBoundingSphere();
 }
}

// Use the same oblique photometric samples and finite, metric slope
// differences as Fruita, with this survey's own strike and dip. Aerial
// pigments persist on gentle fans only. Vertical cuts receive the actual
// face specimen instead of an orthophoto dragged up the cliff.
export function applyRedCanyon(material,{map,photographs,scale,scree,low,stones},wet){
 if(stones&&material.userData.vergeScan){
  Object.assign(material.userData.vergeScan,{map:stones[0],scale:.4,neutral:.199406});
 }
 const compile=material.onBeforeCompile,cache=material.customProgramCacheKey();
 material.customProgramCacheKey=()=>cache+'-red-canyon-aprons-'+Number(!!stones)+'/'+Number(wet)+'/'+Number(low)+(material.userData.beddedEscarpments?'/bedded':'');
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);
  Object.assign(shader.uniforms,{
   redCanyonPhoto:{value:map},mesaVarnish:{value:photographs[0].map},
   mesaCavities:{value:photographs[1].map},mesaScree:{value:scree},mesaBeds:{value:scale}
  });
  shader.vertexShader='attribute vec2 arroyos;varying vec2 canyonDrain;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\ncanyonDrain=arroyos;');
  if(stones&&shader.uniforms.gA){
   shader.uniforms.gA.value=stones[0];shader.uniforms.gB.value=stones[1];
   shader.fragmentShader=shader.fragmentShader.replace('rgBreak96(gA,pu)','texture2D(gA,pu).rgb')
    .replace('da/0.127','da/0.199406')
    .replace('+wp.y*.31)*0.36;','+wp.y*.31)*.4;');
  }
  const rock=sedimentSection('.024','-.017');
  shader.fragmentShader=shader.fragmentShader
  .replace('#include <common>',`#include <common>
   ${low?'#define MESA_COMPACT':''}
   float mesaLuma(vec3 colour){return dot(colour,vec3(.2126,.7152,.0722));}
   uniform sampler2D redCanyonPhoto;varying vec2 canyonDrain;
   ${sectionGLSL}
   ${rock}`)
  .replace('normal=aerialReliefNormal(normalize(mix(fieldN,wallN,cliffMix)),-vViewPosition,aerialHeight);',
   'normal=normalize(mix(fieldN,wallN,cliffMix));')
  .replace('normal=normalize(mix(fieldN,wallN,cliffMix));',`
   normal=normalize(mix(fieldN,wallN,cliffMix));
   normal=etchBeds(normal,mat3(viewMatrix)*canyonSlope*mix(.39,1.,placement));
   vec2 looseXY=mat2(.894,-.448,.448,.894)*(texture2D(gB,gravelUV).rg-.5);
   vec3 looseNormal=vec3(looseXY.x,0.,looseXY.y);
   looseNormal-=terrainAxis*dot(terrainAxis,looseNormal);
   normal=normalize(normal+mat3(viewMatrix)*looseNormal*apronRed*(.48+.78*freshSand));`)
  .replace('diffuseColor.rgb=terrainBase*',`
   float rangeRed=length(vViewPosition);
   float placement=smoothstep(5.,32.,rangeRed);
   vec4 aerialRed=texture2D(redCanyonPhoto,wp.xz/2640.+.5);
   float influence=1.-smoothstep(.78,.99,max(abs(wp.x),abs(wp.z))/1320.);
   // Resistant members pinch out before the face turns. A single measured
   // height threshold across the whole mesa left glowing horizontal stripes.
   float riftRed=cliffNoise(wp.xz*.0087+4.2);
   float jointRed=cliffNoise(wp.xz*.022+.74*riftRed);
   float slipRed=6.4*(smoothstep(.39,.56,riftRed)-.5)+3.8*(jointRed-.5);
   float stratum=redCanyonStrata(wp+vec3(0.,slipRed,0.))*(.35+.54*jointRed);
   float outcrops=smoothstep(.073,.39,angleProxy+.052*crest-.054*channel);
   float heightRed,fanRed,plateRed;
   vec3 canyonSlope;
   vec3 fieldRed=mix(terrainBase,vec3(.394,.225,.116),.31);
   vec3 rockRed=rockExposure(wp,terrainAxis,fieldRed,crest-channel,bank,
                       heightRed,fanRed,plateRed,canyonSlope);
   vec3 washed=mix(aerialRed.rgb,vec3(.404,.199,.079),.31);
   washed=mix(washed,vec3(.088,.081,.04),.58*aerialRed.a);
   float fanLuma=clamp(mesaLuma(washed)/.195,.4,1.6);
   float darkening=clamp(.87+.31*heightRed+.24*(face-.52),.49,1.24);
   float ledge=smoothstep(.0,.58,plateRed+.11*stratum+.10*bank);
   float coverage=(.71-.52*outcrops)*placement*influence;
   // Avoid an aerial wash coating the whole engineered hillside. The
   // photo is land-cover pigment mixed with the scanned ground grain.
   vec3 alluvial=mix(fieldRed,washed,coverage);
   alluvial*=darkening*mix(.91,1.08,bed96);
   vec3 capPigment=mix(vec3(.132,.054,.028),vec3(.386,.177,.077),
                       clamp(.32+.43*bed96+.25*face,0.,1.));
   vec3 shale=mix(rockRed,capPigment,.26+.13*stratum);
   shale*=mix(.81,1.04,stratum)*(.70+.29*fanLuma);
   shale*=clamp(.95+.53*heightRed+.21*(face-.5),.47,1.26);
   // A fresh fracture retains iron cement in the resistant beds and loses
   // it on the recessed clay. Both projections track the local dip.
   float dipRed=wp.y+.024*wp.x-.017*wp.z+.68*sin(.041*(wp.x+.81*wp.z));
   float matrixRed=cliffNoise(vec2(dot(wp.xz,vec2(.042,.031)),dipRed*.34));
   float sandVein=smoothstep(.46,.88,matrixRed+.19*stratum+.09*grit);
   float weathered=clamp(.81+.62*heightRed+.35*(face-.51),.37,1.43);
   vec3 crust=mix(vec3(.151,.059,.030),vec3(.417,.210,.113),sandVein);
   shale=mix(shale,crust*weathered,.64*outcrops);
   vec3 rising=mix(rockRed*vec3(1.08,.99,.85),shale,ledge);
   terrainBase=mix(alluvial,rising,placement*clamp(.86*plateRed+.61*fanRed+.21*outcrops,.0,1.));
   terrainBase*=mix(1.,.82,channel)*mix(.87,1.04,crest);
   terrainBase*=1.+.10*min(.0,heightRed);
   float waterline=smoothstep(.09,.65,canyonDrain.x+.13*heightRed+.16*grit);
   float deposited=smoothstep(.11,.84,canyonDrain.y+.16*heightRed);

   // Exposed blocks weather into coarse oxidised colluvium, then fine sand.
   // Rotate the sloping samples off the contours of the larger fan.
   vec2 bedFoot=mat2(.71,.704,-.704,.71)*wp.xz+vec2(1.3*grit,.34*wp.y);
   vec3 fragmentRed=texture2D(mesaScree,bedFoot/32.).rgb*2.-1.;
   float tongue=clamp(.36+.35*channel+.53*waterline+.24*grit+.31*fragmentRed.b,0.,1.);
   float fallLine=smoothstep(.017,.104,angleProxy)*(1.-smoothstep(.30,.55,angleProxy));
   float coarseSand=smoothstep(8.,24.,wp.y)*fallLine*placement;
   float gravelRed=smoothstep(.25,.77,.47*tongue+.34*face+.47*fragmentRed.g);
   vec3 brokenRed=mix(vec3(.176,.070,.034),vec3(.365,.202,.091),gravelRed);
   brokenRed*=clamp(1.+.65*fragmentRed.r+.35*fragmentRed.g,.47,1.45);
   // Two physical scales from the packed relief scan. Larger cells
   // describe broken sheets in the apron; close relief colours coarse
   // angular clasts between the exposed fines.
   vec3 chipped=texture2D(mesaScree,(bedFoot+vec2(7.91,2.81))/8.4).rgb*2.-1.;
   float shaleChips=smoothstep(.17,.73,.45+.77*chipped.r+.42*fragmentRed.g);
   float spill=smoothstep(.14,.81,.63*deposited+.31*gravelRed+.28*tongue);
   vec3 weatheredTalus=mix(brokenRed*vec3(.63,.56,.49),brokenRed*vec3(1.23,1.16,1.08),shaleChips);
   vec3 sandFan=vec3(.397,.251,.137)*darkening*clamp(.94+.38*fragmentRed.r+.22*chipped.r,.65,1.33);
   terrainBase=mix(terrainBase,mix(weatheredTalus,sandFan,.48*deposited),
                   coarseSand*clamp(.34*spill+.20*tongue+.38*waterline+.46*deposited,0.,.86));
   ${material.userData.beddedEscarpments?`
   // The fitted faces have a stable strike even at folds and overhangs.
   // Use independent projections for these two exposures and leave the
   // existing ground specimen in the talus as their slope turns downhill.
   float northMesa=smoothstep(142.,170.,wp.x)*(1.-smoothstep(331.,361.,wp.x))*
     smoothstep(946.,981.,wp.z)*(1.-smoothstep(1026.,1046.,wp.z))*smoothstep(78.,91.,wp.y);
   float saltMesa=smoothstep(-353.,-326.,wp.x)*(1.-smoothstep(-222.,-201.,wp.x))*
     smoothstep(-754.,-722.,wp.z)*(1.-smoothstep(-653.,-631.,wp.z));
   float faultWeight=max(northMesa,saltMesa);
   vec2 faceStrike=vec2(wp.x-.23*wp.z,wp.y+.024*wp.x-.017*wp.z);
   faceStrike.x+=2.7*(cliffNoise(faceStrike*.027)-.5);
   float onFace=smoothstep(.11,.59,angleProxy+.12*ledge);
   vec2 wingateUV=faceStrike*mesaBeds.xy*1.54+vec2(.71,.23);
   vec2 splitUV=faceStrike*mesaBeds.zw*1.84+vec2(.34,.53);
   vec2 wingateDx=dFdx(wingateUV),wingateDy=dFdy(wingateUV);
   vec2 splitDx=dFdx(splitUV),splitDy=dFdy(splitUV);
   if(faultWeight>.001){
    float stain=mesaLuma(textureGrad(mesaVarnish,wingateUV,wingateDx,wingateDy).rgb);
    float ledgeCut=mesaLuma(textureGrad(mesaCavities,splitUV,splitDx,splitDy).rgb);
    float cement=cliffNoise(vec2(faceStrike.x*.081,faceStrike.y*.21));
    float streak=cliffNoise(vec2(faceStrike.x*.24,faceStrike.y*.075));
    float panelTone=.83+.52*stain+clamp(ledgeCut-.185,-.16,.20)*.99+.08*streak;
    vec3 faceStone=mix(vec3(.237,.112,.057),vec3(.413,.230,.127),.38+.28*cement+.14*ledge);
    faceStone*=panelTone*mix(.83,1.08,smoothstep(.24,.71,plateRed));
    terrainBase=mix(terrainBase,faceStone,faultWeight*onFace*.48);
   }
   `:''}
   // Across the survey, walls and isolated fins use the same two
   // physical photograph planes. A thin, dark residue follows fissures,
   // crossing the inclined boundaries between sandstone and weaker beds.
   // The mapped upper contacts lose their overburden gradually downslope.
   vec3 claronBasis=pow(abs(terrainAxis),vec3(3.));
   claronBasis/=max(.0001,dot(claronBasis,vec3(1.)));
   vec2 strike=wp.xz+vec2(.086,-.125)*wp.zx;
   float tilted=wp.y+.024*wp.x-.017*wp.z;
   vec2 panel=vec2(strike.x,tilted+slipRed),flank=vec2(strike.y,tilted+.8*slipRed);
   float edgeLit=1.-claronBasis.y;
   vec2 discontinuity=vec2(.25*riftRed+.12*jointRed,.033*fineN);
   float splitFront=mesaLuma(texture2D(mesaVarnish,panel*vec2(.0091,.0141)+vec2(.367,.546)+discontinuity).rgb);
   float splitSide=mesaLuma(texture2D(mesaVarnish,flank*vec2(.0077,.0121)+vec2(.538,.216)-discontinuity).rgb);
   float slits=(splitFront-.205)*claronBasis.z+(splitSide-.205)*claronBasis.x;
   float ironDepth=clamp(1.+4.70*slits,.37,1.39);
   float ironFacies=smoothstep(.05,.64,angleProxy+.12*stratum-.11*deposited);
   float cementRed=cliffNoise(vec2(.023*wp.x+.019*wp.z,.074*tilted+.32*jointRed));
   float casing=clamp(.25*face+.22*matrixRed+.16*fineN+.11*stratum+.26*cementRed,0.,1.);
   float sandstone=smoothstep(.32,.75,casing+.13*heightRed);
   vec3 fresh=mix(vec3(.146,.055,.027),vec3(.364,.179,.084),sandstone);
   fresh*=mix(1.,ironDepth,.93)*clamp(.94+.42*heightRed+.12*grit,.54,1.31);
   float oxidised=clamp(.76*ironFacies+.17*edgeLit+.13*stratum,0.,1.);
   float freshWeight=placement*oxidised*(1.-.68*deposited);
   terrainBase=mix(terrainBase,fresh,freshWeight);
   // A weathered Wingate cliff has long, interrupted vertical drainage
   // scars. Two tilted projections retain the measured grain on returns.
   float ledgeMask=smoothstep(.065,.40,angleProxy)*placement;
   vec2 xp=flank*vec2(.032,.030)+.36*discontinuity;
   vec2 zp=panel*vec2(.035,.031)-.31*discontinuity;
   vec3 outerRock=texture2D(clA,xp).rgb*claronBasis.x+texture2D(clA,zp).rgb*claronBasis.z;
   float fractureRed=clamp(.48+4.8*mesaLuma(outerRock)+.31*claronBasis.y,.51,1.55);
   terrainBase*=mix(1.,fractureRed*(.83+.31*cementRed),ledgeMask*.80);
   // A front-on cliff photograph is unsuitable for the near-horizontal
   // apron. Keep its independently photographed bed and soil response.
   vec3 detritus=texture2D(mesaScree,wp.xz/17.+vec2(.64,.37)).rgb*2.-1.;
   float looseStone=clamp(.46*deposited+.35*waterline+.39*gravelRed+.37*fallLine,0.,1.);
   float fanGrain=clamp(1.+.67*detritus.r+.39*detritus.g+.41*chipped.g,.54,1.42);
   terrainBase*=mix(1.,fanGrain,placement*(1.-edgeLit)*(.32+.61*looseStone));
   terrainBase*=mix(vec3(1.),vec3(.64,.57,.52),.67*waterline*(1.-.71*deposited));
   // Gravel channels and lenses preserve the same 2.5 m world mapping
   // as the shoulder. The steep face keeps its own perpendicular planes.
   vec2 gravelUV=mat2(.894,.448,-.448,.894)*wp.xz*.144;
   float grainRed=mesaLuma(texture2D(gA,gravelUV).rgb);
   float grainMean=${stones?'.199406':'.127'};
   float gritRed=clamp(1.+(da/grainMean-1.)*1.56,.36,1.97);
   float shingleRed=clamp(1.+(grainRed/grainMean-1.)*1.44,.39,1.80);
   float freshSand=clamp(.45+.53*detritus.b+.58*chipped.g+.38*grit+.21*waterline,0.,1.);
   float apronRed=(1.-smoothstep(.073,.37,angleProxy))*(1.-smoothstep(64.,210.,rangeRed));
   float coarseRed=mix(gritRed,shingleRed,.16+.58*freshSand);
   vec3 mineralRed=mix(vec3(.82,.74,.68),vec3(1.12,1.13,1.13),freshSand);
   terrainBase*=mix(vec3(1.),coarseRed*mineralRed,.89*apronRed);
   terrainBase*=vec3(1.065,.98,.95);
   ${wet?'terrainBase*=mix(vec3(.89,.88,.89),vec3(.66,.69,.71),.62*channel+.20*(1.-ledge));':''}
   diffuseColor.rgb=terrainBase*`)
   .replace('#include <normal_fragment_begin>',`
    vec3 xRind=texture2D(clR,xp).rgb;
    vec3 zRind=texture2D(clR,zp).rgb;
    roughnessFactor=mix(roughnessFactor,clamp(.53+.43*dot(claronBasis,vec3(xRind.b,.85,zRind.b)),.63,.96),.54*ledgeMask);
    #include <normal_fragment_begin>`)
   .replace('normal=etchBeds(normal,mat3(viewMatrix)*canyonSlope*mix(.39,1.,placement));',`
    normal=etchBeds(normal,mat3(viewMatrix)*canyonSlope*mix(.39,1.,placement));
    vec3 rind=vec3(0.,xRind.g-.5,xRind.r-.5)*claronBasis.x+vec3(zRind.rg-.5,0.)*claronBasis.z;
    rind-=terrainAxis*dot(terrainAxis,rind);
    normal=normalize(normal+mat3(viewMatrix)*rind*(.84*ledgeMask));`);
 };
 canyonPrograms.set(material,material.onBeforeCompile);
 waitingFans.get(material)?.(material.onBeforeCompile);
 waitingFans.delete(material);
 material.needsUpdate=true;
}
