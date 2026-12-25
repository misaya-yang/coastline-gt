// Contact and directional canopy occlusion occupy two channels of the woodland field.
// A segmented local CPU bake is preferable to hundreds of shadow-only draw calls or another full terrain pass.
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

const litterBank=new WeakMap();
export function alderLitter(T){
 if(!litterBank.has(T)){
  const maps={
   alderLitterColor:{value:null},alderLitterSurface:{value:null},alderLitterReady:{value:0}
  };
  const ready=canLoadCoastal()?Promise.all([
   coastalTexture(T,'woodland-v98/leaf-litter-color.webp',true,true),
   coastalTexture(T,'woodland-v98/leaf-litter-surface.webp',false,true)
  ]).then(([color,surface])=>{
   maps.alderLitterColor.value=color;
   maps.alderLitterSurface.value=surface;
   maps.alderLitterReady.value=1;
  }).catch(error=>console.warn('Alder Mill leaf litter unavailable',error)):Promise.resolve();
  litterBank.set(T,{maps,ready});
 }
 return litterBank.get(T);
}

const shadeBank=new WeakMap();
function shade(T,m){if(!shadeBank.has(m)){const black=new T.DataTexture(new Uint8Array([0,0]),1,1,T.RGFormat);black.needsUpdate=true;shadeBank.set(m,{tex:{value:black},rect:{value:new T.Vector4(0,0,1,1)},layers:new Map()});}return shadeBank.get(m);}
export function stampAlder(T,m,stands,layer='verge',ground){
 if(!m||!stands?.length)return 0;
 const s=shade(T,m);
 // Background woodland and verge details settle independently after first paint.
 // Rebuild the merged field so an earlier completed layer is never discarded.
 s.layers.set(layer,stands);
 if(ground)s.ground=ground;
 const all=[...s.layers.keys()].sort().flatMap(key=>s.layers.get(key)),n=384;
 const minX=Math.min(...all.map(p=>p[0]-p[2]*1.4-(p[3]??0)*1.45))-2,minZ=Math.min(...all.map(p=>p[1]-p[2]*1.4-(p[3]??0)*1.55))-2,
  maxX=Math.max(...all.map(p=>p[0]+p[2]*1.4))+2,maxZ=Math.max(...all.map(p=>p[1]+p[2]*1.4))+2;
 const kx=n/(maxX-minX),kz=n/(maxZ-minZ),data=new Uint8Array(n*n*2);
 for(const [x,z,rad,height] of all){
  const stemX=(x-minX)*kx,stemZ=(z-minZ)*kz,rx=Math.max(1,rad*kx*1.25),rz=Math.max(1,rad*kz*1.18),
   crownX=stemX+.09*rx,crownZ=stemZ+.14*rz;
  const rootX=Math.max(1.3,rx*.24),rootZ=Math.max(1.3,rz*.24);
  for(let j=Math.max(0,Math.floor(crownZ-rz));j<=Math.min(n-1,Math.ceil(crownZ+rz));j++)for(let i=Math.max(0,Math.floor(crownX-rx));i<=Math.min(n-1,Math.ceil(crownX+rx));i++){
   const d=((i+.5-crownX)/rx)**2+((j+.5-crownZ)/rz)**2;
   const base=((i+.5-stemX)/rootX)**2+((j+.5-stemZ)/rootZ)**2;
   const h=.63*Math.max(0,1-d)**2+.31*Math.max(0,1-base)**2;
   const v=2*(j*n+i);
   data[v]=Math.min(255,data[v]+(255-data[v])*h);
  }
  if(height>4&&s.ground){
   // Intersect the lower crown with the surveyed ground along the actual
   // afternoon sun direction. Gaps remain tied to the same uphill terrain.
   const at=s.ground(x,z)+height*.61;
   const sy=path=>at-path-s.ground(x-1.094*path,z-1.302*path);
   let lo=0,hi=height*1.42;
   if(sy(hi)>0)continue;
   for(let p=0;p<5;p++){
    const t=(lo+hi)*.5;
    if(sy(t)>0)lo=t;else hi=t;
   }
   const dx=(x-1.094*hi-minX)*kx,dz=(z-1.302*hi-minZ)*kz;
   const reach=rad+height*.39;
   for(let j=Math.max(0,Math.floor(dz-reach*kz));j<=Math.min(n-1,Math.ceil(dz+reach*kz));j++)for(let i=Math.max(0,Math.floor(dx-reach*kx));i<=Math.min(n-1,Math.ceil(dx+reach*kx));i++){
    const a=(i+.5-dx)/kx,b=(j+.5-dz)/kz;
    const u=(a*.643+b*.766)/(rad+height*.27),v=(-a*.766+b*.643)/(rad*.77);
    const cover=Math.max(0,1-u*u-v*v);
    const value=2*(j*n+i)+1;
    data[value]+=Math.round((255-data[value])*.89*cover*cover);
   }
  }
 }
 const t=new T.DataTexture(data,n,n,T.RGFormat);t.magFilter=t.minFilter=T.LinearFilter;t.generateMipmaps=false;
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
 m.color.setRGB(.22,.23,.18);m.envMapIntensity=.23;
 const sh=shade(T,m),litter=alderLitter(T);
 m.onBeforeCompile=shader=>{
 prev(shader);
 Object.assign(shader.uniforms,litter.maps,{alderAO:sh.tex,alderRect:sh.rect});
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 uniform highp sampler2D alderAO;
 uniform sampler2D alderLitterColor,alderLitterSurface;
 uniform float alderLitterReady;
 uniform vec4 alderRect;`);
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
 vec2 alderCover=texture2D(alderAO,clamp((wp.xz-alderRect.xy)*alderRect.zw,vec2(0.),vec2(1.))).rg;
 float stemCover=alderCover.r;
 // Open and wooded areas must read differently at driving speed, including in the
 // distant mip. A wet creek corridor, sunny regenerating meadow patches, and
 // occasional brown windthrow duff replace the previous constant dark green carpet.
 float creekAxis=12.+.22*wp.x+36.*sin(wp.x*.0091);
 float wetBank=1.-smoothstep(7.,35.,abs(wp.z-creekAxis));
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
 float alderSwardCover=smoothstep(.21,.74,habitat*.45+.33*alderRunoff+.22*alderWarp.x);
 vec3 alderColluvium=mix(vec3(.068,.068,.054),vec3(.154,.134,.107),.39*alderGravel+.61*alderRunoff);
 vec3 alderSward=mix(vec3(.040,.067,.026),vec3(.113,.135,.059),.78*alderSwardCover+.22*alderGravel);
 vec3 alderHillside=mix(alderSward,alderColluvium,alderStones)*mix(.93,1.06,alderGravel);
 float alderOpenSoil=(1.-.91*max(stemCover,alderCover.g))*(1.-.76*wetBank);
 float alderWestFace=(1.-smoothstep(.54,1.06,length((wp.xz-vec2(-727.,40.))/vec2(255.,301.))));
 float alderHillsideWeight=alderOpenSoil*(.30+.32*alderSlope+.24*alderFarSlope)*(1.-.73*alderWestFace);
 woodland=mix(woodland,alderHillside,alderHillsideWeight);
 float alderFacing=dot(terrainAxis,normalize(vec3(.58,.53,.69)));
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
 woodland=mix(woodland,forestStone,min(.77,mineralPatch*(.45+.54*skylit)));
 woodland*=mix(vec3(1.),aerialHue*clamp(1.+1.25*(aerialRangeColor-1.),.47,1.55),aerialWeight*.64);
 `:''}
 // The photograph covers three metres of moss, leaves and sticks at full
 // width. The rotated projection matches the leaf-litter normal maps below.
 vec2 leafUV=vec2(.91*wp.x-.414*wp.z,.414*wp.x+.91*wp.z)/3.;
 vec2 leafUV2=vec2(-leafUV.y,leafUV.x)+vec2(.27,.58);
 float leafTwist=smoothstep(.3,.68,smallPatch);
 float litterWeight=(1.-smoothstep(72.,172.,length(vViewPosition)))*(1.-.91*cliffMix)
  *(.22+.60*max(wetBank,stemCover)+.51*fallenLitter)*alderLitterReady;
 if(litterWeight>.005){
  vec3 photographicDuff=mix(texture2D(alderLitterColor,leafUV).rgb,
   texture2D(alderLitterColor,leafUV2).rgb,leafTwist);
  photographicDuff*=mix(vec3(.85,.70,.65),vec3(.58,.65,.50),wetBank*.56);
  woodland=mix(woodland,photographicDuff,litterWeight*.85);
 }
 diffuseColor.rgb=mix(woodland*(1.-.67*stemCover),terrainBase,.86*cliffMix);
 `).replace('#include <lights_physical_fragment>',`
  if(litterWeight>.005){
   vec3 aLeaf=texture2D(alderLitterSurface,leafUV).rgb;
   vec3 bLeaf=texture2D(alderLitterSurface,leafUV2).rgb;
   vec3 leafNormalA=rgBasis(vb,-vViewPosition,leafUV)*rgNorm(aLeaf.rg,.51);
   vec3 leafNormalB=rgBasis(vb,-vViewPosition,leafUV2)*rgNorm(bLeaf.rg,.51);
   normal=normalize(mix(normal,mix(leafNormalA,leafNormalB,leafTwist),litterWeight*.83));
   roughnessFactor=mix(roughnessFactor,clamp(mix(aLeaf.b,bLeaf.b,leafTwist),.63,.98),litterWeight);
  }
  #include <lights_physical_fragment>`).replace('#include <aomap_fragment>',`
 #include <aomap_fragment>
 #if NUM_DIR_LIGHTS > 0
  float clearKey=smoothstep(.91,2.35,max(directionalLights[0].color.r,directionalLights[0].color.g));
  float canopyShadow=clearKey*alderCover.g*smoothstep(27.,76.,length(vViewPosition));
  reflectedLight.directDiffuse*=1.-.81*canopyShadow;
  reflectedLight.directSpecular*=1.-.89*canopyShadow;
 #endif
 `).replace('#include <opaque_fragment>',`// In dense wood cover, the open-sky probe must not wash the entire floor with sky-specular.
 float nearFloor=1.-smoothstep(109.,282.,length(vViewPosition));outgoingLight*=mix(mix(vec3(.52,.61,.57),vec3(.94,.90,.75),skylit*.76),vec3(.75,.80,.72),1.-nearFloor);
#include <opaque_fragment>`);
 };m.customProgramCacheKey=()=>key()+'-alder-litter-map';m.needsUpdate=true;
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
