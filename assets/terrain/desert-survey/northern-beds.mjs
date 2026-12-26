import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {decodeTerraceArchive,terrainReach} from './canyon-reaches.mjs';
import {surveySurface} from './survey-surface.mjs';
import {returnFans,returnExposures} from './return-beds.mjs';
import {onCanyonMaterial} from './index.mjs';

// Beginning/end of each reach, side, crest widths, and fitted relief gain.
// Adjacent fans feather into the same bank so the gullies cross their foot.
const fans=[
 ['Gate clay apron',874,1225,-1,[58,72,77],.83],
 ['Claron banks',1038,1480,1,[49,60,53],.79],
 ['Juniper sandstone till',1196,1601,-1,[57,53,61],.89],
 ['Ferry bend gravel',1424,1788,1,[55,65,63],.71],
 ['Lower ferry collar',1556,1911,-1,[59,56,58],.75],
 ['Middle Flat bench',1738,2150,1,[53,64,69],.91],
 ['Dry Crossing wash',1875,2208,-1,[62,89,126],.92],
];
// Individual pieces expose different measured faces of the formation. The
// 2.71 m specimen is only used for metre-scale detached fragments.
const exposures=[
 [1039,1,51,'cliff-02',20.3,-.19,1.15],
 [1096,-1,57,'cliff-01',11.0,.54,.59],
 [1161,1,29,'cliff-01',8.4,.28,1.40],
 [1184,1,31,'cliff-02',20.6,-.19,2.11],
 [1210,-1,42,'cliff-02',18.1,-.31,1.35],
 [1389,-1,33,'cliff-01',8.8,.28,1.36],
 [1406,-1,26,'sandstone-face',3.44,-.46,.32],
 [1425,-1,30,'cliff-02',20.1,-.35,2.09],
 [1608,-1,32,'cliff-01',8.3,.14,1.40],
 [1617,1,32,'cliff-02',18.9,-.27,1.83],
 [1640,1,40,'cliff-01',8.7,.41,.94],
 [1710,-1,38,'sandstone-face',3.1,.82,.29],
 [1848,1,35,'cliff-02',19.4,.26,.94],
 [1864,-1,34,'cliff-02',17.3,-.51,2.21],
 [1886,-1,34,'sandstone-face',3.55,-.82,.38],
 [1945,1,36,'cliff-01',8.33,.27,.61],
 [2112,1,24,'cliff-01',8.79,.45,1.43],
 [2121,-1,100,'cliff-02',23.0,-.19,1.12],
];
const clamp=x=>Math.min(1,Math.max(0,x));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
const archives=[new URL('./north-beds/fans.bin.gz',import.meta.url),new URL('./north-beds/fans-low.bin.gz',import.meta.url)];
const returnArchives=[new URL('./return-beds/fans.bin.gz',import.meta.url),new URL('./return-beds/fans-low.bin.gz',import.meta.url)];
const atlas=[new URL('./north-beds/sediment.webp',import.meta.url),new URL('./north-beds/sediment-low.webp',import.meta.url)];

export function decodeNorthernFans(raw){return decodeTerraceArchive(raw,fans.length);}
export function decodeReturnFans(raw){return decodeTerraceArchive(raw,returnFans.length);}

function bedFrame(track,begin,end,side,width,returning,inner){
 const rows=new Map();
 return (u,v)=>{
  const t=clamp(u/300+.5);
  let row=rows.get(u);
  if(!row){
   const q=track.sample(mix(begin,end,t));
   const sway=Math.sin(Math.PI*t);
   const far=mix(mix(width[0],width[2],t),width[1],sway);
   row=[q.x,q.z,side*Math.cos(q.yaw),-side*Math.sin(q.yaw),far];
   rows.set(u,row);
  }
  const across=clamp(v/64+.5);
  const d=mix(inner,row[4],returning?across**(1.+.32*smooth(70,146,row[4])):across);
  return [row[0]+d*row[2],row[1]+d*row[3]];
 };
}

export async function sedimentAtlas(T,low){
 const sheet=await new T.TextureLoader().loadAsync(atlas[+low].href);
 sheet.colorSpace=T.NoColorSpace;sheet.anisotropy=low?2:8;sheet.needsUpdate=true;
 return sheet;
}

