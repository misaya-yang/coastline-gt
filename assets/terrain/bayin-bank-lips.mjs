import {terrainTile} from './coastal-scans.mjs';
import {bayinPastureSite} from './bayin-pasture.mjs';

const detailed=new URL('./bayin/vegetation/bank-lips-high.json.gz',import.meta.url);
const simple=new URL('./bayin/vegetation/bank-lips-low.json.gz',import.meta.url);
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const clamp=x=>Math.max(0,Math.min(1,x));

export function decodeBayinBankLips(data){
 if(!Array.isArray(data)||data.length!==3)throw Error('Incomplete Bayanbulak bank meshes');
 for(const {positions,triangles,soil} of data){
  const count=positions.length/3;
  if(!Number.isInteger(count)||count<12||count>400||soil.length!==count||
     !triangles.length||triangles.length%3||!positions.every(Number.isFinite)||
     !triangles.every(i=>Number.isInteger(i)&&i>=0&&i<count)||
     !soil.every(i=>Number.isInteger(i)&&i>=0&&i<=255))throw Error('Invalid Bayanbulak bank mesh');
 }
 return data;
}

export function bayinOpeningBankSites(track,datum,surface,habitat,low){
 if(track.layout!=='grand'||!habitat?.reaches)return [];
 const rnd=rng(412987),patches=[],soil={},camp=bayinPastureSite(track,datum,surface);
 // Alternating pockets in front of the modeled runoff fans. The dry camp
 // meadow and sluice outlets interrupt the near-bank sequence.
 const pockets=[
  [273,-1,91,13,.76],[324,1,71,18,.59],[398,-1,82,16,.78],[463,1,71,21,.64],
  [537,-1,85,19,.63],[645,-1,124,15,.84],[686,1,87,17,.73],[760,1,83,16,.56],
  [807,-1,103,14,.81],[879,-1,111,16,.92],[940,1,92,16,.61],[979,-1,109,13,.95],
  [1056,-1,85,14,.87],[1120,1,69,17,.62],
 ];
 for(const [start,side,span,offset,moisture] of pockets){
  const stride=low?5.8:3.8;
  for(let s=start-span*.49;s<start+span*.49;s+=stride+rnd()*2.1){
   const t=(s-start)/span,group=.55+.26*Math.sin(13*t+start*.19)+.19*Math.cos(27*t);
   if(rnd()>.66+group*.32)continue;
   const p=track.sample(s),drift=offset+3.8*Math.sin(8.4*t+side)+2.7*Math.sin(19.1*t)+
    (rnd()-.42)*(low?13:17);
   const d=side*(track.width+Math.max(9.6,drift));
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const nearest=datum.near(x,z).d,base=surface(x,z);
   if(nearest<track.width+8.7||camp&&Math.hypot(camp.x-x,camp.z-z)<24)continue;
   const dx=(surface(x+1,z)-surface(x-1,z))*.5,dz=(surface(x,z+1)-surface(x,z-1))*.5;
   const grade=Math.hypot(dx,dz);
   if(!Number.isFinite(base)||grade>.65)continue;
   const ground=habitat(x,z,base,nearest,soil),wet=clamp(.61*moisture+.38*ground.damp+
    .16*ground.meadowCover-.27*ground.sediment);
   const form=ground.incision>.45||ground.sediment>.48?2:wet>.66?0:rnd()<.41?2:1;
   const size=.50+.77*rnd(),length=(form===0?6.7:form===1?3.6:4.3)*size*(1+.62*group);
   const width=(form===0?2.55:form===1?2.35:3.15)*(.69+.72*rnd());
   const height=(form===0?.56:form===1?.40:.27)*(.59+.66*rnd())*(.83+.31*group);
   const bearing=Math.PI*.5-p.yaw+(.34+.42*group)*side*(t-.30)+.72*(rnd()-.5);
   patches.push({s,x,z,wet,form,bearing,length,width,height});
  }
 }
 return patches;
}

