import {rockCode} from './strata.mjs';
import {slopeSection} from './chinle.mjs';
import {loadRelief} from '../../../assets/terrain/mesa-survey/relief.mjs';
import {loadBeds,loadScree} from '../../../assets/terrain/mesa-beds/index.mjs';
import {loadWash} from '../../../assets/terrain/mesa-wash/index.mjs';
import {loadOrthophoto} from '../../../assets/terrain/mesa-orthophoto/index.mjs';

const varying=`
 varying vec3 mesaP,mesaN;
 varying vec4 mesaGrade;
`;
const surface=`
 uniform sampler2D mesaAerial,mesaSand,mesaRock,mesaSandNR,mesaRockNR,mesaFoot;
 uniform vec4 mesaExtent,mesaContacts,mesaWashScale;
 uniform sampler2D mesaWash,mesaWashNR,mesaFlow;
 uniform vec4 mesaFlowBounds,mesaFlowWindow,mesaApronBounds;
 float mesaLuma(vec3 col){return dot(col,vec3(.213,.715,.072));}
 const mat2 rockTurn=mat2(.951,.309,-.309,.951);
 // Tangent components projected into the local surface plane.
 vec3 mesaRelief(vec3 n,vec3 gradient){return gradient-n*dot(n,gradient);}
`;
const deposit=`
 vec2 uvPhoto=(mesaP.xz-mesaExtent.xy)/(mesaExtent.zw-mesaExtent.xy);
 vec3 photo=texture2D(mesaAerial,uvPhoto,-.42).rgb;
 vec3 measured=(texture2D(mesaTerrain,uvPhoto,-.27).rgb*255.-128.)/127.;
 vec3 measuredN=normalize(vec3(measured.x,sqrt(max(.0004,1.-dot(measured.xy,measured.xy))),measured.y));
 vec3 baseNormal=normalize(mesaN);
 // Do not let the original survey overrule engineered shoulders and cuts.
 float retained=smoothstep(43.,95.,mesaGrade.x);
 // Excavation removed the plateau underneath the southern survey.
 // At the new cliff the old overhead normals would flatten the wall.
 float regraded=(1.-smoothstep(-213.,-122.,mesaP.z))*smoothstep(-321.,-151.,mesaP.x);
 float onCut=regraded*smoothstep(.078,.29,1.-baseNormal.y);
 retained*=1.-.93*onCut;
 float convexity=clamp(measured.z*1.18,-1.,1.)*retained;
 float verticalFace=mesaGrade.w;
 // Projected normals are reliable on benches. Near a cliff lip, the
 // 2D field also sees the concavity of the neighbouring floor. Reduce its
 // influence across the overlap with the upright surface.
 float lip=smoothstep(.22,.66,1.-baseNormal.y);
 convexity*=1.-.56*lip;
 convexity=mix(convexity,(mesaGrade.x-191.5)/63.5,verticalFace);
 vec3 landAxis=normalize(mix(baseNormal,measuredN,retained*(.86-.55*lip)*(1.-verticalFace)));
 // These normals come from the same eroded hillside as the terrain mesh.
 // Restrict them to the mapped mudstone. Keep upright EPT returns separate.
 vec2 reliefUV=(mesaP.xz-mesaApronBounds.xy)*mesaApronBounds.zw;
 reliefUV.y=min(reliefUV.y,mesaFlowWindow.w);
 vec4 gully=texture2D(mesaFlow,reliefUV,-.36);
 vec3 beds=(gully.rgb*255.-128.)/127.;
 vec3 bankN=normalize(vec3(beds.x,sqrt(max(.0004,1.-dot(beds.xy,beds.xy))),beds.y));
 // The engineered roadbank can expose a different face from the DEM.
 // Only trust grains whose measured face and visible mesh still agree.
 float stationary=smoothstep(.32,.77,dot(bankN,baseNormal));
 float mudstone=gully.a*(1.-verticalFace)*smoothstep(12.,23.,mesaGrade.x)*stationary;
 landAxis=normalize(mix(landAxis,bankN,.94*mudstone));
 convexity=mix(convexity,beds.z,mudstone);
 vec3 w=pow(abs(landAxis),vec3(3.));
 w/=max(.001,w.x+w.y+w.z);
 // The 25 m scan supplies broad changes in dirt colour at the foot of the wall.
 vec2 macroUV=mat2(.9523,.3051,-.3051,.9523)*mesaP.xz*mesaWashScale.z;
 vec3 sweep=texture2D(mesaWash,macroUV).rgb;
 vec3 sweepNR=texture2D(mesaWashNR,macroUV).rgb;
 float dryBed=clamp(mesaLuma(sweep)*mesaWashScale.w,.17,2.42);
 float footprint=texture2D(mesaFoot,(mesaP.xz-mesaContacts.xy)*mesaContacts.zw).r;
 float rangeM=length(vViewPosition);
 // Use the recorded 1.8 m width of the PBR specimen. Grain uses independent
 // axes with matching albedo and normals instead of skewing a wall down the slope.
 float pitch=1.-landAxis.y;
 float stone=smoothstep(.05,.36,pitch);
 vec3 sandP=mesaP*mesaWashScale.x;
 vec3 sand=texture2D(mesaSand,sandP.xz).rgb;
 vec3 rockP=mesaP/1.8;
 vec2 phase=vec2(cliffNoise(mesaP.xz*.25+mesaP.y*.052),cliffNoise(mesaP.xz*.22+7.1));
 phase+=.34*vec2(cliffNoise(mesaP.xy*.59),cliffNoise(mesaP.zy*.63));
 vec2 clastX=rockTurn*rockP.zy+phase,clastY=transpose(rockTurn)*rockP.xz+phase.yx,clastZ=rockTurn*rockP.xy-phase;
 vec3 vein=texture2D(mesaRock,clastX).rgb*w.x+texture2D(mesaRock,clastY).rgb*w.y+texture2D(mesaRock,clastZ).rgb*w.z;
 float sandL=clamp(mesaLuma(sand)*mesaWashScale.y,.11,2.5);
 float veinL=clamp(vein.r/.1133291,.31,1.85);
 // A 1.8 m clast sampled across a 250 m scarp creates periodic ribs
 // even with anisotropic filtering. Keep the photographed grain at the
 // toe. A broader joint field takes over the relief beyond the road cut.
 float outcropLod=smoothstep(27.,128.,rangeM)*smoothstep(.058,.25,max(1.-baseNormal.y,pitch));
 float granular=1.-.95*outcropLod;
 // Reduce the nadir high pass at wall distance on near-vertical faces.
 // Keep the large-scale measured colour and relief of the underlying rock.
 photo=mix(photo,textureLod(mesaAerial,uvPhoto,3.05).rgb,.73*outcropLod);
 veinL=1.+(veinL-1.)*granular;
 vec3 silt=mix(vec3(.192,.114,.069),vec3(.29,.165,.086),smoothstep(.6,1.45,dryBed));
 silt*=mix(.27+.73*sandL,.45+.55*dryBed,smoothstep(8.,78.,rangeM))*(.23+.77*dryBed);

 // Preserve the measured grain across oblique embankments: sharply
 // raked banks transition to the vertical sample before the cliff toe.
 float gritSlope=smoothstep(.021,.23,1.-baseNormal.y);
 silt*=max(.44,1.+.58*gritSlope*(veinL-1.));
 vec3 grit=mix(silt,
               vec3(.216,.105,.069)*(.39+.61*veinL),stone);
 // Preserve dark drainage channels and sun-bleached caps. The strata in
 // the face carry through the steeper patches where a nadir image stretches.
 float landUse=smoothstep(23.,76.,mesaGrade.x);
 landUse=max(landUse,smoothstep(11.,18.,mesaGrade.x)*smoothstep(.032,.19,1.-landAxis.y));
 float cliff=smoothstep(.08,.48,pitch);
 vec3 substrate=photo*vec3(.526,.354,.304)+vec3(.018,.011,.006);
 vec3 localMean=textureLod(mesaAerial,uvPhoto,3.4).rgb;
 float drainage=clamp((mesaLuma(photo)+.028)/(mesaLuma(localMean)+.028),.42,1.82);
 substrate*=mix(1.,drainage,.56*(1.-cliff));
 float carvedBeds,apron,face;vec3 bedSlope;
 vec3 landColor=rockExposure(mesaP,landAxis,substrate,convexity,stone,carvedBeds,apron,face,bedSlope);
 // Fines run downhill but weathered ribs follow the vertical face.
 // Suppress horizontal orthophoto and wash samples as the slope steepens.
 float mantle=smoothstep(.039,.38,1.-landAxis.y);
 dryBed=mix(dryBed,1.,mantle*landUse);
 carvedBeds*=landUse;
 float fines=mix(sandL,veinL,max(stone,.71*gritSlope));
 float gritFade=1.-smoothstep(118.,560.,rangeM);
 // Sub-metre fragments are read in the slope plane. At intermediate
 // scales retain the larger debris lobes rather than stretching the wash.
 float apronGrain=mix(.51,.74,apron);
 vec3 earth=mix(grit,landColor*(1.+apronGrain*(fines-1.)*gritFade)*mix(.73+.27*dryBed,1.,face),landUse);
 // Separate fine mineral deposits and arroyos from bedrock. The channel
 // lands on the terrain's downhill path in both the dry and wet scenes.
 vec2 flowUV=clamp((mesaP.xz-mesaFlowBounds.xy)*mesaFlowBounds.zw,vec2(0.),mesaFlowWindow.xy);
 vec2 flow=texture2D(mesaFlow,flowUV+vec2(0.,mesaFlowWindow.z)).rg;
 float rill=mudstone*smoothstep(.11,.86,-beds.z);
 flow.r=max(flow.r,.84*rill);
 flow*=1.-verticalFace;
 float incision=flow.r*smoothstep(10.6,24.,mesaGrade.x);
 float runout=flow.g*(1.-.78*face);
 float bank=smoothstep(10.8,21.,mesaGrade.x)*(1.-verticalFace);
 earth=slopeMantle(mesaP,landAxis,bank,apron,face,incision,convexity,earth,bedSlope);
 vec3 deposited=mix(earth,vec3(.389,.256,.150)*(.36+.64*fines),.46*runout);
 earth=mix(deposited,deposited*vec3(.62,.65,.66),incision*(.35+.61*dryBed));
 earth*=1.+(.17+.23*mudstone)*convexity;
 // The paler fresh faces lose iron-rich fines to the lower drainage.
 earth=mix(earth,earth*vec3(1.12,1.21,1.18),mudstone*smoothstep(.09,.71,beds.z));
 #ifdef MESA_WET
  float soaked=clamp(.68-.49*face+.27*max(0.,-convexity)+.10*apron+.35*incision+.15*runout,0.,1.);
  earth*=mix(vec3(.85,.83,.81),vec3(.53,.55,.60),soaked);
 #endif
 diffuseColor.rgb*=earth;
`;
const microfacets=`
 vec3 soilSample=texture2D(mesaSandNR,sandP.xz).rgb;
 soilSample.rg+=mat2(.9523,-.3051,.3051,.9523)*(sweepNR.rg-.5)*.86;
 soilSample.b=mix(soilSample.b,sweepNR.b,.57);
 vec4 rx=texture2D(mesaRockNR,clastX);
 vec4 ry=texture2D(mesaRockNR,clastY);
 vec4 rz=texture2D(mesaRockNR,clastZ);
 vec4 chips=w.x*rx+w.y*ry+w.z*rz;
 float grainRough=mix(soilSample.b,chips.b,max(stone,.48*apron));
 roughnessFactor=clamp(.72+.24*grainRough+.044*(chips.a-.5),.73,.98);
 #ifdef MESA_WET
  roughnessFactor=clamp(roughnessFactor-.16*soaked,.64,.95);
 #endif
`;
const normalMaps=`
 vec3 sandD=vec3(soilSample.r-.5,0.,soilSample.g-.5);
 vec2 tx=transpose(rockTurn)*(rx.rg*2.-1.),ty=rockTurn*(ry.rg*2.-1.),tz=transpose(rockTurn)*(rz.rg*2.-1.);
 vec3 rockD=vec3(0.,tx.y,tx.x)*w.x+vec3(ty.x,0.,ty.y)*w.y+vec3(tz.x,tz.y,0.)*w.z;
 vec3 detail=mesaRelief(landAxis,mix(1.46*sandD,.96*rockD,max(stone,.43*apron)));
 vec3 facets=normalize(landAxis+detail*granular*(1.-smoothstep(119.,461.,rangeM)));
 vec3 eroded=etchBeds(facets,bedSlope*landUse);
 normal=normalize(mat3(viewMatrix)*eroded);
`;
const shelter=`
 float enclosing=mix(mesaGrade.y,.39+.64*mesaGrade.y,landUse);
 // Fissure recesses open to the same sky as the lower wall. The shadier
 // toe rolls gradually into the incoming alluvial fan.
 enclosing*=mix(1.,.67+.33*smoothstep(29.,109.,mesaP.y),verticalFace);
 float visibility=enclosing*(1.-.79*footprint)*clamp(1.+.46*convexity+.17*carvedBeds,.55,1.12);
 // Warm indirect light returned from the opposing cliff varies with
 // orientation, even where the sun is hidden behind the caprock.
 vec3 reflectedBed=diffuseColor.rgb*vec3(.19,.112,.078)*visibility;
 reflectedLight.indirectDiffuse+=reflectedBed*stone*(.17+.83*max(0.,dot(eroded,normalize(vec3(-.81,.2,-.51)))));
 float direct=mesaGrade.z*(1.-.48*footprint)*(1.-.32*rill);
 #ifdef MESA_WET
  direct=mix(.76,1.,direct);
 #endif
 reflectedLight.directDiffuse*=direct;
 // A canopy-scale rough rock lobe cannot resolve a pinprick specular
 // highlight. Subpixel fractures scatter most of it beyond the lens.
 reflectedLight.directSpecular*=direct*mix(.66,.14,smoothstep(20.,119.,rangeM));
 reflectedLight.indirectDiffuse*=visibility;
 reflectedLight.indirectSpecular*=visibility;
`;