export async function loadSediment(T,base,texture){
 const sheet=await texture;
 const material=base.clone();
 let inherited;
 onCanyonMaterial(base,compile=>{inherited=compile;material.needsUpdate=true;});
 material.name='Red Mesa / weathered sandstone and gravel';
 material.onBeforeCompile=function(shader,renderer){
  if(!inherited)return;
  inherited.call(this,shader,renderer);
  if(!shader.fragmentShader.includes('terrainBase*=vec3(1.065,.98,.95);'))return;
  shader.uniforms.northStone={value:sheet};
  shader.vertexShader='attribute float sedimentCover;varying float gravelCover;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\ngravelCover=sedimentCover;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   uniform sampler2D northStone;varying float gravelCover;
   vec4 bedSample(vec2 uv, vec2 quadrant){
    const float cell=.489795918;
    return textureGrad(northStone,fract(uv)*cell+quadrant+vec2(.005102041),dFdx(uv)*cell,dFdy(uv)*cell);
   }`)
   .replace('terrainBase*=vec3(1.065,.98,.95);',`terrainBase*=vec3(1.065,.98,.95);
    float northernFraction=smoothstep(.14,.55,canyonDrain.y);
    float northernStrength=gravelCover*(1.-smoothstep(90.,230.,rangeRed));
    vec2 sedimentWorld=mat2(.94,.342,-.342,.94)*wp.xz;
    vec2 fineUV=sedimentWorld/2.53;
    vec2 coarseUV=sedimentWorld/1.5+vec2(.39,.73);
    vec3 scannedFine=pow(bedSample(fineUV,vec2(0.,.5)).rgb,vec3(2.2));
    vec3 scannedCoarse=pow(bedSample(coarseUV,vec2(.5,.5)).rgb,vec3(2.2));
    vec4 northernRelief=mix(bedSample(fineUV,vec2(0.,0.)),bedSample(coarseUV,vec2(.5,0.)),northernFraction);
    vec3 gritTone=mix(scannedFine*vec3(2.70,4.85,8.41),scannedCoarse*vec3(5.29,5.91,6.52),northernFraction);
    terrainBase*=mix(vec3(1.),clamp(gritTone,.51,1.47)*mix(.87,1.05,northernRelief.a),.62*northernStrength);`)
   .replace('#include <normal_fragment_begin>',`
    roughnessFactor*=mix(1.,.52+.51*northernRelief.b,northernStrength);
    #include <normal_fragment_begin>`)
   .replace('normal=etchBeds(normal,mat3(viewMatrix)*canyonSlope*mix(.39,1.,placement));',`
    normal=etchBeds(normal,mat3(viewMatrix)*canyonSlope*mix(.39,1.,placement));
    vec2 sandySlope=mat2(.94,-.342,.342,.94)*(northernRelief.rg*2.-1.);
    normal=normalize(normal+mat3(viewMatrix)*vec3(sandySlope.x,0.,sandySlope.y)*(.38*northernStrength));`);
 };
 material.customProgramCacheKey=()=>base.customProgramCacheKey()+'-northern-facies';
 return material;
}

export function buildNorthernFans(T,group,environment,tileData){
 return buildFans(T,group,environment,tileData,fans);
}

export function buildReturnFans(T,group,environment,tileData){
 return buildFans(T,group,environment,tileData,returnFans,true);
}

function buildFans(T,group,environment,tileData,sites,returning=false){
 const result=[];
 for(const [i,[name,begin,end,side,width,rise]] of sites.entries()){
  if(!returning&&environment.juniper&&begin>=1196)continue;
  let template=tileData[i];
  const station=(begin+end)*.5;
  const formation=returning?'return-bank':'northern-fan';
  // The sheltered washes taper toward the road below the higher beds.
  const washes=returning&&begin===6819;
  if(returning&&environment.claron&&(washes||begin===6834)){
   // Keep the lower Salt Pan floodway and the two ends of its terrace.
   // Strip only the old overburden where the newly exposed beds replace it.
   const p=template.p.slice();
   for(let j=0;j<p.length;j+=3){
    const s=mix(begin,end,clamp(p[j]/300+.5)),v=p[j+2]/64+.5;
    const bank=smooth(6900,6931,s)*(1-smooth(7204,7236,s));
    p[j+1]=mix(p[j+1],-3,bank*(1-smooth(.38,.79,v)));
   }
   template={...template,p};
  }
  const mount=washes?{...environment,verge:[7.4,12.75]}:environment;
  const mesh=terrainReach(T,[name,station,side,0,0,1,1,rise,formation],template,mount,
   bedFrame(environment.track,begin,end,side,width,returning,washes?11.6:13));
  if(!mesh)continue;
  const p=mesh.geometry.attributes.position,cover=new Float32Array(p.count);
  for(let j=0;j<p.count;j++){
   const h=template.p[j*3+1]*rise;
   cover[j]=smooth(.40,1.56,h)*(.69+.31*template.water[j*3+2]/255);
  }
  mesh.geometry.setAttribute('sedimentCover',new T.BufferAttribute(cover,1));
  mesh.userData.range=[begin,end];
  group.add(mesh);result.push(mesh);
 }
 return result;
}

