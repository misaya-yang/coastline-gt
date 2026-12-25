// Bayanbulak's measured Tian Shan terrain, layered onto the established course.
import {bayinAlluvium} from './bayin-alluvium.mjs';
import {bayinWesternSlope} from './bayin-return-geology.mjs';

export const bayinExtent=2040;

export function decodeBayinField(buffer){
 const data=new DataView(buffer);
 if(data.byteLength<8||data.getUint32(0,false)!==0x42594e31)throw new Error('Invalid Tian Shan field');
 const size=data.getUint16(4,true),radius=data.getInt16(6,true),count=size*size;
 if(size<2||size>1500||radius!==bayinExtent||data.byteLength!==8+count*3)throw new Error('Incomplete Tian Shan field');
 const heights=new Int16Array(count),hollows=new Uint8Array(buffer,8+2*count,count);
 for(let row=0;row<size;row++){
  let h=0;
  for(let i=0;i<size;i++){
   const k=row*size+i;
   h+=data.getInt16(8+2*k,true);
   heights[k]=h;
  }
 }
 const scale=(size-1)/(2*radius);
 return function sample(x,z,out={}){
  const a=Math.max(0,Math.min(size-1,(x+radius)*scale));
  const b=Math.max(0,Math.min(size-1,(z+radius)*scale));
  const i=Math.min(size-2,Math.floor(a)),j=Math.min(size-2,Math.floor(b));
  const f=a-i,g=b-j,k=j*size+i;
  const interp=s=>(s[k]*(1-f)+s[k+1]*f)*(1-g)+(s[k+size]*(1-f)+s[k+size+1]*f)*g;
  out.y=interp(heights)*.125;
  out.hollow=interp(hollows)/255;
  return out;
 };
}