export async function surfaceMaterial(T,contact,{low=false,wet=false}={}){
 const loader=new T.TextureLoader();
 const clast=async (name,space)=>{
  const texture=await loader.loadAsync(new URL('../../../assets/terrain/mesa-beds/cliff-side-'+name+(low?'-lo':'')+'.webp',import.meta.url).href);
  texture.colorSpace=space;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=low?2:4;
  texture.needsUpdate=true;
  return texture;
 };
 const [{map,bounds},[gravel,wash],[wingate,tafoni],relief,scree,c,d]=await Promise.all([loadOrthophoto(T,low),loadWash(T,low),loadBeds(T,low),loadRelief(T,low),loadScree(T),
  clast('colour',T.SRGBColorSpace),clast('relief',T.NoColorSpace)]);
 for(const {map} of [wingate,tafoni])map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
 const mat=new T.MeshStandardMaterial({name:'Fruita / red beds and terraced alluvium',roughness:.93});
 mat.defines.FRUITA_UNITS=1;
 if(low)mat.defines.MESA_COMPACT=1;
 if(wet)mat.defines.MESA_WET=1;
 mat.userData.apron=scree;
 mat.userData.orthophoto={map,bounds};
 // Shader tests and the initial material assembly can bind this empty
 // atlas until the rendered terrain has provided the flow field.
 const emptyFlow=new T.DataTexture(new Uint8Array(2),1,1,T.RGFormat);
 emptyFlow.needsUpdate=true;
 mat.userData.flow={texture:emptyFlow,bounds:new T.Vector4()};
 mat.userData.vergeScan={map:gravel.map,scale:1/gravel.metres,neutral:gravel.meanLuma};
 mat.customProgramCacheKey=()=>'fruita-bedrock-metric-'+Number(low)+'-'+Number(wet);
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{
   mesaAerial:{value:map},mesaTerrain:{value:relief},mesaScree:{value:scree},mesaExtent:{value:new T.Vector4(...bounds)},
   mesaSand:{value:gravel.map},mesaSandNR:{value:gravel.relief},
   mesaWash:{value:wash.map},mesaWashNR:{value:wash.relief},
   mesaWashScale:{value:new T.Vector4(1/gravel.metres,1/gravel.meanLuma,1/wash.metres,1/wash.meanLuma)},
   mesaVarnish:{value:wingate.map},mesaCavities:{value:tafoni.map},
   mesaBeds:{value:new T.Vector4(...[...wingate.metres,...tafoni.metres].map(n=>1/n))},
   mesaRock:{value:c},mesaRockNR:{value:d},
   mesaFoot:{value:contact.map},mesaContacts:{value:contact.rect},
   mesaFlow:{value:mat.userData.flow.texture},mesaFlowBounds:{value:mat.userData.flow.bounds},
   mesaFlowWindow:{value:mat.userData.flow.window??new T.Vector4(1,1,0,0)},
   mesaApronBounds:{value:mat.userData.flow.relief??new T.Vector4()}
  });
  s.vertexShader=varying+'attribute float mesaRange;attribute vec3 mesaLight;\n'+s.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\nmesaP=position;mesaN=normal;mesaGrade=vec4(mesaRange,mesaLight);');
  s.fragmentShader=varying+surface+rockCode+slopeSection+s.fragmentShader
   .replace('#include <color_fragment>',deposit)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+microfacets)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+normalMaps)
   .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+shelter);
 };
 return mat;
}