const easternMarshes=[
 // Direction along the bank, length, width and wetness. Long stands end
 // before feeder outlets, leaving the mid-channel stage visible from the car.
 [850,623,.42,25,9,.81],[884,629,.57,32,11,.86],[908,637,-.56,24,9,.96],
 [928,360,1.79,31,10,.71],[920,349,1.95,35,11,.79],[916,333,2.74,32,10,.94],
 [940,343,.61,29,10,.96],[914,319,2.61,30,12,.92],[885,311,-.21,26,9,.99],
 [855,325,1.75,26,9,.82],[887,389,.08,29,8,.53],[852,387,.36,27,11,.60],
 [738,430,.67,25,8,.72],[691,433,.18,24,8,.84],[638,438,.41,28,9,.92],
 [616,431,.20,24,10,.77],[588,437,-.21,28,8,.86],[544,441,.57,28,8,.86],
 [515,429,.33,24,10,.79],[476,411,.61,24,9,.72],[433,396,1.04,26,11,.84],
 [383,378,1.12,28,9,.86],[354,355,-.36,23,8,.91],[324,361,1.43,26,8,.92],
];

export function bayinEasternBankSites(track,datum,surface,habitat,low){
 if(track.layout!=='grand'||!habitat?.reaches)return [];
 const random=rng(2913035),patches=[],soil={};
 for(const [cx,cz,bearing,length,width,moisture] of easternMarshes){
  const sin=Math.sin(bearing),cos=Math.cos(bearing);
  for(let i=0;i<(low?3:6);i++){
   const along=length*(i/(low?3:6)-.42)+(random()-.5)*7.4;
   const across=width*((random()-.52)*.77+.21*Math.sin(4.4*along/length));
   const x=cx+cos*along-sin*across,z=cz+sin*along+cos*across;
   const d=datum.near(x,z).d,base=surface(x,z);
   if(d<track.width+8.4||!Number.isFinite(base))continue;
   const dx=(surface(x+1,z)-surface(x-1,z))*.5,dz=(surface(x,z+1)-surface(x,z-1))*.5;
   if(Math.hypot(dx,dz)>.48)continue;
   const ground=habitat(x,z,base,d,soil);
   const wet=clamp(.58*moisture+.48*ground.damp+.24*ground.meadowReeds-.21*ground.sediment);
   const form=wet>.66?0:ground.sediment>.46?2:1;
   patches.push({s:track.project(x,z).s,x,z,wet,form,marsh:true,
    bearing:bearing+(random()-.5)*.73,length:(form===0?10.7:9.2)*(random()*.71+.56),
    width:(4.9+2.8*random())*(form===0?1:.78),height:(form===0?.69:.47)*(.62+.69*random())});
  }
 }
 return patches;
}

export function buildBayinBankLipCells(T,forms,patches,datum,track,surface,low){
 const cells=new Map(),pale=new T.Color(0x919168),silt=new T.Color(0x827254),
  green=new T.Color(0x61714c),peat=new T.Color(0x534833),marsh=new T.Color(0x69734e),
  loam=new T.Color(0x685741),color=new T.Color(),base=new T.Color();
 for(const p of patches){
  const {positions,triangles,soil}=forms[p.form],sin=Math.sin(p.bearing),cos=Math.cos(p.bearing);
  const positionsWorld=[],colors=[];
  const shade=base.copy(p.marsh?marsh:pale).lerp(green,p.wet);
  const exposed=color.copy(p.marsh?loam:silt).lerp(peat,.16+p.wet*.74);
  for(let i=0;i<positions.length;i+=3){
   const along=positions[i]*p.length,across=positions[i+2]*p.width;
   const x=p.x+along*cos-across*sin,z=p.z+along*sin+across*cos;
   if(datum.near(x,z).d<track.width+6.8)break;
   const soilHeight=surface(x,z);
   const edgeFade=clamp((1-Math.abs(positions[i])*1.94)*4);
   // Keep intact peat lips at the waterline. Higher terraces expose
   // broken sod, with only the surviving roots holding a small ledge.
   const floodLip=.5+.5*Math.sin(.88*x-.51*z+1.29*Math.sin(.68*z+.21*x));
   const shoulder=p.marsh?clamp((soilHeight-22.1)/2.8):0;
   const mantle=p.marsh?.46+.43*floodLip-.27*shoulder:1;
   const y=soilHeight+positions[i+1]*p.height*mantle*(.57+.43*edgeFade)-.055-.14*shoulder;
   if(!Number.isFinite(y))break;
   positionsWorld.push(x,y,z);
   const w=soil[i/3]/255*(.44+.56*edgeFade);
   if(p.marsh)shade.setRGB(.055,.077,.021).lerp(pale,.38*floodLip+.14*shoulder);
   colors.push(shade.r*(1-w)+exposed.r*w,shade.g*(1-w)+exposed.g*w,shade.b*(1-w)+exposed.b*w);
  }
  if(positionsWorld.length!==positions.length)continue;
  const tile=Math.floor(p.s/(low?112:88));
  if(!cells.has(tile))cells.set(tile,{pos:[],col:[],indices:[]});
  const cell=cells.get(tile),offset=cell.pos.length/3;
  cell.pos.push(...positionsWorld);cell.col.push(...colors);
  for(const i of triangles)cell.indices.push(offset+i);
 }
 return [...cells.values()].map(({pos,col,indices})=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
 });
}