function exposeFace(T,group,{track,datum,ground,wet},specimen,site,fanPanels,material,reach){
 const [station,side,setback,source,width,rotate,burial]=site;
 const q=track.sample(station),centreX=q.x+side*Math.cos(q.yaw)*setback,centreZ=q.z-side*Math.sin(q.yaw)*setback;
 const theta=q.yaw-side*Math.PI*.5+rotate,co=Math.cos(theta),si=Math.sin(theta);
 const place=(u,v)=>[centreX+width*(u*co+v*si),centreZ+width*(v*co-u*si)];
 const nearby=fanPanels.filter(o=>station>o.userData.range[0]-25&&station<o.userData.range[1]+25);
 const cast=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3();
 const support=(x,z)=>{
  const natural=ground(x,z);
  cast.set(origin.set(x,natural+20,z),down);
  return Math.max(natural,cast.intersectObjects(nearby,false)[0]?.point.y??natural);
 };
 const foundation=support(...place(0,.12));
 const left=support(...place(-.34,0)),right=support(...place(.34,0));
 const gradient=right-left,base=specimen.geometry,geo=base.clone(),p=geo.attributes.position;
 const bounds=base.boundingBox,extreme=Math.max(-bounds.min.x,bounds.max.x);
 const colours=new Float32Array(p.count*3);
 let raised=0;
 for(let i=0;i<p.count;i++){
  const u=p.getX(i),v=p.getZ(i),[x,z]=place(u,v);
  if(datum.near(x,z).d<track.width+8){geo.dispose();return;}
  const soil=ground(x,z);
  const faceY=foundation+width*p.getY(i)+.58*gradient*u/.68-burial;
  const margin=Math.max(smooth(.64,.985,Math.abs(u)/extreme),1-smooth(-.09,.05,v));
  const y=mix(faceY,Math.min(faceY,soil-.53),margin);
  if(y>soil+.38)raised++;
  p.setXYZ(i,x,y,z);
  const embedded=.78+.22*smooth(0,1.7,y-soil);
  colours[3*i]=embedded*(wet?1.01:1.13);
  colours[3*i+1]=embedded*(wet?.88:.92);
  colours[3*i+2]=embedded*(wet?.79:.78);
 }
 if(raised<p.count*.13){geo.dispose();return;}
 geo.setAttribute('color',new T.BufferAttribute(colours,3));
 geo.deleteAttribute('normal');geo.computeVertexNormals();geo.computeBoundingSphere();geo.computeBoundingBox();
 const mesh=new T.Mesh(geo,material);
 mesh.name=`Painted Rim / ${reach} ${source} at ${station}`;
 mesh.userData={source,station,side,metres:width};
 mesh.receiveShadow=true;group.add(mesh);
}

export async function installRedMesaBeds(T,group,{track,datum,ground,low,wet,floodplain,cliffs,rockMaterial,sediment,chalk}){
 if(track.layout!=='grand'||!rockMaterial)return;
 const [floor,tiles,returnTiles,material,sandstone,sections]=await Promise.all([
  floodplain,vehicleStream(archives[+low],490000).then(decodeNorthernFans),
  vehicleStream(returnArchives[+low],900000).then(decodeReturnFans).catch(error=>{
   console.warn('Optional Red Mesa return strata unavailable',error);
   return null;
  }),
  loadSediment(T,rockMaterial,sediment??sedimentAtlas(T,low)),
  loadOutcrops(T,{ids:['sandstone-face'],low:true,far:false}),chalk
 ]);
 const bottom=floor??ground,env={track,datum,ground:bottom,material,pigment:surveySurface(group),wet,
  juniper:!!group.userData.topographicalSurvey?.juniper,claron:sections?.userData.claron};
 const scans=new Map([...cliffs,...sandstone].map(o=>[o.id,o]));
 const scanMaterials=new Map([...scans].map(([key,{material:source}])=>{
  const m=source.clone();m.vertexColors=true;m.roughness=wet?.92:1;m.aoMapIntensity=.78;m.normalScale.setScalar(.87);
  return [key,m];
 }));
 let returnPanels;
 for(const [reach,build,data,faces] of [
  ['northern',buildNorthernFans,tiles,exposures],['return',buildReturnFans,returnTiles,returnExposures]
 ]){
  if(!data)continue;
  const section=new T.Group();section.name=`Painted Rim / ${reach} sandstone and gravel`;
  const panels=build(T,section,env,data);
  if(reach==='return')returnPanels=panels;
  for(const site of faces){
   if(low&&site[3]==='sandstone-face'&&site[0]===1710)continue;
   exposeFace(T,section,env,scans.get(site[3]),site,panels,scanMaterials.get(site[3]),reach);
  }
  group.add(section);
 }
 if(!returnPanels?.length)return;
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),start=new T.Vector3();
 return (x,z,s)=>{
  const soil=bottom(x,z);
  const sites=returnPanels.filter(mesh=>{
   const [begin,end]=mesh.userData.range;
   return s>begin-24&&s<end+24;
  });
  ray.set(start.set(x,soil+32,z),down);
  return Math.max(soil,ray.intersectObjects(sites,false)[0]?.point.y??soil);
 };
}
