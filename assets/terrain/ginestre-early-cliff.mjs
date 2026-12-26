import {loadScannedOutcrop} from './scanned-outcrops/loader.mjs';
import {paintGinestreCapes} from './ginestre-districts.mjs';

// These three exposures belong to the existing Levante cape, not to the
// height field used by the road. Survey picks follow the roadside bluff,
// the opposite cut and the seaward face of the same rock formation.
const exposures = [
 {x:-186,z:657,span:45,width:16,bearing:.07,dip:.075,seed:1.7,relief:1.85},
 {x:-143,z:624,span:20,width:12,bearing:1.17,dip:.14,seed:3.1,relief:1.58},
 {x:-287,z:835,span:52,width:28,bearing:-1.09,dip:.23,seed:7.4,relief:2.48},
];
const contacts = [
 {id:'headland',x:-201,z:654,y:44.0,yaw:-2.86,width:24,height:15,depth:15},
 {id:'rib',x:-180,z:659,y:43.7,yaw:-2.74,width:21,height:14,depth:14},
 {id:'undercut',x:-147,z:623,y:43.0,yaw:-1.89,width:19,height:12,depth:13},
 {id:'undercut',x:-299,z:842,y:37.5,yaw:1.09,width:27,height:16,depth:26},
 {id:'headland',x:-274,z:826,y:31.8,yaw:1.69,width:29,height:16,depth:22},
 {id:'rib',x:-307,z:854,y:43.6,yaw:1.45,width:33,height:23,depth:23},
 {id:'headland',x:-244,z:623,y:41,yaw:-2.47,width:27,height:18,depth:16},
 {id:'rib',x:-262,z:641,y:46,yaw:-2.66,width:28,height:21,depth:20},
 {id:'undercut',x:-331,z:869,y:42,yaw:1.53,width:32,height:26,depth:24},
 {id:'rib',x:-145,z:628,y:43.7,yaw:-1.35,width:19,height:14,depth:11},
 {id:'undercut',x:-151,z:627,y:40.7,yaw:-1.68,width:25,height:9,depth:11},
];
const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
function smooth(lo,hi,x){const a=clamp((x-lo)/(hi-lo));return a*a*(3-2*a);}
const mix = (a,b,t) => a+(b-a)*t;
const profiles=exposures.map(q=>({...q,cs:Math.cos(q.bearing),sn:Math.sin(q.bearing)}));

// The cuts follow distinct downslope drainage lines on the same headland.
// Each line has an eroded upper throat and a lower apron which widens where
// the gully meets the terrain underneath the headland.
const drainage = [
 {high:[-271,646],toe:[-238,609],width:13.8,depth:2.95,bend:-4.0,seed:.43},
 {high:[-243,649],toe:[-215,614],width:11.6,depth:2.28,bend:3.4,seed:3.1},
 {high:[-136,633],toe:[-155,621],width:8.4,depth:2.20,bend:2.2,seed:1.46},
 {high:[-139,621],toe:[-155,629],width:9.6,depth:2.00,bend:-2.4,seed:5.3},
 {high:[-355,890],toe:[-301,881],width:19.0,depth:3.29,bend:7.8,seed:6.7},
];
const shoreDrainage = [
 {high:[-220,515],toe:[-206,499],width:9.7,depth:1.22,bend:-2.8,seed:2.4},
 {high:[-216,572],toe:[-224,588],width:9.0,depth:1.59,bend:-1.6,seed:4.1},
 {high:[-149,632],toe:[-157,625],width:6.6,depth:.81,bend:1.8,seed:3.6},
];
const makeDrainage = rows => rows.map(q=>{
 const lx=q.toe[0]-q.high[0],lz=q.toe[1]-q.high[1],length=Math.hypot(lx,lz);
 return {...q,length,tx:lx/length,tz:lz/length};
});

function drainagePoint(q,x,z){
 const dx=x-q.high[0],dz=z-q.high[1];
 return [(dx*q.tx+dz*q.tz)/q.length,dz*q.tx-dx*q.tz];
}

