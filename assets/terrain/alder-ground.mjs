// Contact and directional canopy occlusion occupy two channels of the woodland field.
// A segmented local CPU bake is preferable to hundreds of shadow-only draw calls or another full terrain pass.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';
import {alderCutbankShader} from './alder-cutbank.mjs';
import {alderReachShader} from './alder-reaches.mjs';
import {stampAlderWatershed} from './alder-watershed.mjs';
import {stampAlderSouthReach} from './alder-south-reach.mjs';
import {stampAlderNorthFork} from './alder-north-fork.mjs';
import {stampAlderClassicRegrowth} from './alder-classic-regrowth.mjs';
import {stampAlderEastFork} from './alder-east-fork.mjs';
import {stampAlderCedarCreek} from './alder-cedar-creek.mjs';
import {stampAlderOutwash} from './alder-outwash-basin.mjs';
import {stampAlderOverlook} from './alder-overlook.mjs';
import {stampAlderInterior} from './alder-interior.mjs';

const litterBank=new WeakMap();
const floorBank=new WeakMap();
function alderFloorAtlas(T){
 if(!floorBank.has(T)){
  const uniforms={alderFloorMap:{value:null},alderFloorReady:{value:0}};
  if(canLoadCoastal())coastalTexture(T,'woodland-v98/floor-atlas.webp',false).then(map=>{
   uniforms.alderFloorMap.value=map;
   uniforms.alderFloorReady.value=1;
  }).catch(error=>console.warn('Alder Mill floor atlas unavailable',error));
  floorBank.set(T,uniforms);
 }
 return floorBank.get(T);
}
export function alderLitter(T){
 if(!litterBank.has(T)){
  const maps={alderLitterColor:{value:null}};
  const ready=canLoadCoastal()?coastalTexture(T,'woodland-v98/leaf-litter-color.webp',true,true).then(color=>{
   maps.alderLitterColor.value=color;
  }).catch(error=>console.warn('Alder Mill leaf litter unavailable',error)):Promise.resolve();
  litterBank.set(T,{maps,ready});
 }
 return litterBank.get(T);
}