function applyScan(material,albedo,relief){
 material.customProgramCacheKey=()=> 'bayin-bank-earth-and-sod';
 material.onBeforeCompile=shader=>{
  shader.uniforms.bayinBankPigment={value:albedo};
  shader.uniforms.bayinBankSurface={value:relief};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',
   '#include <common>\nvarying vec2 bankPosition;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nbankPosition=(modelMatrix*vec4(position,1.)).xz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec2 bankPosition;
   uniform sampler2D bayinBankPigment,bayinBankSurface;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 soilCoords=mat2(.91,.41,-.41,.91)*bankPosition*.28;
    vec3 sediment=texture2D(bayinBankPigment,soilCoords).rgb;
    vec3 microSurface=texture2D(bayinBankSurface,soilCoords).rgb;
    float fibre=smoothstep(.07,.49,dot(sediment,vec3(.213,.715,.072)));
    diffuseColor.rgb*=.59+.86*fibre;`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.72+.22*microSurface.b,.47);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 microSoil=(microSurface.rg*2.-1.)*.37*(1.-smoothstep(28.,95.,length(vViewPosition)));
    vec3 bump=mat3(viewMatrix)*vec3(microSoil.x,0.,microSoil.y);
    normal=normalize(normal+bump-normal*dot(bump,normal));`);
 };
}

export async function installBayinOpeningBanks(T,parent,{track,datum,surface,habitat,low,weather}){
 const patches=[...bayinOpeningBankSites(track,datum,surface,habitat,low),
  ...bayinEasternBankSites(track,datum,surface,habitat,low)];
 if(!patches.length)return null;
 const response=await fetch(low?simple:detailed,{signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error('Bayanbulak bank geometry '+response.status);
 let bytes=await response.arrayBuffer();
 const header=new Uint8Array(bytes,0,2);
 if(header[0]===31&&header[1]===139)bytes=await new Response(
  new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const forms=decodeBayinBankLips(JSON.parse(new TextDecoder().decode(bytes)));
 const material=new T.MeshStandardMaterial({vertexColors:true,color:weather==='rain'?0xcbd2bf:0xffffff,
  roughness:weather==='rain'?.83:.97,envMapIntensity:.39});
 const maps=[];
 if(!low){
  const loaded=await Promise.allSettled([terrainTile(T,'regions/bayin-albedo.webp'),
   terrainTile(T,'regions/bayin-relief.webp',false)]);
  for(const item of loaded)if(item.status==='fulfilled')maps.push(item.value);
  if(maps.length===2)applyScan(material,...maps);
 }
 const group=new T.Group();group.name='Bayanbulak / seated peat banks and meadow lips';
 for(const geometry of buildBayinBankLipCells(T,forms,patches,datum,track,surface,low)){
  const mesh=new T.Mesh(geometry,material);
  mesh.receiveShadow=true;
  group.add(mesh);
 }
 group.userData.patches=patches.length;
 parent.add(group);
 return {update(camera){
  if(!camera?.position)return;
  for(const mesh of group.children){
   const bound=mesh.geometry.boundingSphere;
   mesh.visible=(bound.center.x-camera.position.x)**2+(bound.center.z-camera.position.z)**2<
    ((low?106:147)+bound.radius)**2;
  }
 },dispose(){
  group.removeFromParent();
  for(const mesh of group.children)mesh.geometry.dispose();
  material.dispose();
  for(const map of maps)map.dispose();
 }};
}