const scarpDrains=makeDrainage(drainage),vergeDrains=makeDrainage(shoreDrainage);

function shapeDrainage(x,y,z,roadDistance,bed,channels){
 let delta=0,exposure=0,scree=0,runoff=0;
 const dry=smooth(-11,-3,y),berm=smooth(10.9,17.4,roadDistance);
 const face=smooth(-.04,1.95,y-bed.y),apron=smooth(-.38,.88,y-bed.y);
 for(const g of channels){
  const [s,lateral]=drainagePoint(g,x,z);
  if(s<-.18||s>1.20||Math.abs(lateral)>g.width*1.55)continue;
  const bend=g.bend*Math.sin(Math.PI*clamp(s));
  const f=(lateral-bend)/(g.width*(.62+.45*clamp(s)));
  const cross=Math.abs(f),along=smooth(-.18,.20,s)*(1-smooth(.82,1.20,s));
  const wash=(1-smooth(.23,.92,cross))*smooth(.37,.82,s)*along;
  const joint=(1-smooth(.09,.47,cross))*along;
  const crown=smooth(.15,.43,cross)*(1-smooth(.50,.92,cross))*along;
  const dip=y+1.32*Math.sin(s*2.9+g.seed)+.24*lateral;
  const bedrock=.5+.5*Math.cos(dip*(1.41+.18*Math.sin(s*5.8)));
  const fragments=.5+.23*Math.sin(4.2*lateral+s*27)+.26*Math.cos(s*43+1.7*lateral+g.seed);
  const wall=(.45+.55*bedrock)*crown*(1-smooth(.52,.87,s));
  const out=apron*wash*(.65+.32*fragments);
  const w=berm*dry;
  // Rock loss and the deposit share the same cut, so an apron does not
  // abruptly end in a shelf floating above the underlying ground.
  delta+=w*(g.depth*face*(wall*.42-joint*(.78-.53*wash))+1.13*out);
  exposure=Math.max(exposure,w*(face*(wall*.72+.43*joint)+out*.58));
  scree=Math.max(scree,w*out);
  runoff=Math.max(runoff,w*face*joint*(1-.70*wash));
 }
 return {delta,exposure,scree,runoff};
}

function localPoint(profile,x,z){
 const dx=x-profile.x,dz=z-profile.z;
 return [profile.cs*dx+profile.sn*dz,profile.cs*dz-profile.sn*dx];
}

// Low aprons follow the height of the visible bed. The fan is widest just
// above the road bench and thins upward into the exposed sandstone.
function roadApron(x,y,z,distance,bed){
 const sway=1.5*Math.sin((z-616)*.24);
 const horizontal=1-smooth(.34,1,Math.hypot((x+152.4+sway)/11.6,(z-626.0)/13.8));
 const height=y-bed.y;
 const runoff=.55+.29*Math.sin(1.31*x-.37*z)+.15*Math.sin(1.24*z+.22*x);
 const w=horizontal*smooth(10.75,14.25,distance)*(1-smooth(3.3,7.8,height));
 const fretting=Math.cos((z-.37*x)*.74)*Math.cos((z+.57*x)*.41);
 const bench=smooth(-.35,.70,fretting)*(1-smooth(1.60,4.20,height));
 const groove=smooth(.20,.75,runoff)*smooth(.15,2.25,height);
 return {height:w*(.28+1.16*bench-.44*groove),rock:w*(.66+.43*runoff),kind:w*(.59+.38*runoff),shade:w*(.58+.29*bench)};
}

