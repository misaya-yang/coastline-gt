// Metered bedding and spalls next to the original survey, with an independent
// solid silhouette for the vertical joints missed by vertical DEM samples.
import {seeded,station} from '../grand/fabrication.mjs';

export function readCleavage(T,buffer){
 const v=new DataView(buffer),count=v.getUint16(4,true);
 if(v.getUint32(0,false)!==0x434c4531||count!==8)throw Error('Bad limestone kit');
 let k=6;
 const u16=()=>{const q=v.getUint16(k,true);k+=2;return q;};
 const read=()=>{const q=v.getInt16(k,true);k+=2;return q/10000;};
 const blocks=Array.from({length:count},()=>{
  const n=u16(),faces=u16();
  if(n>500||faces>900||!n||!faces)throw Error('Bad limestone counts');
  const verts=Array.from({length:n},()=>[read(),read(),read()]);
  const p=new Float32Array(faces*9),g=new T.BufferGeometry();
  for(let j=0;j<faces*3;j++)p.set(verts[u16()],j*3);
  g.setAttribute('position',new T.BufferAttribute(p,3));g.computeVertexNormals();
  const normal=g.attributes.normal,uv=new Float32Array(faces*6),c=new Float32Array(p.length);
  for(let i=0;i<normal.count;i++){
   const [x,y,z]=p.subarray(i*3,i*3+3);
   const top=Math.abs(normal.getY(i))>.69,face=Math.abs(normal.getX(i))>.65;
   uv.set(top?[x,z]:face?[z,y]:[x,y],i*2);
   const shade=Math.min(1,.84+.34*y+.11*normal.getY(i));
   c.set([shade,shade,shade],i*3);
  }
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('color',new T.BufferAttribute(c,3));
  return g;
 });
 if(k!==buffer.byteLength)throw Error('Limestone kit length');
 return blocks;
}