async function readField(){
 const response=await fetch(new URL('./bayin/tianshan-field.bin.gz',import.meta.url),{signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw new Error('Tian Shan elevation HTTP '+response.status);
 let buffer=await response.arrayBuffer();
 const head=new Uint8Array(buffer,0,2);
 if(head[0]===31&&head[1]===139){
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  buffer=await new Response(stream).arrayBuffer();
 }
 return decodeBayinField(buffer);
}

async function texture(T,loader,file,space,tile=false){
 const image=await loader.loadAsync(new URL('./bayin/'+file,import.meta.url).href);
 image.colorSpace=space;
 image.flipY=tile;
 image.wrapS=image.wrapT=tile?T.RepeatWrapping:T.ClampToEdgeWrapping;
 image.minFilter=T.LinearMipmapLinearFilter;
 image.magFilter=T.LinearFilter;
 image.anisotropy=4;
 image.needsUpdate=true;
 return image;
}

export async function loadBayinLandscape(T,{low=false,track}={}){
 const loader=new T.TextureLoader(),suffix=low?'-lo':'';
 const [sample,relief,ortho,drainage,pasture,pastureRelief]=await Promise.all([
  readField(),texture(T,loader,'tianshan-relief'+suffix+'.jpg',T.NoColorSpace),
  texture(T,loader,'tianshan-sentinel'+suffix+'.webp',T.SRGBColorSpace).catch(()=>{
   const blank=new T.DataTexture(new Uint8Array(4),1,1);
   blank.needsUpdate=true;
   return blank;
  }),
  texture(T,loader,'tianshan-drainage'+suffix+'.webp',T.NoColorSpace).catch(()=>null),
  texture(T,loader,'pasture-90m'+suffix+'.webp',T.SRGBColorSpace,true).catch(()=>null),
  !low?texture(T,loader,'pasture-90m-relief.webp',T.NoColorSpace,true).catch(()=>null):null,
 ]);
 sample.measuredDrainage=Boolean(drainage);
 if(track)sample.alluvium=bayinAlluvium(track,sample);
 return {sample,relief,ortho,drainage,pasture,pastureRelief,low};
}

// Terrain light transport outside the local vehicle shadow map. Trace only
// the shared DEM vertices and keep the road itself out of this field.
export function basinVisibility(T,group,material,sample,dir,low,datum){
 const tiles=group.children.filter(o=>o.material===material&&o.geometry?.attributes.survey95);
 if(!tiles.length)return;
 const {position,survey95}=tiles[0].geometry.attributes;
 const data=new Uint8Array(position.count*2).fill(255),h={},deposit=new Uint8Array(position.count*4);
 const meadow=new Uint8Array(position.count*3);
 const reach=low?[22,68,174]:[9,22,46,89,155,264];
 const xz=Math.hypot(dir.x,dir.z),dx=dir.x/xz,dz=dir.z/xz,elevation=dir.y/xz;
 const azimuth=low?[[dx,dz],[-dz,dx],[-dx,-dz],[dz,-dx]]:
  [[dx,dz],[.82*dx-.572*dz,.82*dz+.572*dx],[-dz,dx],[-dx,-dz],[dz,-dx],
   [.82*dx+.572*dz,.82*dz-.572*dx]];
 for(let i=0;i<position.count;i++){
  const use=survey95.getX(i);
  const x=position.getX(i),z=position.getZ(i);
  const westCuts=bayinWesternSlope(x,z);
  if(datum&&sample.alluvium&&Math.abs(x)<1050&&(Math.abs(z)<1060||westCuts)&&position.getY(i)<(westCuts?211:143)){
   const site=sample.alluvium(x,z,position.getY(i),datum.near(x,z).d,h);
   const growth=255*Math.max(0,Math.min(1,(143-position.getY(i))/52));
   deposit[i*4]=growth*site.damp;
   deposit[i*4+1]=Math.max(growth*site.sediment,westCuts?237*site.returnFines:0);
   deposit[i*4+2]=growth*site.riparian;
   deposit[i*4+3]=255*site.incision;
   meadow[i*3]=255*site.meadowCover;
   meadow[i*3+1]=255*site.meadowMud;
   meadow[i*3+2]=255*site.meadowSilt;
  }
  if(!use)continue;
  const y=sample(x,z,h).y;
  let obstruction=0,direct=0;
  for(const [n,[a,b]] of azimuth.entries()){
   let slope=0;
   for(const r of reach)slope=Math.max(slope,(sample(x+r*a,z+r*b,h).y-y)/r);
   obstruction+=slope*slope/(1+slope*slope);
   const intercepted=Math.max(0,Math.min(1,5*(slope-elevation+.08)));
   if(n===0)direct+=intercepted*(low?1:.72);
   else if(!low&&(n===1||n===5))direct+=.14*intercepted;
  }
  data[i*2]=255*(1-use*.91*direct);
  data[i*2+1]=255*(1-use*Math.min(.74,obstruction*(low?.34:.28)));
 }
 const field=new T.Uint8BufferAttribute(data,2,true);
 const habitats=new T.Uint8BufferAttribute(deposit,4,true);
 const meadowBeds=new T.Uint8BufferAttribute(meadow,3,true);
 for(const tile of tiles){
  tile.geometry.setAttribute('basinHorizon',field);
  tile.geometry.setAttribute('basinHabitat',habitats);
  tile.geometry.setAttribute('basinMeadow',meadowBeds);
 }
 return field;
}

export function applyBayinLandscape(T,material,{relief,ortho,drainage,horizon,pasture,pastureRelief}){
 const old=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);
 const hydro=drainage??new T.DataTexture(new Uint8Array(4),1,1);
 hydro.needsUpdate=true;
 material.customProgramCacheKey=()=>cache()+'|bayin-terrace-meadows'+(pasture?'|aerial-pasture':'')+(pastureRelief?'|pasture-normal':'');
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  if(horizon){
   shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    attribute vec2 basinHorizon;attribute vec4 basinHabitat;attribute vec3 basinMeadow;
    varying vec2 basinLight;varying vec4 localWetland;varying vec3 meadowGround;`)
    .replace('#include <begin_vertex>','#include <begin_vertex>\nbasinLight=basinHorizon;localWetland=basinHabitat;meadowGround=basinMeadow;');
   shader.fragmentShader='varying vec2 basinLight;varying vec4 localWetland;varying vec3 meadowGround;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=basinLight.y;
    reflectedLight.directDiffuse*=basinLight.x;
    reflectedLight.directSpecular*=basinLight.x;`);
  }
  shader.uniforms.bayinMeasure={value:relief};
  shader.uniforms.bayinCover={value:ortho};
  shader.uniforms.bayinDrainage={value:hydro};
  if(pasture)shader.uniforms.bayinPasture={value:pasture};
  if(pastureRelief)shader.uniforms.bayinPastureN={value:pastureRelief};
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   #define BAYIN_CATCHMENT
   uniform sampler2D bayinMeasure,bayinCover,bayinDrainage;
   ${pasture?'uniform sampler2D bayinPasture;':''}
   ${pastureRelief?'uniform sampler2D bayinPastureN;':''}`)
   .replace('#include <roughnessmap_fragment>',`
    vec2 bayinUV=(wp.xz+2040.)/4080.;
    vec3 bayinSlope=(texture2D(bayinMeasure,bayinUV).rgb*255.-128.)/127.;
    vec3 bayinN=normalize(vec3(bayinSlope.x,sqrt(max(.003,1.-dot(bayinSlope.xy,bayinSlope.xy))),bayinSlope.y));
    float bayinMeasureMix=vSurvey95.x*(1.-smoothstep(.468,.50,max(abs(bayinUV.x-.5),abs(bayinUV.y-.5))));
    float bayinChannel=0.,bayinRock=0.;
    vec2 bayinSwardSlope=vec2(0.);
    float bayinSwardRoughness=1.,bayinSwardMask=0.;
    float bayinRange=length(vViewPosition);
    float floodMeadow=0.,wetMeadow=0.;
    float bayinBankMix=0.,bayinTalusMix=0.;
    vec3 bayinBankRelief=vec3(.5,.5,.88),bayinTalusRelief=bayinBankRelief;
    vec2 nearWall=(wp.xz-vec2(342.,-498.))/vec2(193.,262.);
    vec2 approach=(wp.xz-vec2(375.,-312.))/vec2(85.,101.);
    vec2 farWall=(wp.xz-vec2(314.,-835.))/vec2(263.,237.);
    vec2 westSlope=(wp.xz-vec2(-220.,-1045.))/vec2(430.,376.);
    float facingWest=1.-smoothstep(.62,1.05,length(westSlope));
    float returnWall=max(max(facingWest,1.-smoothstep(.49,1.04,length(approach))),
                         max(1.-smoothstep(.60,1.14,length(nearWall)),
                         .83*(1.-smoothstep(.55,1.15,length(farWall)))));
    // The same dipped reference plane orients the scan and its tangent frame.
    float stoneBed=wp.y-.091*wp.x+.062*wp.z;
    vec2 bankUV=vec2(dot(wp.xz,vec2(.91,.413))*.147,stoneBed*.194)+vec2(.19,.71);
    vec2 talusUV=mat2(.883,.469,-.469,.883)*wp.xz*.296;
    vec2 bankDx=dFdx(bankUV),bankDy=dFdy(bankUV);
    vec2 talusDx=dFdx(talusUV),talusDy=dFdy(talusUV);
    {
    vec4 orthoLocal=texture2D(bayinCover,bayinUV);
    vec3 orthoWide=textureLod(bayinCover,bayinUV,3.4).rgb;
    vec3 flow=texture2D(bayinDrainage,bayinUV).rgb;
    const vec3 photopic=vec3(.213,.715,.072);
    float luma=dot(orthoLocal.rgb,photopic);
    float coldValley=smoothstep(166.,243.,wp.y);
    float confidence=orthoLocal.a*(1.-(1.-coldValley)*smoothstep(.23,.51,luma));
    // Field sign: concave folds have negative DEM residual, exposed ribs positive.
    vec4 habitat=${horizon?'localWetland':'vec4(0.)'};
    vec3 meadowBed=${horizon?'meadowGround':'vec3(0.)'};
    float channels=smoothstep(.018,.42,-bayinSlope.z);
    float ribs=smoothstep(.022,.40,bayinSlope.z);
    float scanRelief=1.-bayinN.y;
    float face=1.-terrainAxis.y;
    float incline=mix(face,scanRelief,bayinMeasureMix*.71);
    float sunward=smoothstep(-.39,.54,dot(mix(terrainAxis,bayinN,bayinMeasureMix).xz,vec2(-.73,-.51)));
    float runoff=smoothstep(.06,.46,flow.r)*bayinMeasureMix;
    // Tributaries collect on concave faces and spread into irregular gravel
    // tongues at the slope break. The DEM and its drainage share this mask.
    float incised=smoothstep(.09,.61,.69*channels+.81*runoff+.92*habitat.w);
    float catchmentShade=smoothstep(.18,.79,.73*incised+.34*(1.-sunward));
    float shelter=max(habitat.x,mix(smoothstep(.013,.26,vLandCurvature)*.83,
      max(channels,.58*runoff),bayinMeasureMix));
    float lowSlope=1.-smoothstep(.083,.28,incline);
    // Lateral seepage gives dark grass in colluvial soils. Exposed terraces
    // hold little moisture even where their lower edges collect light gravel.
    float seep=smoothstep(.17,.64,.56*channels+.66*runoff+.15*(1.-sunward));
    seep*=smoothstep(27.,54.,wp.y)*(1.-smoothstep(127.,189.,wp.y));
    float pocket=seep*(1.-smoothstep(.12,.37,incline))*(1.-.69*flow.g);
    float hay=clamp(.50+.24*sunward+.20*ribs-.58*shelter-2.15*(orthoLocal.g-orthoLocal.r)*confidence,0.,1.);
    float landMottle=rgNoise(wp.xz*vec2(.14,.082)+rgNoise(wp.xz*.035));
    vec2 meadowFlow=vec2(.042*wp.x-.019*wp.z,.061*wp.z+.026*wp.x);
    vec2 meadowDrift=vec2(rgNoise(wp.xz*.015+vec2(3.7,9.8)),rgNoise(wp.xz*.022+vec2(7.3,5.1)));
    float loam=rgNoise(meadowFlow+1.45*meadowDrift);
    float turfStep=smoothstep(.22,.76,landMottle*.45+.55*loam);
    float smoothSod=rgNoise(wp.xz*.0103+meadowDrift*.73);
    float oldSward=smoothstep(.28,.74,.53*smoothSod+.25*landMottle+.43*habitat.x);
    float biomass=clamp(.25+.58*shelter+.41*turfStep+.20*oldSward-.53*hay,0.,1.);
    vec3 green=mix(vec3(.038,.075,.027),vec3(.118,.145,.059),turfStep),dry=vec3(.234,.180,.079);
    vec3 basin=mix(dry,green,biomass);
    float oldDetail=clamp(dot(diffuseColor.rgb,photopic)/.14,.52,1.72);
    float localMeadow=(1.-smoothstep(55.,158.,wp.y))*lowSlope*(1.-.62*soil);
    // This is applied to soil only. Asphalt, gravel, kerbs and bridge take separate materials.
    float litter=texture2D(gA,pu*.24+vec2(2.61,8.34)).g;
    float catchWet=smoothstep(.39,.73,.37*loam+.21*landMottle+.42*shelter+.22*flow.g);
    float sod=rgNoise(wp.xz*.28+1.59*meadowDrift);
    // On broad grazed ground an 8–25 m damp pocket reads as meadow at driving
    // speed. Short turf and exposed brown litter still break the nearer edge.
    vec3 moistTurf=mix(vec3(.026,.056,.031),vec3(.093,.127,.055),turfStep);
    vec3 stubble=mix(basin,moistTurf,clamp(.70*catchWet+.37*oldSward,0.,.94))*mix(1.,oldDetail,.42);
    stubble*=.76+.21*turfStep+.25*smoothstep(.05,.38,litter)+.14*sod;
    ${pasture?`
    // Keep the size of the individual boulders and let the 90 m capture carry
    // several grass and stone clumps into middle distance. Two orientations,
    // mixed by catchment, hide the period without blurring the finer scan.
    mat2 scanTurn=mat2(.823,.568,-.568,.823),reuseTurn=mat2(.204,-.979,.979,.204);
    vec2 scanUV=scanTurn*wp.xz/90.+vec2(.38,.61);
    vec2 reuseUV=reuseTurn*wp.xz/90.+vec2(.71,.26);
    float scanMix=smoothstep(.31,.71,.64*loam+.36*landMottle);
    vec3 scan=mix(texture2D(bayinPasture,scanUV).rgb,texture2D(bayinPasture,reuseUV).rgb,scanMix);
    float scannedStone=smoothstep(.004,.041,scan.r-scan.g);
    float rockGrain=smoothstep(.045,.175,dot(scan,photopic));
    float exposedShoal=max(habitat.y,.87*flow.g)*(.31+.49*scannedStone)+.64*scannedStone;
    vec3 wornSoil=mix(vec3(.114,.089,.054),vec3(.229,.192,.136),rockGrain);
    vec3 photographedMeadow=stubble*mix(.57,1.51,rockGrain);
    // Preserve scanned individual stone shapes and keep its existing colour
    // influence out of wet hollows where shorter, dark sedges dominate.
    photographedMeadow=mix(photographedMeadow,scan*vec3(1.31,1.24,1.04),.39*(1.-hay)*(1.-.71*habitat.x));
    basin=mix(photographedMeadow,wornSoil,clamp(exposedShoal,0.,.85));
    basin=mix(basin,moistTurf*vec3(.77,.91,.87),.71*habitat.z+.25*habitat.x);
    diffuseColor.rgb=mix(diffuseColor.rgb,basin,localMeadow*(.74-.22*bayinMeasureMix));
    ${pastureRelief?`
    vec3 scanN0=texture2D(bayinPastureN,scanUV).rgb,scanN1=texture2D(bayinPastureN,reuseUV).rgb;
    vec2 scannedSlope=mix(transpose(scanTurn)*vec2(1.,-1.)*((scanN0.rg*255.-128.)/111.),
     transpose(reuseTurn)*vec2(1.,-1.)*((scanN1.rg*255.-128.)/111.),scanMix);
    bayinSwardMask=localMeadow*(1.-smoothstep(78.,235.,bayinRange));
    bayinSwardSlope=scannedSlope*bayinSwardMask;
    bayinSwardRoughness=mix(scanN0.b,scanN1.b,scanMix);
    `:''}
    `:`
    basin=stubble;
    diffuseColor.rgb=mix(diffuseColor.rgb,stubble,localMeadow*(.74-.44*bayinMeasureMix));
    `}
    vec3 slopeMeadow=mix(vec3(.039,.067,.028),vec3(.132,.158,.071),turfStep*.83);
    slopeMeadow*=mix(.70,1.24,smoothstep(.16,.77,loam));
    basin=mix(basin,slopeMeadow,pocket*(.74+.24*turfStep));

    // Short discontinuous rock bedding follows the tilted face. Mipmapped stone
    // supplies colour variation at the working 14–52 m scale of the hills.
    float cut=smoothstep(.040,.245,incline)*(1.-.30*shelter);
    float scraped=smoothstep(.091,.59,ribs+.41*scanRelief+.73*flow.b*cut);
    bayinRock=clamp(.82*cut+.47*scraped+.28*smoothstep(86.,228.,wp.y)-.15*lowSlope,0.,1.);
    vec2 rockDxX=dFdx(bx)*.29,rockDyX=dFdy(bx)*.29;
    vec2 rockDxY=dFdx(by)*.42,rockDyY=dFdy(by)*.42;
    vec2 rockDxZ=dFdx(bz)*.32,rockDyZ=dFdy(bz)*.32;
    if(bayinMeasureMix>.002&&bayinRock>.035){
      vec2 strike=vec2(.83,.557);
      vec2 joint=vec2(dot(wp.xz,strike),wp.y-dot(wp.xz,vec2(-.085,.17)));
      float fractures=rgNoise(joint*vec2(.032,.086)+vec2(12.73,4.18));
      float fault=rgNoise(joint*vec2(.061,.047)+vec2(fractures*.82,7.81));
      vec3 facetsX=textureGrad(clA,bx*.29+vec2(7.3,2.9),rockDxX,rockDyX).rgb;
      vec3 facetsY=textureGrad(clA,by*.42+vec2(3.7,6.3),rockDxY,rockDyY).rgb;
      vec3 facetsZ=textureGrad(clA,bz*.32+vec2(4.9,4.7),rockDxZ,rockDyZ).rgb;
      float lithic=dot(facetsX*basisW.x+facetsY*basisW.y+facetsZ*basisW.z,photopic);
      float shale=smoothstep(.043,.205,lithic+.045*(fault-.5));
      float shadowCrack=max((1.-smoothstep(.12,.37,fractures))*(1.-smoothstep(.48,.74,fault)),
        incised*smoothstep(.051,.24,incline)*.73);
      vec3 innerRock=mix(vec3(.046,.047,.037),vec3(.121,.106,.086),shale);
      vec3 brokenRock=mix(vec3(.127,.130,.112),vec3(.307,.249,.164),shale*(.52+.48*sunward));
      vec3 bed=mix(innerRock,brokenRock,smoothstep(.16,.79,.60*fault+.50*shale+.21*ribs));
      #ifdef AERIAL_MOUNTAIN
      // Oblique photographed face at the size of its original 50 m subject.
      // The 4 m DEM controls the large-scale exposure, independent of image colour.
      vec4 outcrop=aerialSample;
      float strata=smoothstep(.036,.218,dot(outcrop.rgb,photopic));
      // Mid-band values preserve photographed erosion detail. Albedo stays
      // neutral to the baked aerial shadows when a face turns to the sun.
      bed*=mix(.70,1.40,strata);
      bed=mix(bed,outcrop.rgb*vec3(1.07,.96,.79),.15*cut);
      #endif
      // Open talus and recessed, jointed rock on the same flank. Sediment
      // remains warm in the sun, while the measured channels cut through it.
      float openBed=.56*shale+.26*fault+.18*fractures;
      bed*=mix(.61,1.19,smoothstep(.29,.74,openBed))*(1.-.52*shadowCrack);
      bed=mix(bed,vec3(.056,.046,.033),.56*incised);
      // The bake's resistant beds produce the actual relief. Local exposures
      // select their scanned shale and hidden shadows from the same structure.
      float bedding=wp.y-dot(wp.xz,vec2(.11,-.073));
      float competent=smoothstep(.23,.85,.52+.26*sin(bedding*.238)+.24*sin(bedding*.112+.007*dot(wp.xz,vec2(.77,.53))));
      float exposure=cut*smoothstep(.13,.68,flow.b)*(1.-.83*seep);
      bed*=mix(1.,mix(.68,1.46,competent),.77*exposure);
      // Debris gathers at the foot of ribs and thalwegs give rise to a darker turf.
      float debris=shelter*smoothstep(.026,.13,incline)*(1.-smoothstep(.22,.40,incline));
      float screeGrading=smoothstep(.27,.75,.49*landMottle+.52*loam+.19*openBed);
      float bankFan=max(smoothstep(.10,.73,flow.g),debris*(1.-smoothstep(96.,192.,wp.y))*turfStep*.80);
      vec3 sediment=mix(vec3(.092,.078,.056),vec3(.320,.257,.169),shale*(.63+.37*screeGrading));
      float vegetatedFold=pocket*(.52+.44*catchmentShade);
      vec3 field=mix(basin,bed,bayinRock*(1.-.68*vegetatedFold));
      field=mix(field,sediment,bankFan*(.48+.34*runoff)*screeGrading*(1.-.68*seep));
      field*=mix(vec3(1.),vec3(.71,.82,.80),catchmentShade*(.52+.43*bayinRock));
      float snowBowl=max(channels,.52*runoff)*(1.-.48*sunward)*smoothstep(.65,.96,bayinN.y);
      float settledSnow=smoothstep(.35,.63,luma)*coldValley*snowBowl*orthoLocal.a;
      field=mix(field,vec3(.53,.58,.60),settledSnow);
      field*=mix(vec3(1.),vec3(1.025,.983,.937),clamp(.52+.96*(orthoWide.r-orthoWide.b),0.,1.)*confidence);
      diffuseColor.rgb=mix(diffuseColor.rgb,field*mix(1.,oldDetail,.20),bayinMeasureMix*.94);
    }else{
      vec3 pastureBed=mix(basin,vec3(.206,.163,.088)*(.76+.29*landMottle),flow.g*(.28+.50*runoff));
      diffuseColor.rgb=mix(diffuseColor.rgb,pastureBed*mix(1.,oldDetail,.38),bayinMeasureMix*.80);
    }
    // Use the actual rendered hillside on the inside of the survey blend.
    // The field and the drawn mesh differ there to preserve the course.
    float foothill=smoothstep(32.,72.,wp.y)*(1.-smoothstep(119.,184.,wp.y));
    float pastureReach=smoothstep(33.,87.,bayinRange)*foothill;
    // Do not threshold vertex curvature into triangular vegetation patches.
    // Broad aspect, photographed litter and finer turf interrupt moisture fronts.
    float moisture=mix(.19+.22*vLandCurvature,shelter,bayinMeasureMix);
    float greenFinger=smoothstep(.20,.84,.28*loam+.28*landMottle+.22*(1.-sunward)
      +.31*moisture+.25*habitat.x-.14*habitat.y+.24*litter);
    float dryHead=smoothstep(.28,.94,.23*hay+.35*turfStep+.35*sunward-.22*greenFinger);
    vec3 oat=mix(vec3(.072,.107,.043),vec3(.247,.177,.061),dryHead);
    vec3 matGrass=mix(oat,vec3(.029,.066,.026),greenFinger);
    matGrass*=mix(.76,1.29,turfStep)*mix(1.,oldDetail,.46);
    float gravelLobe=max(habitat.y,.58*flow.g*bayinMeasureMix)*(.49+.41*landMottle+.23*loam);
    float meadowCover=lowSlope*(1.-smoothstep(.16,.66,gravelLobe))
      *(1.-smoothstep(.27,.74,bayinRock-.22*greenFinger));
    diffuseColor.rgb=mix(diffuseColor.rgb,matGrass,pastureReach*meadowCover*(.42+.24*oldSward));
    float downwash=smoothstep(.15,.72,max(runoff,habitat.x))*foothill;
    vec3 drift=vec3(.222,.181,.128)*(.65+.55*turfStep+.28*oldDetail);
    diffuseColor.rgb=mix(diffuseColor.rgb,drift,gravelLobe*pastureReach*(.68-.49*downwash));
    // A wind-scoured chute exposes its mineral floor even where the whole
    // hillside is covered with short turf. Green edges follow quieter runoff.
    float chute=smoothstep(.045,.49,habitat.w);
    vec3 fines=mix(vec3(.067,.055,.036),vec3(.195,.154,.109),turfStep*oldDetail*.64);
    diffuseColor.rgb=mix(diffuseColor.rgb,fines,chute*(.61+.22*litter));
    // On the return basin wall, wind-stripped bands cut diagonally across
    // the turf. Use shot-scale limestone from the local rock atlas and the
    // same dipped datum as the resistant geometry above the incisions.
    float faultWander=rgNoise(vec2(.051*wp.x+.021*wp.z,wp.y*.077-.012*wp.z));
    float brokenStrike=rgNoise(vec2(.020*wp.x-.012*wp.z,.043*wp.z+.015*wp.y));
    float skinBedding=rgNoise(vec2(.029*wp.x+.016*wp.z,stoneBed*.123+brokenStrike*.49));
    float brokenEdge=smoothstep(.13,.74,.57*faultWander+.43*brokenStrike);
    float stripped=smoothstep(.09,.60,.46*skinBedding*brokenEdge+.45*faultWander-.23*seep);
    float exposedBank=max(chute*.97,smoothstep(.065,.36,face)*stripped*.71);
    float returned=returnWall*smoothstep(30.,46.,wp.y);
    bayinBankMix=returned*exposedBank;
    bayinTalusMix=returnWall*smoothstep(.17,.70,habitat.y)*(1.-.62*bayinBankMix);
    if(bayinBankMix>.005){
     vec3 jointScan=textureGrad(clA,bankUV,bankDx,bankDy).rgb;
     bayinBankRelief=textureGrad(clR,bankUV,bankDx,bankDy).rgb;
     float quarry=dot(jointScan,photopic);
     float grain=smoothstep(.044,.205,quarry);
     float shaleSplit=smoothstep(.26,.74,.65*skinBedding+.35*brokenStrike);
     vec3 fresh=mix(vec3(.069,.063,.050),vec3(.267,.217,.151),grain);
     vec3 weathered=mix(vec3(.090,.073,.049),vec3(.216,.172,.113),grain);
     vec3 bedrock=mix(fresh,weathered,shaleSplit);
     bedrock*=mix(.77,1.26,smoothstep(.22,.82,.58*shaleSplit+.42*brokenEdge));
     #ifdef AERIAL_MOUNTAIN
     float rockPhoto=smoothstep(.034,.231,dot(aerialSample.rgb,photopic));
     bedrock*=mix(.68,1.43,rockPhoto);
     #endif
     diffuseColor.rgb=mix(diffuseColor.rgb,bedrock,bayinBankMix*.91);
    }
    if(bayinTalusMix>.005){
     vec3 stones=textureGrad(gC,talusUV,talusDx,talusDy).rgb;
     bayinTalusRelief=textureGrad(gD,talusUV,talusDx,talusDy).rgb;
     float grading=smoothstep(.035,.184,dot(stones,photopic));
     vec3 loose=mix(vec3(.082,.071,.054),vec3(.248,.216,.164),grading);
     loose*=mix(.73,1.21,landMottle*.52+.48*loam);
     diffuseColor.rgb=mix(diffuseColor.rgb,loose,bayinTalusMix*.93);
    }
    // The sward follows real shallow ridges in the terrain and continues
    // the same land cover through the edge of the surveyed surface.
    floodMeadow=meadowBed.x*(1.-smoothstep(.07,.22,face))*(1.-.73*bayinBankMix);
    wetMeadow=max(.67*habitat.z,meadowBed.y);
    float freshGrass=smoothstep(.22,.78,.40*turfStep+.31*oldSward+.29*loam);
    float drained=smoothstep(.30,.72,.61*freshGrass+.39*landMottle);
    float peatEdge=smoothstep(.12,.64,.83*wetMeadow+.11*loam+.06*landMottle);
    float meadowGrain=${pasture?'rockGrain':'smoothstep(.07,.30,litter)'};
    vec3 drySod=mix(vec3(.202,.151,.070),vec3(.085,.117,.050),drained);
    vec3 greenSod=mix(vec3(.069,.105,.044),vec3(.129,.153,.063),freshGrass);
    vec3 peat=mix(vec3(.064,.055,.028),vec3(.045,.072,.030),freshGrass);
    vec3 floodSod=mix(drySod,greenSod,.22+.63*freshGrass);
    floodSod=mix(floodSod,peat,peatEdge*.84);
    vec3 silt=mix(vec3(.084,.068,.042),vec3(.219,.185,.119),meadowGrain);
    floodSod=mix(floodSod,silt,.74*meadowBed.z*(1.-.44*wetMeadow));
    floodSod*=mix(.57,1.54,clamp(.73*meadowGrain+.27*sod,0.,1.));
    diffuseColor.rgb=mix(diffuseColor.rgb,floodSod,floodMeadow*.91);
    bayinChannel=max(shelter*.77,incised)*bayinMeasureMix*(.43+.57*bayinRock);
    }
    #include <roughnessmap_fragment>`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,clamp(.39+.59*bayinSwardRoughness,.56,.96),bayinSwardMask*.58);
    roughnessFactor=mix(roughnessFactor,.57+.40*bayinBankRelief.b,bayinBankMix);
    roughnessFactor=mix(roughnessFactor,.68+.31*bayinTalusRelief.b,bayinTalusMix);
    roughnessFactor=mix(roughnessFactor,mix(.94,.65,wetMeadow),.68*floodMeadow);`)
   .replace('#include <clearcoat_normal_fragment_begin>',`
    vec3 bayinViewNormal=normalize(mat3(viewMatrix)*bayinN);
    float bayinAgreement=smoothstep(.45,.86,dot(terrainAxis,bayinN));
    float bayinShapeFade=1.-smoothstep(1430.,2160.,bayinRange);
    float cutSupport=max(bayinBankMix,bayinTalusMix*.89);
    float retainMesh=max(max(cutSupport,.77*floodMeadow),returnWall*.51*smoothstep(.05,.21,1.-terrainAxis.y));
    normal=normalize(mix(normal,bayinViewNormal,.77*bayinMeasureMix*bayinAgreement*bayinShapeFade*(1.-.92*retainMesh)));
    // A tangent-plane gradient packed from the scan avoids blocks from coarse
    // screen-space height derivatives in grazed ground at shallow incidence.
    vec3 slopeWorld=vec3(bayinSwardSlope.x,0.,bayinSwardSlope.y);
    vec3 slopeView=mat3(viewMatrix)*slopeWorld;
    normal=normalize(normal-.77*(1.-cutSupport)*(slopeView-normal*dot(normal,slopeView)));
    float bankRange=1.-smoothstep(215.,860.,bayinRange);
    vec3 bankNormal=rgBasis(normal,-vViewPosition,bankUV)*rgNorm(bayinBankRelief.rg,.82*bankRange);
    vec3 talusNormal=rgBasis(normal,-vViewPosition,talusUV)*rgNorm(bayinTalusRelief.rg,.63*bankRange);
    normal=normalize(mix(normal,bankNormal,bayinBankMix));
    normal=normalize(mix(normal,talusNormal,bayinTalusMix));
    #include <clearcoat_normal_fragment_begin>`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=1.-.35*bayinChannel;`);
 };
 material.needsUpdate=true;
}