function exposedField(x,y,z,roadDistance,bed,scanFields,ground){
 const channels=ground?vergeDrains:scarpDrains;
 const drain=shapeDrainage(x,y,z,roadDistance,ground?{y:y-2.20}:bed,channels);
 const road=roadApron(x,y,z,roadDistance,bed);
 const scree=Math.max(drain.scree,road.kind);
 if(ground)return {relief:clamp(drain.delta+road.height*.49,-.69,.94),stone:Math.max(drain.exposure,road.rock*.73),recess:drain.runoff*.51,grain:.55,scanned:0,scree,contact:road.shade};
 const shoulder=(1-smooth(.39,1.0,Math.hypot((x+260)/19,(z-650)/19))) * smooth(45,51,y);
 let relief=drain.delta-3.50*shoulder+road.height,stone=Math.max(drain.exposure,road.rock),recess=drain.runoff*.54,grain=.50,scanned=0;
 const clear=smooth(10.9,18.4,roadDistance),free=smooth(.00,2.1,y-bed.y);
 const crown=1-.56*smooth(47.5,51,y)*(1-smooth(655,665,z));
 for(const q of profiles){
  const [strike,across]=localPoint(q,x,z);
  if(Math.abs(strike)>q.span||Math.abs(across)>q.width)continue;
  const acrossBend=across+2.8*Math.sin(strike*.077+q.seed)+.86*Math.cos(strike*.31);
  const oval=Math.hypot(strike/q.span,acrossBend/q.width);
  const inlandCut=1-smooth(.44,.98,oval);
  const weight=inlandCut*clear*free;
  if(weight<.002)continue;
  const joints=.50+.30*Math.sin(strike*.184+acrossBend*.095+q.seed)+.19*Math.sin(strike*.476+q.seed);
  const crossGully=smooth(.56,.93,joints)*(.65+.30*Math.cos(acrossBend*.13));
  const tilt=y+strike*q.dip+acrossBend*.15+.70*Math.sin(strike*.097+q.seed)+.64*crossGully;
  // One resistant course persists through the recesses. Higher weaker beds
  // break into shorter packets, with downslope scree rather than stripes.
  const layers=tilt/(3.78+.43*Math.sin(strike*.059+q.seed));
  const band=layers-Math.floor(layers);
  const hard=smooth(.14,.38,band)*(1-smooth(.58,.86,band));
  const scoured=(1-smooth(.04,.27,Math.abs(.93-band)))*(.36+.64*crossGully);
  const rubble=.55*Math.sin(strike*.78+acrossBend*.93)*Math.cos(acrossBend*.74-q.seed);
  const apron=(1-smooth(.16,.62,Math.abs(acrossBend/q.width+.29)))*inlandCut;
  const ledge=hard*(.94-.69*crossGully)-scoured*.30-crossGully*.48;
  relief+=weight*q.relief*(ledge+.18*apron+.09*rubble)*.72;
  stone=Math.max(stone,weight*(.49+.35*hard-.24*crossGully));
  recess=Math.max(recess,weight*(.39*scoured+.33*crossGully));
  grain=mix(grain,.5+.50*rubble,weight);
 }
 for(const image of scanFields){
  const dx=x-image.x,dz=z-image.z;
  const u=.5+(dx*image.cos-dz*image.sin)/image.width;
  const v=.5+(y-image.y+.105*(dx*image.sin+dz*image.cos))/image.height;
  const length=Math.abs(dx*image.sin+dz*image.cos);
  const feather=smooth(.025,.21,Math.min(u,v,1-u,1-v))*(1-smooth(image.depth*.45,image.depth,length));
  if(feather<.001)continue;
  const surface=image.read(u,v);
  if(!surface)continue;
  const w=feather*clear*free;
  relief+=w*surface.height*1.38*crown;
  grain=mix(grain,surface.grain,w*.70);
  recess=Math.max(recess,w*(.43-.36*surface.grain));
  stone=Math.max(stone,w*(.59+.32*surface.grain));
  scanned=Math.max(scanned,w);
 }
 return {relief,stone,recess,grain,scanned,scree,contact:road.shade};
}

