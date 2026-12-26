import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {coastalTexture} from '../coastal-scans.mjs';
import {decodeAlpineConifers} from '../alpine-valley-stand.mjs';
import {decodeAlpineBroadleaves} from '../alpine-mixed-stand.mjs';
import {readGzip} from './basin.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const clamp=x=>Math.max(0,Math.min(1,x));
const cell=48;
const key=(x,z)=>Math.floor(x/cell)+Math.floor(z/cell)*1024;

// Clearance is measured to every open or closed deck. A nearest mainline
// offset would leave trees in the shortcuts, particularly at the flares.
export function keepClear(track){
 const bins=new Map();
 for(const lane of [track,...track.branches]){
  const n=Math.ceil(lane.length/3);
  for(let i=0;i<=n;i++){
   const s=i*lane.length/n,{x,z}=lane.sample(s),w=lane.halfWidthAt?.(s)??track.width;
   const id=key(x,z);
   for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const k=id+dx+dz*1024;
    let list=bins.get(k);if(!list)bins.set(k,list=[]);
    list.push(x,z,w);
   }
  }
 }
 return (x,z)=>{
  const list=bins.get(key(x,z));
  let gap=32;
  if(list)for(let k=0;k<list.length;k+=3){
   const a=list[k]-x,b=list[k+1]-z,t=gap+list[k+2],d=a*a+b*b;
   if(d<t*t)gap=Math.sqrt(d)-list[k+2];
  }
  return gap-.21;
 };
}

// The headwater meadows are open. Cool north-facing draws and the steep
// wall beyond the river carry dense forest, with alder tucked in the lee.
export function forestPlan(basin,clearance,water,low){
 const p={},random=rng(29890),sites=[];
 const spread=low?9.7:7.9;
 for(let i=-1170;i<1160;i+=spread)for(let j=-1160;j<1150;j+=spread){
  const x=i+spread*random(),z=j+spread*random();
  const gap=clearance(x,z);if(gap<6)continue;
  basin.vertexAt(x,z,p);
  const grade=Math.hypot(p.dx,p.dz),y=p.y;
  if(!y||grade>1.12||y>313||water.flooded(x,y,z))continue;
  const grove=.5+.26*Math.cos(x*.035-z*.019)+.19*Math.sin(x*.009+z*.043)+.12*Math.cos(.066*x+.063*z);
  const meadow=x< -395&&x> -767&&z<374?1:0;
  const riverSide=x< -545&&x> -940&&y<47;
  const rainShadow=clamp(.56+.59*grove+.23*p.dz-p.hab*.57-meadow*.4);
  const belt=clamp(1.31-y*.00345-.34*grade);
  const density=clamp((rainShadow-.13)*1.29+(riverSide?.09:0))*belt;
  if(random()>density)continue;
  const shelter=clamp((.77-p.hab)*1.7),young=clamp((11-gap)*.18+.40*(1-shelter)+.22*grade);
  const alder=riverSide&&random()<.71||y<130&&random()<.21+.25*shelter;
  const kind=alder?'alder':random()<young?'juvenile':y>156||random()<.17?'larch':shelter>.48?'fir':'spruce';
  const height=(kind==='juvenile'?3.2+4.8*random():alder?3.7+6*random():10+11*random())*
   (.72+.32*rainShadow+.16*random())*clamp(1.58-y/254);
  if(height<1.8||gap<4.7+height*.33)continue;
  const variation=Math.floor(random()*3);
  const hue=.74+random()*.41;
  sites.push({x,y:y-.12-.18*grade,z,kind,height,variation,angle:random()*Math.PI*2,
   scale:.78+random()*.29,hue});
 }
 return sites;
}

