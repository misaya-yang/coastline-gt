import {registerTrunks} from '../../src/world/solid-trunks.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {seeded95} from './natural-cuts.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {crownFits} from './alpine-reach.mjs';

// Warm terrace margins hold the larger broadleaves. In the higher draws,
// a lower growth form shelters beneath spruce and loose larch canopies.
const bands=[
  // Low troughs on the approach. Regrowth crowds the shaded side of the
  // meadow and thins at the refuge access and the higher exposed ledges.
  [69,1,47,24,10,27],[154,1,57,39,17,33],[208,-1,39,29,13,33],
  [246,-1,59,34,21,38],[274,1,49,44,21,36],[414,1,48,33,12,25],
  [557,-1,58,27,14,27],[718,1,57,47,19,25],
  [6805,1,58,83,27,36],[6893,1,75,78,25,43],[6971,1,68,58,23,36],
  [7039,-1,60,37,12,53],[7095,-1,62,42,16,57],[7140,-1,51,36,15,39],
  [7189,-1,61,39,17,58],[7235,-1,48,35,13,51],[7258,-1,44,58,19,37],[7296,1,54,39,19,41],
  [7337,-1,45,41,18,35],[7392,1,42,36,15,32],
  // Short, wind-pruned alder on the protected side of the till. Leave the
  // active wall drains, high snow slopes and open side of the col bare.
  [657,-1,69,38,17,27],[795,1,73,31,15,30],[919,1,61,35,19,27],
  [1001,-1,76,29,11,34],[1076,1,84,26,14,43],[1151,-1,48,25,13,31],
  [1190,1,67,35,19,35],[1326,1,70,28,13,28],
  // The eastern basin drains towards the valley. Several stream-side
  // thickets run below, then across the planted conifer belt.
  [2824,1,81,45,16,24],[2931,-1,67,34,19,31],[3014,1,85,27,12,37],
  [3164,1,70,29,12,39],[3167,-1,60,36,15,32],[3276,-1,81,41,18,37],
  [3380,1,66,30,15,34],[3481,-1,70,31,15,38],[3558,1,69,27,12,48],
  [3631,-1,93,37,17,48],[3727,1,88,41,20,32],[3865,-1,71,31,16,39],
  [4451,1,90,46,19,32],[4608,-1,59,29,13,32],[4724,1,70,31,17,31],
  [6365,1,57,42,15,30],[6481,-1,79,29,14,26],[6651,-1,57,33,17,25],
  [3295,-1,38,28,16,34],[3537,-1,43,32,9,37],[3593,1,46,30,12,32],
  [3767,1,52,36,14,25],[3913,-1,54,44,21,33],[4178,1,43,37,11,28],
  [4337,-1,61,45,20,28],[4579,1,43,28,12,27],[4616,1,47,36,19,48],
  [4668,-1,53,31,13,31],[6866,1,70,34,17,29],[7148,-1,54,35,9,35],
];
const colors=[0xb3ba8d,0xbcc395,0xa6b38d,0x9db287,0xc4c594];

export function alpineMixedStandSites(track,surface,datum,landmarks,low){
  if(track.circuitId!=='alpine'||track.layout!=='grand')return [];
  const trees=[],reserved=Object.values(landmarks),blocks=new Map();
  const spacing=5;
  for(const [center,side,along,offset,width,count] of bands){
    const random=seeded95(3101+center*7263);
    for(let i=0;i<count*2;i++){
      const shift=(random()+random()-1)*along,across=(random()+random()-1)*width;
      const hollow=.34*Math.cos(shift*.092+center*.003)+.66*Math.cos(shift*.044-across*.172);
      const station=center+shift,load=random(),age=random(),diversity=random(),yaw=random()*2*Math.PI;
      const variation=Math.floor(diversity*3),sample=random();
      const setback=side*(offset+across+7.3*hollow);
      if(load>.48+.52*hollow||low&&sample>.55)continue;
      const p=track.sample(station),x=p.x+Math.cos(p.yaw)*setback,z=p.z-Math.sin(p.yaw)*setback;
      if(datum.near(x,z).d<track.width+11.3||reserved.some(q=>Math.hypot(x-q.x,z-q.z)<(q.radius||5)+7))continue;
      const floor=surface(x,z);
      if(floor<2.5||floor>112)continue;
      const dx=(surface(x+1.1,z)-surface(x-1.1,z))/2.2,dz=(surface(x,z+1.1)-surface(x,z-1.1))/2.2;
      const grade=Math.hypot(dx,dz);
      if(grade>.63)continue;
      const hollowDepth=(surface(x+4,z)+surface(x-4,z)+surface(x,z+4)+surface(x,z-4))*.25-floor;
      if(hollowDepth<-.81||hollowDepth>.93)continue;
      const sheltered=Math.max(0,1-(floor-25)*.020-.55*grade);
      const exposure=Math.min(1,Math.max(0,(floor-58)/47));
      const height=(2.23+(3.41+2.65*sheltered)*age**.73)*(1-.61*exposure);
      if(!crownFits(surface,x,z,height,.46*height,true))continue;
      const xi=Math.floor(x/spacing),zi=Math.floor(z/spacing),key=xi+':'+zi;
      const gap=1.85+height*.52;
      let clear=true;
      for(let a=-2;a<=2&&clear;a++)for(let b=-2;b<=2;b++){
        if(blocks.get((xi+a)+':'+(zi+b))?.some(q=>Math.hypot(x-q.x,z-q.z)<Math.max(gap,q.gap))){clear=false;break;}
      }
      if(!clear)continue;
      const site={station,x,y:floor-.14-.17*grade,z,height,yaw,variation,gap,grade,
        breadth:.87+.25*hollow+.17*age,color:colors[Math.floor(load*31.3)%colors.length]};
      if(!blocks.has(key))blocks.set(key,[]);
      blocks.get(key).push(site);
      trees.push(site);
    }
  }
  return trees;
}