function refineSurface(T,mesh,track,groundVertexAt,low,scanFields,ground=false){
 const source=mesh.geometry;
 const {position,normal,color,capeGeology,coastalHabitat,uv}=source.attributes;
 const sourceIndex=source.index.array;
 const coastIndex=[],patchIndex=[],points=[],colors=[],facies=[],seamNormals=[],texture=[],apronUV=[];
 const patchVertices=new Map(),floor={};
 // The 4 m cape grid needs four 1 m steps on high, while the retained
 // 11 m fallback keeps its three-step reduction and exact outer contact.
 const subdivisions=ground?(low?2:4):(low?3:4);
 const stone=new T.Color(0x958a76),shale=new T.Color(0x615e56),scree=new T.Color(0xa99c87),debris=new T.Color(0x807758),joint=new T.Color(0x726958);
 const tone=new T.Color(),existing=new T.Color();
 const sampled=[];
 function add(a,b,c,i,j){
  const u=i/subdivisions,v=j/subdivisions,w=1-u-v;
  const interpolate = (attribute,read)=>attribute[read](a)*w+attribute[read](b)*u+attribute[read](c)*v;
  const x=interpolate(position,'getX'),y=interpolate(position,'getY'),z=interpolate(position,'getZ');
  const key=`${Math.round(x*1000)}/${Math.round(z*1000)}`;
  if(patchVertices.has(key))return patchVertices.get(key);
  const road=track.project(x,z);
  const distance=Math.hypot(road.x-x,road.z-z);
  const bed=groundVertexAt(x,z,floor);
  const sample=exposedField(x,y,z,distance,bed,scanFields,ground);
  const raw=[interpolate(color,'getX'),interpolate(color,'getY'),interpolate(color,'getZ')];
  const surface=sample.stone;
  const tint=tone.copy(stone).lerp(shale,sample.recess*.80).lerp(scree,sample.grain*.28);
  tint.multiplyScalar(.85+.26*sample.grain);
  existing.setRGB(...raw).lerp(tint,surface*(ground?.54:.83)).lerp(debris,sample.scree*(ground?.46:.75));
  tint.copy(joint).lerp(stone,.38*sample.grain);
  existing.lerp(tint,sample.contact*(ground?.51:.96));
  const index=points.length/3;
  patchVertices.set(key,index);
  points.push(x,y+sample.relief,z);
  sampled.push(sample.scanned);
  colors.push(existing.r,existing.g,existing.b);
  if(!ground){
   const u=.53+(z-627.5+.18*(x+151))/19.2,v=.53+(y-41.7+.17*(x+151))/9.2;
   const margin=smooth(.015,.18,Math.min(u,v,1-u,1-v));
   apronUV.push(u,v,clamp(sample.contact*1.74)*margin);
  }
  if(ground){
   const abrasion=Math.max(surface,.57*sample.scree);
   facies.push(mix(interpolate(coastalHabitat,'getX'),.79,abrasion),interpolate(coastalHabitat,'getY'));
   texture.push(interpolate(uv,'getX'),interpolate(uv,'getY')+.14*sample.relief);
  }else facies.push(mix(interpolate(capeGeology,'getX'),.98,surface*.86),
   mix(interpolate(capeGeology,'getY'),sample.recess,surface*.87),
   mix(interpolate(capeGeology,'getZ'),.48+sample.recess*.29,surface*.92));
  seamNormals.push(interpolate(normal,'getX'),interpolate(normal,'getY'),interpolate(normal,'getZ'),surface);
  return index;
 }
 for(let ti=0;ti<sourceIndex.length;ti+=3){
  const a=sourceIndex[ti],b=sourceIndex[ti+1],c=sourceIndex[ti+2];
  const cx=(position.getX(a)+position.getX(b)+position.getX(c))/3;
  const cz=(position.getZ(a)+position.getZ(b)+position.getZ(c))/3;
  // Leave a cell of unsculpted boundary through which the patch joins to
  // the original triangles using the same positions, normals and material.
  const refine=(!ground&&profiles.some(p=>{
   const [u,v]=localPoint(p,cx,cz);
   return Math.abs(u)<=p.span+9&&Math.abs(v)<=p.width+9;
  }))||(ground?vergeDrains:scarpDrains).some(q=>{
   const [u,v]=drainagePoint(q,cx,cz);
   return u>=-.18-8/q.length&&u<=1.2+8/q.length&&Math.abs(v)<=q.width*1.55+7;
  });
  if(!refine){coastIndex.push(a,b,c);continue;}
  const grid=[];
  for(let i=0;i<=subdivisions;i++){
   grid[i]=[];
   for(let j=0;j<=subdivisions-i;j++)grid[i][j]=add(a,b,c,i,j);
  }
  for(let i=0;i<subdivisions;i++)for(let j=0;j<subdivisions-i;j++){
   patchIndex.push(grid[i][j],grid[i+1][j],grid[i][j+1]);
   if(j<subdivisions-i-1)patchIndex.push(grid[i+1][j],grid[i+1][j+1],grid[i][j+1]);
  }
 }
 if(!patchIndex.length)return null;
 const patch=new T.BufferGeometry();
 patch.setAttribute('position',new T.Float32BufferAttribute(points,3));
 patch.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 if(ground){
  patch.setAttribute('coastalHabitat',new T.Float32BufferAttribute(facies,2));
  patch.setAttribute('uv',new T.Float32BufferAttribute(texture,2));
 }else {
  patch.setAttribute('capeGeology',new T.Float32BufferAttribute(facies,3));
  patch.setAttribute('levanteScan',new T.Float32BufferAttribute(sampled,1));
  patch.setAttribute('coastalApronUV',new T.Float32BufferAttribute(apronUV,3));
 }
 patch.setIndex(patchIndex);
 patch.computeVertexNormals();
 const n=patch.getAttribute('normal'),base=new T.Vector3(),vertex=new T.Vector3();
 for(let i=0;i<n.count;i++){
  const at=i*4;
  base.fromArray(seamNormals,at).normalize();
  vertex.fromBufferAttribute(n,i).lerp(base,1-smooth(.017,.40,seamNormals[at+3])).normalize();
  n.setXYZ(i,vertex.x,vertex.y,vertex.z);
 }
 patch.computeBoundingBox();
 patch.computeBoundingSphere();
 return {patch,coastIndex};
}