// Full support limbs and rolled sprays within the driving envelope. At
// distance keep the outside spray of each whorl, still with physical depth.
function distantCrown(T,g){
 const idx=g.index.array,ids=[];
 const u=g.getAttribute('position');
 for(let k=0;k+11<idx.length;k+=12){
  const a=idx[k],b=idx[k+1],c=idx[k+7],d=idx[k+11];
  const extent=Math.max(Math.hypot(u.getX(a),u.getZ(a)),Math.hypot(u.getX(b),u.getZ(b)));
  if(k%24===0||extent>1.24)ids.push(a,b,c,a,c,d);
 }
 const lite=new T.BufferGeometry();
 for(const [name,a] of Object.entries(g.attributes))lite.setAttribute(name,a);
 lite.setIndex(ids);
 lite.boundingBox=g.boundingBox;
 lite.boundingSphere=g.boundingSphere;
 return lite;
}

export async function installForest(T,group,basin,low,clearance,water){
 const pack=(id)=>readGzip(new URL('../alpine-biome/'+id+'.geo.gz',import.meta.url));
 const [far,near,alder,alderNear,bark,needle,leaf,limbNormal,needleNormal]=await Promise.all([
  pack('far').then(b=>decodeAlpineConifers(T,b)),
  low?null:pack('near').then(b=>decodeAlpineConifers(T,b)),
  pack('broadleaf-far').then(b=>decodeAlpineBroadleaves(T,b)),
  low?null:pack('broadleaf-near').then(b=>decodeAlpineBroadleaves(T,b)),
  coastalTexture(T,'alpine-biome/limb-color.webp',true,true),
  coastalTexture(T,low?'alpine-biome/needle-far.webp':'alpine-biome/needle-branch.webp'),
  coastalTexture(T,'regions/akina-broadleaf.webp'),
  low?null:coastalTexture(T,'alpine-biome/limb-normal.webp',false,true),
  low?null:coastalTexture(T,'alpine-biome/needle-normal.webp',false)
 ]);
 bark.repeat.y=5;
 if(limbNormal)limbNormal.repeat.y=5;
 const wood=new T.MeshStandardMaterial({map:bark,normalMap:limbNormal,vertexColors:true,roughness:.89,color:0xbfad99});
 const canopy=(map,normalMap)=>{
  const m=new T.MeshStandardMaterial({map,normalMap,vertexColors:true,roughness:.92,alphaTest:map===leaf?.31:.138,
    forceSinglePass:true,side:T.DoubleSide,alphaToCoverage:!low,envMapIntensity:.49});
  m.normalScale.setScalar(.63);
  lightFoliage(T,m,{center:2.16,spread:2.55,transmission:.43});
  return m;
 };
 const needles=canopy(needle,needleNormal),leaves=canopy(leaf,null);
 const sites=forestPlan(basin,clearance,water,low);
 const layers=new Map(),pose=new T.Object3D(),tint=new T.Color();
 const countByTier=[128,256,1536];
 function layer(kind,variant,tier){
  const id=kind+'-'+variant+'-'+tier;
  if(layers.has(id))return layers.get(id);
  const broad=kind==='alder',data=tier===0&&near?near:far;
  const [trunk,crown]=broad?(tier===0&&alderNear?alderNear:alder).slice(variant*2,variant*2+2):data[kind][variant].geometry;
  const parts=[];
  const capacity=countByTier[tier];
  function instanced(g,m,tag){
   const o=new T.InstancedMesh(g,m,capacity);
   o.name='Yunling / '+kind+' '+tag;
   o.receiveShadow=true;o.castShadow=!low&&tier===0;
   o.frustumCulled=false;
   o.instanceMatrix.setUsage(T.DynamicDrawUsage);
   o.userData.skyOccluder=false;
   o.layers.set(0);
   o.count=0;o.visible=false;
   o.setColorAt(0,tint.setHex(0xffffff));
   group.add(o);parts.push(o);
  }
  if(tier<2)instanced(trunk,wood,'limbs');
  instanced(tier===2?distantCrown(T,crown):crown,broad?leaves:needles,'crown');
  const dataRow={parts,capacity,n:0};
  layers.set(id,dataRow);
  return dataRow;
 }
 const ranges=low?[0,112,495]:[54,164,730];
 const hues={spruce:0x98af9b,fir:0x96ac81,larch:0xcacc8c,juvenile:0x97b97f,alder:0x9cb47e};
 for(const site of sites){
  const {kind,angle,x,y,z,height,scale,hue,variation}=site;
  const s=height/(kind==='alder'?5:8);
  pose.position.set(x,y,z);
  pose.rotation.y=angle;pose.scale.set(s*scale,s,s*scale);pose.updateMatrix();
  site.matrix=pose.matrix.clone();site.tint=new T.Color(hues[kind]).multiplyScalar(hue);
  site.layers=ranges.map((r,tier)=>!r||kind==='alder'&&tier===2?null:layer(kind,tier===2?0:variation,tier));
 }
 let lastX=Infinity,lastZ=Infinity,lookX=0,lookZ=0;
 const direction=new T.Vector3();
 // A padded view sector still covers the car shadow and the next strip of
 // trees when turning in. The short radius retains rearward mirror detail.
 function update(camera){
  const {x,z}=camera.position;
  if(camera.getWorldDirection)camera.getWorldDirection(direction);
  if((lastX-x)**2+(lastZ-z)**2<18&&(lookX-direction.x)**2+(lookZ-direction.z)**2<.005)return;
  lookX=direction.x;lookZ=direction.z;
  const gate=Math.cos(Math.min(1.64,Math.atan(Math.tan((camera.fov||60)*Math.PI/360)*(camera.aspect||1.85))+.22));
  lastX=x;lastZ=z;
  for(const layer of layers.values())layer.n=0;
  for(const site of sites){
   const d=(site.x-x)**2+(site.z-z)**2;
   if(d>ranges[2]**2||d>(site.height*55)**2)continue;
   if(d>55*55&&lookX*(site.x-x)+lookZ*(site.z-z)<Math.sqrt(d)*gate-10)continue;
   const tier=d<ranges[0]**2?0:d<ranges[1]**2?1:2;
   const row=site.layers[tier];
   if(!row||row.n>=row.capacity)continue;
   for(const part of row.parts){
    part.setMatrixAt(row.n,site.matrix);
    part.setColorAt(row.n,part.material===wood?tint.setRGB(.86,.83,.8):site.tint);
   }
   row.n++;
  }
  for(const {parts,n} of layers.values())for(const part of parts){
   part.count=n;part.visible=n>0;
   if(n){
    part.instanceMatrix.clearUpdateRanges();
    part.instanceMatrix.addUpdateRange(0,n*16);part.instanceMatrix.needsUpdate=true;
    part.instanceColor.clearUpdateRanges();
    part.instanceColor.addUpdateRange(0,n*3);part.instanceColor.needsUpdate=true;
   }
  }
 }
 return {sites,update};
}

// Static sky obstruction under each crown. The footprint follows the
// planted height, not the view or selected geometry tier.
export function canopyMask(T,sites,low){
 const size=low?1024:2048;
 const data=new Uint8Array(size*size),unit=size/2400;
 data.fill(255);
 for(const {x,z,height,scale} of sites){
  const a=(x+1200)*unit,b=(z+1200)*unit;
  const radius=Math.max(1,height*scale*.53*unit);
  for(let j=Math.max(0,Math.floor(b-radius));j<Math.min(size,b+radius);j++)
   for(let i=Math.max(0,Math.floor(a-radius));i<Math.min(size,a+radius);i++){
    const u=((j+.5-b)**2+(i+.5-a)**2)/(radius*radius);
    if(u<1)data[j*size+i]=Math.max(65,data[j*size+i]*(1-.58*(1-u)**2));
   }
 }
 const map=new T.DataTexture(data,size,size,T.RedFormat);
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return map;
}