async function load(T){
 const r=await fetch(new URL('./jointed-limestone.bin.gz',import.meta.url),{signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Limestone kit unavailable');
 let b=await r.arrayBuffer();
 if(new DataView(b).getUint16(0)===0x1f8b)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return readCleavage(T,b);
}

// Each spur has one strike direction and dip. Weak layers are set back
// from the broken front, independent of the pitch of the paved grade.
// station, side, exposed length, bench setback, height, dip, strike
const spurs=[
 [54,1,56,33,8,.29,.21],[99,1,47,25,6,.25,-.07],[154,1,59,39,9,.29,-.1],
 [106,-1,29,32,6,-.37,-.2],[177,-1,43,39,10,-.34,.31],
 [481,-1,54,36,8,.47,-.56],[624,1,35,31,6,.42,-.33]
];

export async function installCleavage(T,parent,{track,datum,groundY,low,rockMaterial}){
 const kit=await load(T);
 return erectCleavage(T,parent,{track,datum,groundY,low,rockMaterial,kit});
}
export function erectCleavage(T,parent,{track,datum,groundY,low,rockMaterial,kit}){
 const material=new T.MeshStandardMaterial({map:rockMaterial.map,normalMap:rockMaterial.normalMap,
  vertexColors:true,roughness:.91,normalScale:new T.Vector2(.76,.76),envMapIntensity:.53});
 material.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
  #if defined(USE_MAP) && defined(USE_INSTANCING)
    vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    vec2 tileSize=abs(normal.y)>.69?dims.xz:abs(normal.x)>.65?dims.zy:dims.xy;
    vMapUv=uv*tileSize/3.9+instanceMatrix[3].xz*.083;
    #ifdef USE_NORMALMAP
      vNormalMapUv=vMapUv;
    #endif
  #endif`);
 };
 const floor=groundY.rendered||groundY,pose=new T.Object3D();
 const piles=kit.map(()=>[]),tint=new T.Color();
 function place(index,x,y,z,w,h,len,yaw,roll,pitch,col){
  pose.position.set(x,y,z);pose.scale.set(w,h,len);
  pose.rotation.set(pitch,yaw,roll,'YXZ');pose.updateMatrix();
  piles[index%piles.length].push([pose.matrix.clone(),col]);
 }
 for(const [s,side,length,offset,originalHeight,originalDip,strike] of spurs){
  // At the lower gallery arm these same exposed beds sit across a
  // narrower cut. Keep them beneath the cast slab and rooted in the toe.
  const rooted=track.layout==='grand'&&s===481,lowerGallery=s===624&&track.layout!=='grand';
  const height=lowerGallery?2.95:rooted?6.65:originalHeight;
  const dip=lowerGallery?.16:rooted?.35:originalDip;
  const rnd=seeded(s+1071),a=track.sample(s),origin=station(track,s,side*offset);
  const yaw=a.yaw+strike,si=Math.sin(yaw),cs=Math.cos(yaw);
  const band=7+rnd()*3,fracture=seeded(22011+s);
  // A split outcrop with a worn-out central gully and two end buttresses.
  for(let i=0;i<length/band;i++){
   const u=-length/2+i*band+band/2;
   const span=band*(1.03+rnd()*.38);
   const retreat=(rnd()-.41)*5+(Math.abs(u)<5?height*.34:0);
   const x=origin[0]+u*si+cs*side*retreat,z=origin[2]+u*cs-si*side*retreat;
   if(datum.near(x,z).d<track.width+span*.85+2)continue;
   const high=height*(.52+.36*rnd()+.23*Math.cos(u/length*5)+.18*Math.sin(1.5*i));
   const datumY=floor(x,z)-(lowerGallery?.56:0);
   if(rooted){
    // Uphill layers continue into a buttress that starts well below the
    // actual grade. Fill the unsupported space beneath the toe of the bed.
    const px=x-side*cs*2.9,pz=z+side*si*2.9;
    if(datum.near(px,pz).d>track.width+8.6){
      place(i+3,px,floor(px,pz)-high*.48,pz,high*1.48,high*1.75,span*1.05,
        yaw+.089,side*dip*.32,dip*.52,0xa9a391);
    }
   }
   // A continuous unweathered core undercuts the stepped joint. Each
   // projecting flake is backed into this mass up to its upper seam.
   const crown=datumY+high*.35-u*dip*.22;
   const rake=dip*(.49+.78*fracture())+(i%4===0?-.24:.06);
   // Rotated and partially buried slabs hide the join at the foot. Their
   // elevation comes from the actual road cut, including coarse-grade samples.
   for(let k=0;k<6;k++){
    const v=(fracture()-.5)*span*1.27;
    const size=high*(.29+fracture()*.55);
    const q=side*(size*.53+1.7+fracture()*3.9);
    const px=x+v*si-q*cs,pz=z+v*cs+q*si;
    const angle=fracture()-.5,tilt=fracture()-.5;
    if((low&&k%2===1)||datum.near(px,pz).d<10.5+size*.92)continue;
    place(i+k,px,floor(px,pz)+size*.066,pz,size*1.13,size*.79,size*1.24,
     yaw+angle*.84,side*(.16+tilt),rake+tilt,k%3?0xcdc7b7:0xb3aca4);
   }
   place(i,x+side*cs*2.1,crown-high*.29,z-side*si*2.1,high*1.03,high*1.97,span*1.02,yaw,side*dip*.49,dip,0xa69583);
   let rise=-high*.52;
   for(let layer=0;rise<high;layer++){
    const thin=fracture()<.37;
    const h=high*(thin?.11:.24)*(.88+.63*rnd());
    const d=side*(rise*.49+(thin?.37:0)+.81*rnd());
    const c=thin?0x8a8884:[0xdadbd9,0xccc5b8,0xb7b7ad,0xe2dacd][Math.floor(4*rnd())];
    const kind=Math.floor(rnd()*8);
    const depth=high*((rooted?.92:1.14)+.39*rnd()),yawDelta=.24*rnd(),tilt=rake+(.5-rnd())*.11;
    const split=!thin&&layer>0&&fracture()>.48,ratio=.35+fracture()*.26;
    const yy=datumY+rise+h*.46-u*dip*.22;
    if(split&&!low){
     for(const f of [-1,1]){
      const len=span*(f<0?ratio:1-ratio),dz=f*(span-len)*.5;
      place(kind+(f+1),x+cs*d+si*dz,yy-dz*Math.sin(tilt),z-si*d+cs*dz,
       depth,h*1.92,len*1.13,yaw+yawDelta+f*.106,side*dip*.68,tilt,c);
     }
    }else if(!low||!thin)place(kind,x+cs*d,yy,z-si*d,depth,h*2.14,span,yaw+yawDelta,side*dip*.65,tilt,c);
    rise+=h*.93;
   }
  }
  // Sorted runout. A few large blocks stop below the face, while smaller
  // shards collect on the apron. Root every shard against the final mesh.
  for(let j=0;j<112;j++){
   const u=.5*(rnd()+rnd()-1),t=rnd()**.74;
   const size=(.12+rnd()**2*2.9)*(.14+.86*t);
   const [x,,z]=station(track,s+u*length*1.58,side*(9.2+(offset-10)*t));
   const y=floor(x,z),rot=rnd(),c=rnd()<.63?0xa4a29b:0xdedaca;
   if((low&&size<.97)||datum.near(x,z).d<8.4+size)continue;
   place(j,x,y+.025*size,z,size*.94,size*.55,size*1.47,yaw+rot*3,dip*.52,rot*.6,c);
  }
 }
 const meshes=[];
 piles.forEach((pieces,i)=>{
  const mesh=new T.InstancedMesh(kit[i],material,pieces.length);
  mesh.name='Galibier / tilted calcareous beds and apron';
  pieces.forEach(([matrix,colour],n)=>{mesh.setMatrixAt(n,matrix);mesh.setColorAt(n,tint.setHex(colour));});
  mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();
  parent.add(mesh);meshes.push(mesh);
 });
 return camera=>{
  const road=track.project(camera.position.x,camera.position.z);
  for(const mesh of meshes)mesh.visible=road.s<(low?770:940)||road.s>track.length-260;
 };
}