function scanRelief(scan,photo,low){
 const {position,uv}=scan.geometry.attributes;
 const bounds=scan.geometry.boundingBox;
 const indices=scan.geometry.index.array;
 const projectedPhotograph=!!photo&&scan.id==='undercut';
 const W=projectedPhotograph?(low?120:288):(low?72:128),H=W*3/4;
 const depth=new Float32Array(W*H).fill(-Infinity),luma=new Float32Array(depth.length).fill(.50);
 const captured=projectedPhotograph?new Uint8Array(depth.length*4):null;
 const tx=new Float32Array(position.count),ty=new Float32Array(position.count);
 for(let i=0;i<position.count;i++){
  tx[i]=(W-1)*(position.getX(i)-bounds.min.x)/(bounds.max.x-bounds.min.x);
  ty[i]=(H-1)*(position.getY(i)-bounds.min.y)/(bounds.max.y-bounds.min.y);
 }
 for(let q=0;q<indices.length;q+=3){
  const a=indices[q],b=indices[q+1],c=indices[q+2];
  const x=tx[a],y=ty[a],bx=tx[b]-x,by=ty[b]-y,cx=tx[c]-x,cy=ty[c]-y;
  const d=bx*cy-by*cx;
  if(Math.abs(d)<.0001)continue;
  const x0=Math.ceil(Math.min(x,tx[b],tx[c])),x1=Math.floor(Math.max(x,tx[b],tx[c]));
  const y0=Math.ceil(Math.min(y,ty[b],ty[c])),y1=Math.floor(Math.max(y,ty[b],ty[c]));
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   const u=((i-x)*cy-(j-y)*cx)/d,v=((j-y)*bx-(i-x)*by)/d,w=1-u-v;
   if(Math.min(u,v,w)<-.0001)continue;
   const z=w*position.getZ(a)+u*position.getZ(b)+v*position.getZ(c);
   const k=i+W*j;
   if(z<=depth[k])continue;
   depth[k]=z;
   if(photo){
    const x=w*uv.getX(a)+u*uv.getX(b)+v*uv.getX(c);
    const y=w*uv.getY(a)+u*uv.getY(b)+v*uv.getY(c);
    const {pixels,width}=photo;
    const px=4*(Math.floor(clamp(x)*(width-1))+width*Math.floor(clamp(y)*(width-1)));
    luma[k]=clamp((.2126*pixels[px]+.7152*pixels[px+1]+.0722*pixels[px+2]-55)/135);
    captured?.set([pixels[px],pixels[px+1],pixels[px+2],255],k*4);
   }
  }
 }
 const face=Array.from(depth).filter(Number.isFinite).sort((a,b)=>a-b);
 const centre=face[Math.floor(.56*face.length)];
 const relief=(bounds.max.z-bounds.min.z)*.29;
 const read=(u,v)=>{
  const i=Math.floor(u*(W-1)),j=Math.floor(v*(H-1)),x=u*(W-1)-i,y=v*(H-1)-j;
  const k=i+W*j;
  const samples=[depth[k],depth[k+1],depth[k+W],depth[k+W+1]];
  if(!samples.every(Number.isFinite))return null;
  const bilinear=(a,b,c,d)=>mix(mix(a,b,x),mix(c,d,x),y);
  const height=clamp((bilinear(...samples)-centre)/relief,-.75,.85);
  const grain=bilinear(luma[k],luma[k+1],luma[k+W],luma[k+W+1]);
  return {height,grain};
 };
 return {read,captured,width:W,height:H};
}