export function decodeAlpineBroadleaves(T,buffer){
  if(buffer.byteLength<8)throw new Error('Incomplete Alpine broadleaf pack');
  const data=new DataView(buffer),count=data.getUint32(4,true);
  if(data.getUint32(0)!==0x41464231||count!==6)throw new Error('Invalid Alpine broadleaf pack');
  let start=8;
  const geometries=[];
  for(let i=0;i<count;i++){
    if(data.byteLength-start<4)throw new Error('Incomplete Alpine broadleaf mesh');
    const length=data.getUint32(start,true);start+=4;
    if(length<12||start+length>data.byteLength)throw new Error('Invalid Alpine broadleaf mesh length');
    const g=decodeCoastalGeometry(T,buffer.slice(start,start+length));
    const shades=new Uint8Array(g.attributes.position.count*3);
    for(let k=0;k<shades.length/3;k++){
      const value=data.getUint8(start+12+k*14+9);
      shades[k*3]=value;
      shades[k*3+1]=Math.round(value*.977);
      shades[k*3+2]=Math.round(value*.919);
    }
    g.setAttribute('color',new T.BufferAttribute(shades,3,true));
    geometries.push(g);
    start+=length;
  }
  if(start!==data.byteLength)throw new Error('Unexpected Alpine broadleaf pack data');
  return geometries;
}

async function broadleafPack(T,tier){
  const url=tier==='near'?new URL('./alpine-biome/broadleaf-near.geo.gz',import.meta.url):
    new URL('./alpine-biome/broadleaf-far.geo.gz',import.meta.url);
  const file=await fetch(url,{signal:AbortSignal.timeout(12000)});
  if(!file.ok||!file.body)throw new Error('Alpine broadleaf resource unavailable');
  return decodeAlpineBroadleaves(T,await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export async function installAlpineMixedStand(T,parent,{track,surface,datum,landmarks,low}){
  if(!canLoadCoastal())return null;
  const sites=alpineMixedStandSites(track,surface,datum,landmarks,low);
  if(!sites.length)return null;
  const far=broadleafPack(T,'far');
  const [high,compact,leaf,bark]=await Promise.all([low?far:broadleafPack(T,'near').catch(()=>far),far,
    coastalTexture(T,low?'regions/akina-broadleaf.webp':'woodland-v98/alder-boughs.webp'),
    coastalTexture(T,'port-industrial/street-tree-bark.webp')]);
  const trunk=new T.MeshStandardMaterial({map:bark,vertexColors:true,roughness:.92,envMapIntensity:.36});
  const crown=new T.MeshStandardMaterial({map:leaf,vertexColors:true,alphaTest:.31,roughness:.88,side:T.DoubleSide,
    forceSinglePass:true,alphaToCoverage:!low,envMapIntensity:.44});
  lightFoliage(T,crown,{center:2.13,spread:1.64,transmission:.43});
  const depth=new T.MeshDepthMaterial({map:leaf,depthPacking:T.RGBADepthPacking,alphaTest:.31,side:T.DoubleSide});
  const group = new T.Group();group.name='Alpine / alder and rowan understory';
  group.userData.alpineBroadleafSites=sites;
  const batches=new Map(),pose=new T.Object3D(),tint=new T.Color();
  for(const site of sites){
    const id=`${Math.floor(site.x/87)}:${Math.floor(site.z/87)}:${site.variation}`;
    if(!batches.has(id))batches.set(id,[]);
    batches.get(id).push(site);
  }
  const draws=[];
  for(const trees of batches.values())for(let part=0;part<2;part++){
    const index=trees[0].variation*2+part,mesh=new T.InstancedMesh(compact[index],part?crown:trunk,trees.length);
    for(const [i,tree] of trees.entries()){
      const scale=tree.height/5;
      pose.position.set(tree.x,tree.y,tree.z);
      pose.rotation.y=tree.yaw;
      pose.scale.set(scale*tree.breadth,scale,scale);
      pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
      tint.setHex(tree.color);mesh.setColorAt(i,tint);
    }
    mesh.name=part?'Alpine broadleaf / parted crowns':'Alpine broadleaf / rooted stems';
    if(!part)registerTrunks(mesh,null,high[index]);
    mesh.receiveShadow=true;
    if(part)mesh.customDepthMaterial=depth;
    mesh.computeBoundingSphere();group.add(mesh);draws.push({mesh,index});
  }
  parent.add(group);
  let lastX=Infinity,lastZ=Infinity;
  return {group,update(camera){
    const {x,z}=camera.position;
    if(Math.hypot(lastX-x,lastZ-z)<9.8)return;
    lastX=x;lastZ=z;
    for(const {mesh,index} of draws){
      const {center,radius}=mesh.boundingSphere,dist=Math.hypot(x-center.x,z-center.z);
      mesh.visible=dist<radius+(low?108:174);
      if(!mesh.visible)continue;
      mesh.geometry=low||dist>radius+34?compact[index]:high[index];
      mesh.castShadow=!low&&dist<radius+23;
    }
  }};
}