const shadeBank=new WeakMap();
function shade(T,m){if(!shadeBank.has(m)){const black=new T.DataTexture(new Uint8Array(4),1,1,T.RGBAFormat);black.needsUpdate=true;shadeBank.set(m,{tex:{value:black},rect:{value:new T.Vector4(0,0,1,1)},layers:new Map()});}return shadeBank.get(m);}
export function stampAlder(T,m,stands,layer='verge',ground,sun){
 if(!m||!stands?.length)return 0;
 const s=shade(T,m);
 // Background woodland and verge details settle independently after first paint.
 // Rebuild the merged field so an earlier completed layer is never discarded.
 s.layers.set(layer,stands);
 if(ground)s.ground=ground;
 if(sun?.isDirectionalLight)s.key=sun.position.clone().sub(sun.target.position).normalize();
 // A late layer can arrive after the camera has moved. Use the fixed solar
 // direction of this scene, not the light's camera-relative position.
 const {x:lx,y:ly,z:lz}=s.key??{x:.58,y:.53,z:.69};
 const sx=lx/Math.max(.15,ly),sz=lz/Math.max(.15,ly);
 const span=Math.hypot(sx,sz),ux=span?sx/span:1,uz=span?sz/span:0;
 const all=[...s.layers.keys()].sort().flatMap(key=>s.layers.get(key));
 let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
 for(const [x,z,r,h=0] of all){
  const pad=2+r*1.4+h*.29;
  minX=Math.min(minX,x-pad-h*Math.max(0,sx)*1.42);
  minZ=Math.min(minZ,z-pad-h*Math.max(0,sz)*1.42);
  maxX=Math.max(maxX,x+pad-h*Math.min(0,sx)*1.42);
  maxZ=Math.max(maxZ,z+pad-h*Math.min(0,sz)*1.42);
 }
 const n=Math.max(maxX-minX,maxZ-minZ)>1050?512:384;
 const kx=n/(maxX-minX),kz=n/(maxZ-minZ),data=new Uint8Array(n*n*4);
 {
  const key=[n,minX,minZ,kx,kz].join('/');
  if(s.watershed?.key!==key){
   if(m.userData.alderSouthCut){
    stampAlderWatershed(data,n,minX,minZ,kx,kz);
    stampAlderSouthReach(data,n,minX,minZ,kx,kz);
    stampAlderNorthFork(data,n,minX,minZ,kx,kz);
    stampAlderInterior(data,n,minX,minZ,kx,kz);
    stampAlderOverlook(data,n,minX,minZ,kx,kz);
    stampAlderOutwash(data,n,minX,minZ,kx,kz);
    stampAlderCedarCreek(data,n,minX,minZ,kx,kz);
    stampAlderEastFork(data,n,minX,minZ,kx,kz);
   }else stampAlderClassicRegrowth(data,n,minX,minZ,kx,kz);
   s.watershed={key,mask:data.slice()};
  }else data.set(s.watershed.mask);
 }
 for(const [x,z,rad,height] of all){
  const stemX=(x-minX)*kx,stemZ=(z-minZ)*kz,rx=Math.max(1,rad*kx*1.25),rz=Math.max(1,rad*kz*1.18),
   crownX=stemX+.09*rx,crownZ=stemZ+.14*rz;
  const rootX=Math.max(1.3,rx*.24),rootZ=Math.max(1.3,rz*.24);
  for(let j=Math.max(0,Math.floor(crownZ-rz));j<=Math.min(n-1,Math.ceil(crownZ+rz));j++)for(let i=Math.max(0,Math.floor(crownX-rx));i<=Math.min(n-1,Math.ceil(crownX+rx));i++){
   const d=((i+.5-crownX)/rx)**2+((j+.5-crownZ)/rz)**2;
   const base=((i+.5-stemX)/rootX)**2+((j+.5-stemZ)/rootZ)**2;
   const h=.63*Math.max(0,1-d)**2+.31*Math.max(0,1-base)**2;
   const v=4*(j*n+i);
   data[v]=Math.min(255,data[v]+(255-data[v])*h);
  }
  if(height>4&&s.ground){
   // Intersect the lower crown with the surveyed ground along the actual
   // afternoon sun direction. Gaps remain tied to the same uphill terrain.
   const at=s.ground(x,z)+height*.61;
   const sy=path=>at-path-s.ground(x-sx*path,z-sz*path);
   let lo=0,hi=height*1.42;
   if(sy(hi)>0)continue;
   for(let p=0;p<5;p++){
    const t=(lo+hi)*.5;
    if(sy(t)>0)lo=t;else hi=t;
   }
   const dx=(x-sx*hi-minX)*kx,dz=(z-sz*hi-minZ)*kz;
   const reach=rad+height*.16*span;
   for(let j=Math.max(0,Math.floor(dz-reach*kz));j<=Math.min(n-1,Math.ceil(dz+reach*kz));j++)for(let i=Math.max(0,Math.floor(dx-reach*kx));i<=Math.min(n-1,Math.ceil(dx+reach*kx));i++){
    const a=(i+.5-dx)/kx,b=(j+.5-dz)/kz;
    const u=(a*ux+b*uz)/reach,v=(-a*uz+b*ux)/(rad*.77);
    const cover=Math.max(0,1-u*u-v*v);
    const value=4*(j*n+i)+1;
    data[value]+=Math.round((255-data[value])*.89*cover*cover);
   }
  }
 }
 const t=new T.DataTexture(data,n,n,T.RGBAFormat);t.magFilter=t.minFilter=T.LinearFilter;t.generateMipmaps=false;
 t.name='Alder bole and canopy occlusion';t.needsUpdate=true;
 s.tex.value.dispose();s.tex.value=t;s.rect.value.set(minX,minZ,kx/n,kz/n);
 m.userData.alderContactCount=all.length;
 return stands.length;
}
// Alder Mill only. Three inputs are real Poly Haven Forest Floor albedo/normal and Mossy Rock.
// The default survey shader neutralises *all* albedo channels for regional recolouring.
// Here retain needle/leaf and moss mottling, two moisture states and manual canopy occlusion.
export function alderGround(T,m){
 if(!m||m.userData.alderGrade)return;m.userData.alderGrade=true;const prev=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey.bind(m);
 m.color.setRGB(.22,.23,.18);m.envMapIntensity=.34;
 const southCut=m.userData.alderSouthCut,reach=southCut?alderReachShader():null;
 const sh=shade(T,m),atlas=alderFloorAtlas(T);
 m.onBeforeCompile=shader=>{
 prev(shader);
 Object.assign(shader.uniforms,atlas,{alderAO:sh.tex,alderRect:sh.rect});
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 uniform highp sampler2D alderAO;
 uniform sampler2D alderFloorMap;
 uniform float alderFloorReady;
 uniform vec4 alderRect;
 ${reach?.helpers??''}
 vec3 sampleAlderFloor(vec2 uv,vec2 tile,mat2 footprint){
  const float inner=.484375;
  vec2 atlasUV=tile+vec2(.0078125)+fract(uv)*inner;
  return textureGrad(alderFloorMap,atlasUV,footprint[0]*inner,footprint[1]*inner).rgb;
 }`);
 const mark='diffuseColor.rgb=terrainBase*(.90+.17*broadN+.043*fineN);';
 if(!shader.fragmentShader.includes(mark))return;
 shader.fragmentShader=shader.fragmentShader.replace(mark,`// Albedo in scene-linear values. Bright captured leaves remain small highlights, not a uniform beige plane.
 float canopy=smoothstep(.29,.71,.64*rgNoise(wp.xz*.049+vec2(7.8,13.6))+.36*rgNoise(wp.xz*.135-vec2(2.55,9.)));
 float moss=smoothstep(.22,.72,.49*broadN+.34*fineN+.17*clamp((bb.g-bb.b)*5.+.47,0.,1.));
 float leaf=clamp((aa.r-aa.b*1.19)*1.38,0.,1.),lum=clamp(da*.9+.028,.035,.58);
 vec3 needle=vec3(.081,.052,.024)*(.37+3.4*lum);
 needle=mix(needle,aa*vec3(.213,.174,.116)+vec3(.014,.009,.005),.52);
 needle+=vec3(.038,.016,.003)*leaf*leaf;
 vec3 mossFace=vec3(.037,.073,.021)*(.60+2.14*clamp(db,.036,.65));
 vec2 alderFieldUV=(wp.xz-alderRect.xy)*alderRect.zw;
 vec4 alderCover=texture2D(alderAO,clamp(alderFieldUV,vec2(0.),vec2(1.)));
 vec2 fieldBorder=min(alderFieldUV,1.-alderFieldUV);
 alderCover*=smoothstep(0.,.003,min(fieldBorder.x,fieldBorder.y));
 float stemCover=alderCover.r;
 // Open and wooded areas must read differently at driving speed, including in the
 // distant mip. A wet creek corridor, sunny regenerating meadow patches, and
 // occasional brown windthrow duff replace the previous constant dark green carpet.
 float creekAxis=12.+.22*wp.x+36.*sin(wp.x*.0091);
 float creekY=13.+3.*sin(wp.x*.005);
 float wetBank=(1.-smoothstep(7.,39.,abs(wp.z-creekAxis)))*(1.-smoothstep(2.,11.,wp.y-creekY));
 float habitat=rgNoise(wp.xz*.022+vec2(17.,-8.));
 float smallPatch=rgNoise(wp.xz*.083+vec2(-11.,23.));
 float skylit=smoothstep(.32,.79,.68*habitat+.32*smallPatch)*(1.-.96*stemCover);
 float grassPatches=smoothstep(.27,.75,.50*smallPatch+.21*fineN+.29*habitat)*(1.-wetBank*.5);
 float slash=smoothstep(.31,.69,.53*habitat+.28*smallPatch+.19*fineN)*(1.-wetBank*.4);
 vec3 meadow=mix(vec3(.045,.072,.024),vec3(.124,.144,.062),grassPatches)*(.61+1.75*lum);
 meadow=mix(meadow,needle*vec3(1.23,1.13,1.02),slash*.43);
 vec3 bankMoss=mix(mossFace,vec3(.028,.057,.023),.44)*(.76+.42*fineN);
 float fallenLitter=smoothstep(.46,.74,smallPatch*.62+.23*fineN+.15*leaf)*(1.-wetBank*.65);
 vec3 woodland=mix(needle,mossFace,.15+.58*moss)*(.54+.52*canopy)*(.84+.24*fineN);
 woodland=mix(woodland,needle*1.40,fallenLitter*.56);
 woodland=mix(woodland,meadow,skylit*.78);
 woodland=mix(woodland,bankMoss,wetBank*.65);
 // Unplanted convex faces expose gravelly till. The softer, damp runs in
 // between hold dark fescue and moss in contour-following patches.
 float alderSlope=smoothstep(.015,.16,angleProxy),alderFarSlope=smoothstep(38.,246.,length(vViewPosition));
 vec2 alderWarp=vec2(rgNoise(wp.xz*.018+vec2(-2.2,4.)),rgNoise(wp.xz*.025+vec2(7.6,1.7)));
 vec2 alderTillUV=mat2(.83,.557,-.557,.83)*wp.xz*.047+alderWarp*.50;
 float alderGravel=smoothstep(.036,.25,dot(texture2D(gC,alderTillUV).rgb,vec3(.2126,.7152,.0722)));
 vec2 alderRunoffUV=vec2((wp.x+.34*wp.z)*.062,(wp.z-.34*wp.x)*.031)+alderWarp*.70;
 float alderRunoff=rgNoise(alderRunoffUV);
 float alderStones=smoothstep(.39,.79,alderRunoff*.36+alderGravel*.41+smallPatch*.23+.19*alderSlope);
 float alderSwardCover=smoothstep(.18,.75,habitat*.43+.38*alderRunoff+.19*alderWarp.x);
 vec3 alderColluvium=mix(vec3(.068,.068,.054),vec3(.154,.134,.107),.39*alderGravel+.61*alderRunoff);
 vec3 alderSward=mix(vec3(.040,.067,.026),vec3(.113,.135,.059),.78*alderSwardCover+.22*alderGravel);
 vec3 alderHillside=mix(alderSward,alderColluvium,alderStones)*mix(.93,1.06,alderGravel);
 float alderOpenSoil=(1.-.91*max(stemCover,alderCover.g))*(1.-.76*wetBank);
 float alderWestFace=(1.-smoothstep(.54,1.06,length((wp.xz-vec2(-727.,40.))/vec2(255.,301.))));
 float alderHillsideWeight=alderOpenSoil*(.30+.32*alderSlope+.24*alderFarSlope)*(1.-.73*alderWestFace);
 woodland=mix(woodland,alderHillside,alderHillsideWeight);
 // Damp toe slopes retain a mossy transition between creek shrubs and
 // the freely drained, gravelly upper face.
 float mossToe=wetBank*(1.-.73*alderSlope)*smoothstep(.26,.75,smallPatch*.46+.54*alderRunoff);
 woodland=mix(woodland,bankMoss*(.87+.30*alderGravel),mossToe*.66);
 float alderFacing=0.;
 #if NUM_DIR_LIGHTS > 0
  alderFacing=dot(mat3(viewMatrix)*terrainAxis,directionalLights[0].direction);
 #endif
 float alderFaceLight=smoothstep(.18,.72,alderFacing);
 woodland*=mix(1.,mix(.75,1.10,alderFaceLight)*(.86+.24*habitat),alderWestFace*.61);
 ${shader.uniforms.terrainAerial?`
 // The aerial stones form irregular, cooler openings among the needles.
 // Preserve the capture's lightness and mineral / moss distribution. Keep
 // the measured trunk shade and creek bank on top of that surface.
 float mossChroma=clamp(1.6*(aerialSample.g-aerialSample.b)/max(aerialLuma,.035),0.,1.);
 float mineralPatch=(1.-smoothstep(.16,.84,mossChroma))*(1.-.63*wetBank);
 float fieldBreak=smoothstep(.20,.69,.45*smallPatch+.55*fineN);
 vec3 forestStone=mix(vec3(.048,.045,.036),vec3(.155,.141,.117),fieldBreak);
 woodland=mix(woodland,forestStone,min(.77,mineralPatch*(.45+.54*skylit)*(1.-.86*stemCover)));
 woodland*=mix(vec3(1.),aerialHue*clamp(1.+1.25*(aerialRangeColor-1.),.47,1.55),aerialWeight*.64);
 `:''}
 ${reach?.ground??''}
 ${southCut?`
 // Moisture and stand structure share the edited drainage geometry. Use
 // the existing scanned fine material on exposed benches and dark soil.
 wetBank=max(wetBank,alderCover.b*.75);
 float watershedStone=alderCover.b*alderStones*(.28+.58*alderSlope);
 float recentCut=smoothstep(.61,.91,alderCover.a)*(1.-.74*stemCover);
 vec3 watershedWet=mix(alderColluvium*vec3(.67,.70,.63),bankMoss,.54+.33*alderRunoff);
 woodland=mix(woodland,woodland*vec3(.62,.74,.60),alderCover.a*.66);
 woodland=mix(woodland,watershedWet,alderCover.b*(1.-.44*stemCover)*.85);
 woodland=mix(woodland,alderColluvium*.81,watershedStone*.73);
 vec3 cutMineral=mix(alderColluvium*vec3(.94,.82,.69),alderSward*.74,alderRunoff*.53);
 woodland=mix(woodland,cutMineral,recentCut*.74);
 // The east drainage bed is shaded moss and broken needle litter. Use the
 // authored moisture field only within the bridge exit's own subcatchment.
 float eastFork=(1.-smoothstep(.52,1.05,length((wp.xz-vec2(814.,85.))/vec2(111.,76.))));
 float eastWet=eastFork*smoothstep(.14,.67,alderCover.b+.46*alderCover.a);
 woodland=mix(woodland,mix(bankMoss,needle*.84,.27+.42*alderRunoff),eastWet*.66);
 // The exposed faces follow the sculpted banks. Use vertical rock
 // projection where an aerial or horizontal sample would smear them.
 float tillFace=smoothstep(.056,.245,angleProxy)*smoothstep(.09,.64,max(alderCover.b,alderCover.a))
  *(1.-.75*stemCover)*(.52+.48*alderRunoff);
 if(tillFace>.017){
  vec2 wallUV=(abs(terrainAxis.x)>abs(terrainAxis.z)?bx:bz)*.82;
  float tillPhoto=dot(texture2D(clA,wallUV).rgb,vec3(.21,.72,.07));
  float bedding=rgNoise(vec2(wp.y*.63+.11*wp.x,.042*wp.z+.029*wp.x));
  vec3 till=mix(vec3(.057,.052,.043),vec3(.158,.137,.108),smoothstep(.037,.25,tillPhoto)*.78+.22*bedding);
  woodland=mix(woodland,till,tillFace*.81);
 }
 `:''}
 ${southCut?`float southCutWet=0.,southCutStone=0.;${alderCutbankShader()}`:`
 // Moss takes hold down in the shaded classic draw. Open crests still show
 // dry gravel and leave the soil between retained timber readable.
 wetBank=max(wetBank,alderCover.b*.82);
 float classicDuff=alderCover.a*mix(.54,.94,smallPatch)*(1.-.42*alderStones);
 vec3 bankSoil=mix(needle*.74,bankMoss*.83,.33+.55*alderRunoff);
 woodland=mix(woodland,bankSoil,classicDuff*.82);
 woodland=mix(woodland,mix(alderColluvium*.67,bankMoss,.58),alderCover.b*.73);
 `}
 // The photograph covers three metres of moss, leaves and sticks at full
 // width. The rotated projection matches the leaf-litter normal maps below.
 vec2 leafUV=vec2(.91*wp.x-.414*wp.z,.414*wp.x+.91*wp.z)/3.;
 vec2 leafUV2=vec2(-leafUV.y,leafUV.x)+vec2(.27,.58);
 float leafTwist=smoothstep(.3,.68,smallPatch);
 float alderRange=length(vViewPosition);
 // Deposit duff on stable slope and beneath real stands. Read the soil
 // response from the surveyed swales between stands and beneath the canopy.
 float soilDrainage=max(wetBank,mossToe);
 float rootsAndDuff=max(stemCover,.74*fallenLitter);
 float exposedBank=smoothstep(.09,.35,angleProxy)*(1.-.73*rootsAndDuff);
 float litterWeight=(1.-smoothstep(110.,248.,alderRange))*(1.-.82*cliffMix)
  *mix(.24,.89,max(.58*fallenLitter,.88*rootsAndDuff))*(1.-.58*exposedBank)*alderFloorReady;
 ${southCut?'litterWeight*=1.-.72*southCutStone;':''}
 mat2 leafGrad=mat2(dFdx(leafUV),dFdy(leafUV));
 mat2 leafGrad2=mat2(dFdx(leafUV2),dFdy(leafUV2));
 if(litterWeight>.005){
  vec3 leafA=sRGBTransferEOTF(vec4(sampleAlderFloor(leafUV,vec2(0.,.5),leafGrad),1.)).rgb;
  vec3 leafB=sRGBTransferEOTF(vec4(sampleAlderFloor(leafUV2,vec2(0.,.5),leafGrad2),1.)).rgb;
  vec3 photographicDuff=mix(leafA,leafB,leafTwist);
  photographicDuff*=mix(vec3(.83,.77,.72),vec3(.48,.53,.44),soilDrainage*.67);
  woodland=mix(woodland,photographicDuff,litterWeight);
 }
 // Fine washed material survives in low-grade rills and exposed openings
 // under crowns. Dry convex shoulders keep their coarse stone and duff.
 float lowGrade=1.-smoothstep(.20,.78,alderSlope);
 float rills=smoothstep(.28,.75,.48*alderRunoff+.31*smallPatch+.21*wetBank);
 float shadeSoil=smoothstep(.22,.82,stemCover+.33*alderCover.g)*(1.-.55*fallenLitter);
 float mudWeight=alderFloorReady*(1.-smoothstep(95.,220.,alderRange))*(1.-.89*cliffMix)
  *mix(.30,1.,lowGrade)*rills*mix(.31,.88,max(soilDrainage,shadeSoil))*(1.-.58*litterWeight);
 ${southCut?'mudWeight*=1.-.80*southCutStone;':''}
 vec2 mudUV=vec2(.658*wp.x+.753*wp.z,-.753*wp.x+.658*wp.z)/2.35;
 mat2 mudGrad=mat2(dFdx(mudUV),dFdy(mudUV));
 if(mudWeight>.005){
  vec3 mudColor=sRGBTransferEOTF(vec4(sampleAlderFloor(mudUV,vec2(0.),mudGrad),1.)).rgb;
  vec3 dampSoil=mudColor*mix(vec3(.82,.76,.69),vec3(.64,.69,.59),soilDrainage);
  woodland=mix(woodland,dampSoil,mudWeight);
 }
 // Aerial hue gives slope-scale context. Keep the scan's measured contrast
 // in diffuse terms; do not fold stem occlusion into pigment or final radiance.
 // On the north slopes, moss spreads laterally between the lowest
 // branches. Retain the mineral cracks from the local Mossy Rock scan.
 float substrateOcclusion=smoothstep(.04,.74,stemCover);
 float greenEdge=smoothstep(.21,.64,.27*alderCover.b+.23*alderCover.a+
  .34*stemCover+.19*alderCover.g+.37*smallPatch+.17*moss);
 float groundWindow=(1.-.82*cliffMix)*(1.-smoothstep(126.,338.,alderRange));
 vec2 mossUV=vec2(wp.x*.129+wp.z*.081,wp.z*.129-wp.x*.081+wp.y*.023);
 vec3 mossFloor=texture2D(gC,mossUV).rgb;
 float mineralLuma=dot(mossFloor,vec3(.23,.68,.09));
 float lichens=smoothstep(.02,.32,(mossFloor.g-mossFloor.b)/max(.061,mineralLuma));
 float carpet=groundWindow*greenEdge*(.28+.35*lichens+.14*soilDrainage);
 vec3 mossClump=mix(mossFloor*vec3(.45,.47,.29),vec3(.069,.100,.032)*
  clamp(mineralLuma*4.9,.31,1.76),.27+.42*lichens);
 woodland=mix(woodland,mossClump,carpet);
 // Carry the forested slope through the texture mip transition. The
 // high, open tills drain lighter than shaded draws, with a weathered
 // mix of exposed gravel and moss. Reuse the local stone photograph.
 float upland=smoothstep(94.,277.,alderRange)*smoothstep(34.,104.,wp.y);
 float drawShade=smoothstep(.23,.78,.37*alderRunoff+.41*habitat+.32*stemCover);
 float divideShelf=smoothstep(.37,.83,.42*alderSlope+.21*smallPatch+.37*alderGravel);
 vec3 tillRib=alderColluvium*(.70+.74*alderGravel);
 vec3 mossDraw=mix(alderSward*.72,bankMoss,.31+.45*drawShade);
 vec3 uplandSoil=mix(mossDraw,tillRib,divideShelf*(1.-.72*drawShade));
 woodland=mix(woodland,uplandSoil,upland*(.46+.39*alderSlope)*(1.-.43*stemCover));
 // A stand occupies the lower lee slopes. Steeper, exposed rock faces
 // show through it. Derive the floor and the clearings from the same
 // measured canopy footprints that locate the standing timber.
 float slopingGrove=smoothstep(.08,.58,stemCover)*(1.-smoothstep(.11,.37,angleProxy));
 float forestToe=smoothstep(.05,.46,alderCover.g+.64*stemCover);
 float moistSlope=clamp(.47*alderRunoff+.31*drawShade+.22*smallPatch,0.,1.);
 vec3 groveFloor=mix(needle*.73,bankMoss,moistSlope)*(.58+.23*alderGravel);
 woodland=mix(woodland,groveFloor,upland*slopingGrove*.88);
 // Under the shrub skirt, root litter and clonal moss follow cracks in
 // the scanned soil. Preserve the dry, brighter gravel between colonies.
 float leafEdge=groundWindow*forestToe*smoothstep(.14,.68,lichens*.44+.27*alderGravel+.29*canopy);
 woodland=mix(woodland,mossClump*(.63+.27*moistSlope),leafEdge*.76);
 float bareFace=cliffMix*(1.-.79*slopingGrove);
 // The original 5 m rock sample mips to a flat grey in the high valleys.
 // Carry its fractures into the large outcrops, on the vertical plane of
 // each flank. A separate mineral field breaks up the 60–90 m bands.
 float upperFace=upland*smoothstep(.031,.29,angleProxy)*(1.-.88*slopingGrove);
 vec2 ledgeUV=(basisW.x>basisW.z?bx:bz)*vec2(.066,.087)+.13*alderWarp;
 vec2 ledgeDx=dFdx(ledgeUV),ledgeDy=dFdy(ledgeUV);
 vec3 upperRock=terrainBase;
 if(upperFace>.008){
  vec3 fissure=textureGrad(clA,ledgeUV,ledgeDx,ledgeDy).rgb;
  float reliefLuma=dot(fissure,vec3(.213,.715,.072));
  float ledge=smoothstep(.035,.245,reliefLuma);
  float colonised=smoothstep(.18,.72,.56*moistSlope+.37*alderRunoff+.23*stemCover-.26*angleProxy);
  vec3 exposed=mix(vec3(.049,.044,.033),vec3(.162,.148,.130),ledge);
  vec3 cushion=mix(vec3(.029,.046,.022),vec3(.079,.087,.063),ledge);
  upperRock=mix(terrainBase,mix(exposed,cushion,colonised),upperFace*.84);
  woodland=mix(woodland,mix(exposed,cushion,colonised),upperFace*.48);
 }
 diffuseColor.rgb=mix(woodland*.82,upperRock,.86*bareFace${southCut?'*(1.-.82*southCutStone)':''});
 // The new glacial faces share the same soil and moss response at their
 // toe. Above grade use the measured lichen surface even on the shallow
 // benches. The vertex ramp is outside the range of the forest soil tint.
 float skagitLedge=0.;
 #ifdef USE_COLOR
  skagitLedge=smoothstep(.36,.87,vColor.r);
 #endif
 float splitBank=smoothstep(.024,.17,angleProxy)*(.23+.67*alderOpenSoil);
 float schist=max(skagitLedge,splitBank);
 // Dip the foliation into the bank. Use a second scan on a wider scale
 // for exposure and oxidation so that the metres-wide colour variation
 // survives where the local soil mips out among the trees.
 vec2 bedPlane=vec2(.78*wp.x+.626*wp.z,.49*wp.x-.59*wp.z+.92*wp.y);
 vec2 jointUV=bedPlane*vec2(.059,.073)+.085*alderWarp;
 vec2 jointDx=dFdx(jointUV),jointDy=dFdy(jointUV);
 if(schist>.014){
  vec3 crust=textureGrad(gC,jointUV,jointDx,jointDy).rgb;
  float lithic=dot(crust,vec3(.2126,.7152,.0722));
  float mossIsland=smoothstep(.14,.82,(crust.g-crust.b)*3.9+alderRunoff*.43+.24*wetBank);
  float lightness=clamp(.18+3.4*lithic,.21,1.48);
  vec3 schistFace=mix(vec3(.061,.058,.053),vec3(.143,.141,.121),alderGravel*.35+.65*drawShade);
  vec3 lichen=mix(vec3(.034,.047,.022),vec3(.083,.095,.042),moistSlope);
  vec3 chipped=mix(schistFace,lichen,mossIsland*.84)*lightness;
  // Isolated gravel is carried downslope between retained bedrock toes.
  float saprolite=smoothstep(.19,.67,.62*alderGravel+.38*habitat-.21*wetBank);
  chipped*=mix(.74,1.11,saprolite);
  chipped*=mix(.64,1.14,.50*alderStones+.50*smallPatch);
  diffuseColor.rgb=mix(diffuseColor.rgb,chipped,.92*schist);
 }
 float alderDuff=groundWindow*(1.-smoothstep(.065,.24,angleProxy))*(1.-skagitLedge);
 float regrowth=smoothstep(.25,.72,moss+.15*smallPatch-.27*wetBank);
 vec3 herbBed=mix(needle*.76,mossClump*.83,regrowth);
 diffuseColor.rgb=mix(diffuseColor.rgb,herbBed,.51*alderDuff*(1.-.38*stemCover));
 `).replace('#include <lights_physical_fragment>',`
  if(litterWeight>.005){
   vec3 aLeaf=sampleAlderFloor(leafUV,vec2(.5),leafGrad);
   vec3 bLeaf=sampleAlderFloor(leafUV2,vec2(.5),leafGrad2);
   float litterRelief=mix(.78,.35,smoothstep(35.,135.,alderRange));
   vec3 leafNormalA=rgBasis(vb,-vViewPosition,leafUV)*rgNorm(aLeaf.rg,litterRelief);
   vec3 leafNormalB=rgBasis(vb,-vViewPosition,leafUV2)*rgNorm(bLeaf.rg,litterRelief);
   normal=normalize(mix(normal,mix(leafNormalA,leafNormalB,leafTwist),litterWeight));
   float litterRough=mix(aLeaf.b,bLeaf.b,leafTwist);
   roughnessFactor=mix(roughnessFactor,clamp(litterRough-.14*soilDrainage,.58,.99),litterWeight);
  }
  if(mudWeight>.005){
   vec3 surface=sampleAlderFloor(mudUV,vec2(.5,0.),mudGrad);
   float soilRelief=mix(.78,.31,smoothstep(38.,137.,alderRange));
   vec3 mudNormal=rgBasis(vb,-vViewPosition,mudUV)*rgNorm(surface.rg,soilRelief);
   normal=normalize(mix(normal,mudNormal,mudWeight));
   roughnessFactor=mix(roughnessFactor,clamp(surface.b-.16*soilDrainage,.49,.97),mudWeight);
  }
  vec3 wetRock=texture2D(gD,mossUV).rgb;
  vec3 growthNormal=rgBasis(vb,-vViewPosition,mossUV)*rgNorm(wetRock.rg,.68*fade);
  normal=normalize(mix(normal,growthNormal,carpet));
  roughnessFactor=mix(roughnessFactor,clamp(wetRock.b-.09*soilDrainage,.61,.96),carpet);
  mat3 ledgeBasis=rgBasis(vb,-vViewPosition,ledgeUV);
  if(upperFace>.008){
   vec3 upperNR=textureGrad(clR,ledgeUV,ledgeDx,ledgeDy).rgb;
   vec3 ledgeN=ledgeBasis*rgNorm(upperNR.rg,.64);
   normal=normalize(mix(normal,ledgeN,upperFace*.78));
   roughnessFactor=mix(roughnessFactor,clamp(upperNR.b,.60,.98),upperFace*.83);
  }
  mat3 jointFrame=rgBasis(vb,-vViewPosition,jointUV);
  if(schist>.014){
   vec3 fractureNR=textureGrad(gD,jointUV,jointDx,jointDy).rgb;
   vec3 splitN=jointFrame*rgNorm(fractureNR.rg,.91);
   normal=normalize(mix(normal,splitN,.74*schist));
   roughnessFactor=mix(roughnessFactor,clamp(fractureNR.b-.14*wetBank,.42,.97),schist*.86);
  }
  ${southCut?'roughnessFactor=mix(roughnessFactor,.69,southCutWet*.53);':''}
  #include <lights_physical_fragment>`).replace('#include <aomap_fragment>',`
 #include <aomap_fragment>
 #if NUM_DIR_LIGHTS > 0 && !defined(STATIC_SITE_LIGHT)
  float clearKey=smoothstep(.91,2.35,max(directionalLights[0].color.r,directionalLights[0].color.g));
  // A site visibility atlas already contains the stand silhouettes. The
  // projected field only substitutes for it on the compatibility path.
  float canopyShadow=clearKey*alderCover.g*smoothstep(29.,85.,alderRange);
  reflectedLight.directDiffuse*=1.-.87*canopyShadow;
  reflectedLight.directSpecular*=1.-.92*canopyShadow;
 #endif
 // The HDR probe contains an open sky. Occlude its diffuse and specular
 // contributions separately from sun and preserve colour at root contact.
 float localSky=1.-.83*substrateOcclusion;
 reflectedLight.indirectDiffuse*=mix(vec3(.56,.62,.55),vec3(.97,.98,.94),localSky);
 reflectedLight.indirectSpecular*=localSky*(1.-.52*alderCover.g);
 `);
 };m.customProgramCacheKey=()=>key()+'-alder-duff-response-3'+(southCut?'-south-cut':'');m.needsUpdate=true;
}

// High-traffic dock hardstand: large poured slab joints, stains near handling zones, subdued concrete vs freshly pale plaster.
// This is the actual Concrete Floor relief/roughness texture, not the corrugated PBR applied to cranes.
export function portApron(T,m){if(!m||m.userData.workingApron)return;m.userData.workingApron=true;
 const prev=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey.bind(m);m.color.setRGB(.43,.47,.49);m.envMapIntensity=.46;
 m.onBeforeCompile=s=>{prev(s);const marker='diffuseColor.rgb=terrainBase*(.90+.17*broadN+.043*fineN);';s.fragmentShader=s.fragmentShader.replace(marker,
 `float apronField=rgNoise(wp.xz*.031+vec2(9.,3.));vec2 pSlab=vec2(.97*wp.x+.23*wp.z,-.23*wp.x+.97*wp.z);
 vec2 grid=pSlab/vec2(4.75,6.40);vec2 ij=abs(fract(grid+.5)-.5);vec2 deriv=fwidth(grid);float gap=min(smoothstep(.007,.017+deriv.x,ij.x),smoothstep(.005,.014+deriv.y,ij.y));
 float repairs=smoothstep(.64,.79,apronField)*.19+.028*rgHash(floor(grid+.5));float gritLight=clamp(.41+1.87*da,.26,1.69);
 vec3 aged=mix(vec3(.125,.135,.138),vec3(.175,.151,.123),.57*apronField)*gritLight*(1.-repairs)*(.76+.24*gap);
 // Narrow wharf service lanes run between patches of older poured hardstand.
 // Break their edges around slab repairs and preserve unmarked working space.
 float yard=smoothstep(124.,131.,wp.z)*(1.-smoothstep(204.,217.,wp.z));
 float dirtyEdge=rgNoise(vec2(wp.x*.83,wp.z*.35));
 float lane=smoothstep(-240.,-238.,wp.x+.72*dirtyEdge)*(1.-smoothstep(-229.4,-228.1,wp.x+.75*dirtyEdge))*yard;
 vec3 laneWear=mix(vec3(.058,.071,.071),vec3(.123,.135,.128),.55*apronField+.43*dirtyEdge);
 aged=mix(aged,laneWear*gritLight,lane*.83);
 float parkingEdge=abs(wp.x+227.7+.17*(dirtyEdge-.5));
 float wornMark=(1.-smoothstep(.025,.093+fwidth(wp.x),parkingEdge))*step(.13,fract(wp.z*.056))*yard;
 aged=mix(aged,vec3(.31,.265,.126)*gritLight,wornMark*.74);
 diffuseColor.rgb=mix(aged,terrainBase,cliffMix*.83);
 `).replace('#include <opaque_fragment>','outgoingLight*=vec3(.76,.78,.78);\n#include <opaque_fragment>');};m.customProgramCacheKey=()=>key()+'-dock-concrete-r1';m.needsUpdate=true;}