function sourcePhotograph(scan,low){
 if(typeof OffscreenCanvas==='undefined')return null;
 const width=low?256:1024;
 const canvas=new OffscreenCanvas(width,width);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)return null;
 ctx.drawImage(scan.material.map.image,0,0,width,width);
 return {pixels:ctx.getImageData(0,0,width,width).data,width};
}

// The low coat at the lit cut uses the photographed front of the same
// source as its deformation. Keep the upper rock and original local light.
function roadApronMaterial(T,source,section,groundMaterial){
 if(!section?.captured)return source;
 const atlas=new T.DataTexture(section.captured,section.width,section.height,T.RGBAFormat);
 atlas.colorSpace=T.SRGBColorSpace;
 atlas.generateMipmaps=true;
 atlas.minFilter=T.LinearMipmapLinearFilter;
 atlas.magFilter=T.LinearFilter;
 atlas.needsUpdate=true;
 const material=source.clone();
 // Build the same cape shading before the shared sky and ground passes.
 const {shoreTile,shoreSurface}=groundMaterial?.userData??{};
 if(shoreTile)paintGinestreCapes(material,shoreTile,shoreSurface);
 const baseCompile=material.onBeforeCompile,baseKey=material.customProgramCacheKey();
 material.levanteApronMap=atlas;
 material.customProgramCacheKey=()=>baseKey+'-levante-photographed-apron';
 material.onBeforeCompile=(shader,renderer)=>{
  baseCompile.call(material,shader,renderer);
  shader.uniforms.levanteApronMap={value:atlas};
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec3 coastalApronUV;
varying vec3 levanteApron;
`).replace('#include <begin_vertex>',`#include <begin_vertex>
levanteApron=coastalApronUV;
`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 levanteApron;
uniform sampler2D levanteApronMap;
`).replace('#include <roughnessmap_fragment>',`vec4 apronStone=texture2D(levanteApronMap,levanteApron.xy);
float luma=dot(apronStone.rgb,vec3(.213,.715,.072));
float rockDetail=smoothstep(.07,.46,luma);
vec3 contactBed=diffuseColor.rgb*mix(vec3(.58,.55,.51),vec3(.85,.82,.72),rockDetail)+.085*apronStone.rgb;
float embedded=.71*levanteApron.z*smoothstep(.0,.95,apronStone.a);
diffuseColor.rgb=mix(diffuseColor.rgb,contactBed,embedded);
#include <roughnessmap_fragment>`);
 };
 return material;
}

// Weathered outcrop instances are created in idle batches. They can be
// seated once all batches exist; package resources do not depend on this.
function seatRoadFragments(T,group,groundVertexAt,root){
 const limit=performance.now()+2800;
 const wait=()=>{
  const pending=group.userData.pendingCoastalCells??group.userData.deferredCoastalCells;
  if(!root.parent)return;
  if(pending&&performance.now()<limit){setTimeout(wait,35);return;}
  const matrix=new T.Matrix4(),point=new T.Vector3(),size=new T.Vector3(),rotation=new T.Quaternion(),bed={};
  let count=0;
  for(const rocks of group.children){
   if(!rocks.isInstancedMesh||rocks.name!=='Weathered limestone outcrops')continue;
   let changed=false;
   for(let i=0;i<rocks.count;i++){
    rocks.getMatrixAt(i,matrix);
    matrix.decompose(point,rotation,size);
    if(point.x< -239||point.x> -216||point.z<568||point.z>598||size.length()<2.7)continue;
    size.multiply(new T.Vector3(.64,.39,.61));
    point.y=groundVertexAt(point.x,point.z,bed).y-.28*size.y;
    rocks.setMatrixAt(i,matrix.compose(point,rotation,size));
    changed=true;count++;
   }
   if(changed){rocks.instanceMatrix.needsUpdate=true;rocks.computeBoundingBox();rocks.computeBoundingSphere();}
  }
  root.userData.seatedFragments=count;
 };
 wait();
}

export async function mountGinestreEarlyCliff(T,group,{track,capes,groundVertexAt,low}){
 if(track.layout!=='grand')return;
 const cape=capes.find(mesh=>mesh.userData.geography==='survey-coastal-chain-levante');
 if(!cape)return;
 let scanFields=[],apronSection;
 try {
  const entries=await Promise.all([...new Set(contacts.map(contact=>contact.id))]
   .map(async id=>[id,await loadScannedOutcrop(T,id,{low})]));
  const photo=sourcePhotograph(entries[0][1],low);
  const library=new Map(entries.map(([id,scan])=>[id,scanRelief(scan,photo,low)]));
  scanFields=contacts.map(contact=>({...contact,cos:Math.cos(contact.yaw),sin:Math.sin(contact.yaw),read:library.get(contact.id).read}));
  apronSection=library.get('undercut');
 } catch(error){console.warn('Levante scan contacts unavailable',error);}
 const root=new T.Group();
 root.name='Ginestre / early Levante road cut and marine scarp';
 const groundTiles=group.children.filter(o=>o.name==='Stratified coastal escarpment / green terraces');
 for(const parent of [cape,...groundTiles]){
  const ground=parent!==cape;
  if(ground){
   const box=parent.geometry.boundingBox;
   if(box.max.x< -244||box.min.x> -129||box.max.z<472||box.min.z>661)continue;
  }
  const refined=refineSurface(T,parent,track,groundVertexAt,low,scanFields,ground);
  if(!refined)continue;
  const material=ground?parent.material:roadApronMaterial(T,parent.material,apronSection,groundTiles[0]?.material);
  const slope=new T.Mesh(refined.patch,material);
  slope.name=ground?'Ginestre / Levante talus apron':'Ginestre / carved Levante flysch and talus';
  slope.receiveShadow=parent.receiveShadow;
  root.add(slope);
  parent.geometry.setIndex(refined.coastIndex);
 }
 group.add(root);
 seatRoadFragments(T,group,groundVertexAt,root);
 return root;
}
