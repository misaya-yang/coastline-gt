// Metered bedding and spalls next to the original survey, with an independent
// solid silhouette for the vertical joints missed by vertical DEM samples.
import {seeded,station} from '../grand/fabrication.mjs';
import {alpineCirqueField,shadeAlpineFirn} from '../alpine-cirques/loader.mjs';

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
  g.userData.base=verts.filter(([,y])=>y<-.247);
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
 const [kit,field]=await Promise.all([load(T),alpineCirqueField(T,track,groundY.rendered||groundY,low)?.catch(()=>null)]);
 return erectCleavage(T,parent,{track,datum,groundY,low,rockMaterial,kit,field});
}

// The flanks receive trains of frost-shattered blocks below jointed ledges.
// First find a supported head in the actual scanned cut, then trace the
// downhill fall line. The lower layers break into smaller, splayed clasts.
const fractureBelts=[
 [810,984,-1,.27],[1004,1332,-1,-.38],[1548,1904,-1,.41],
 [2870,3100,1,.24],[3246,3476,1,-.43],[3500,3784,1,-.31],
 [4500,4690,1,.39],[5731,5988,-1,.25],[6140,6451,1,-.51],
 [6542,6826,-1,.31],[7312,7742,-1,-.37],[8160,8420,1,-.19],
];

export function alpineRockfallSites(T,track,datum,surface,kit,low){
 const classic=track.layout!=='grand';
 const belts=classic?[[828,1058,-1,.27],[1114,1363,1,-.38],[1647,1855,-1,.41]]:fractureBelts;
 const sites=[],probe=new T.Vector3(),rotation=new T.Euler();
 for(const [start,end,side,dip] of belts){
  const random=seeded(start*107);
  for(let s=start;s<end;s+=14+24*random()){
   const p=track.sample(s),nx=side*Math.cos(p.yaw),nz=-side*Math.sin(p.yaw);
   let best=.33,head;
   for(let u=21+random()*4;u<=46;u+=3){
    const x=p.x+nx*u,z=p.z+nz*u,y=surface(x,z);
    const east=(surface(x+2,z)-surface(x-2,z))*.25;
    const south=(surface(x,z+2)-surface(x,z-2))*.25;
    const slope=Math.hypot(east,south),up=east*nx+south*nz;
    if(up<.32||slope>2.15||y<p.y+.7||!Number.isFinite(y))continue;
    const score=up-.52*Math.abs(up-.93)-.008*(u-21);
    if(score>best){best=score;head={x,y,z,u,a:east/slope,b:south/slope};}
   }
   if(!head)continue;
   const {x,y,z,u,a,b}=head;
   const size=1.9+random()*2.4;
   const strike=Math.atan2(-b,a)+(random()-.5)*.43;
   const alongX=Math.sin(strike),alongZ=Math.cos(strike);
   for(let i=0;i<34;i++){
    const ledge=i<6,run=ledge?.21+.33*random():random()**.45;
    const across=ledge?(i-2.5)*size*.42:(random()+random()-1)*size*(.93+run*.65);
    const extent=ledge?size*(.64+random()*.68):size*(.11+.55*random()**1.9)*(1-.59*run);
    const depth=extent*(.43+.32*random()),height=extent*(ledge?.25+.23*random():.30+.38*random());
    const drop=run*(u-12.6)+extent*(random()-.33)*.78;
    const px=x+alongX*across-a*drop,pz=z+alongZ*across-b*drop;
    const py=surface(px,pz);
    const yaw=strike+(random()-.5)*(ledge?.52:2.43);
    const pitch=.72*dip+(random()-.5)*(ledge?.25:1.08);
    const roll=.18+.42*random(),form=Math.floor(8*random());
    const value=.37+.24*random();
    if((low&&((!ledge&&extent<.89)||i===3))||!Number.isFinite(py))continue;
    if(datum.near(px,pz).d<track.width+6.2+1.03*extent)continue;
    if(!ledge&&(py>y+.32||py<p.y-2.4))continue;
    // Reject a train crossing a ravine. Each rock is centred below
    // its own triangle, including low tier and the steepest lee side.
    if(ledge&&Math.abs(py-y)>size*.86)continue;
    rotation.set(pitch,yaw,roll,'YXZ');
    let h=py-height*(ledge?.21:.10);
    for(const [bx,by,bz] of kit[form].userData.base){
     probe.set(bx*depth,by*height,bz*extent).applyEuler(rotation);
     h=Math.min(h,surface(px+probe.x,pz+probe.z)-probe.y-.061*height);
    }
    if(h<py-.72*height)continue;
    sites.push({x:px,y:h,z:pz,width:depth,length:extent,height,yaw,roll,pitch,form,value,ledge});
   }
  }
 }
 return sites;
}

function mountRockfall(T,parent,material,kit,sites,low,tiles){
 const pose=new T.Object3D(),color=new T.Color(),cells=new Map(),batches=[];
 for(const site of sites){
  const key=Math.floor(site.x/156)+':'+Math.floor(site.z/156)+':'+site.form;
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push(site);
 }
 for(const pieces of cells.values()){
  const mesh=new T.InstancedMesh(kit[pieces[0].form],material,pieces.length);
  mesh.name='Galibier / brecciated ledge and debris train';
  pieces.forEach(({x,y,z,width,length,height,yaw,roll,pitch,value},i)=>{
   pose.position.set(x,y,z);pose.scale.set(width,height,length);
   pose.rotation.set(pitch,yaw,roll,'YXZ');pose.updateMatrix();
   mesh.setMatrixAt(i,pose.matrix);
   mesh.setColorAt(i,color.setRGB(value,.972*value,.923*value));
  });
  mesh.visible=false;mesh.receiveShadow=true;mesh.computeBoundingSphere();
  parent.add(mesh);batches.push(mesh);
 }
 shadeAlpineFirn(T,tiles,batches);
 return camera=>{
  for(const mesh of batches){
   const {center,radius}=mesh.boundingSphere;
   const d=center.distanceTo(camera.position)-radius;
   mesh.visible=d<(low?115:215);
   mesh.castShadow=!low&&d<62;
  }
 };
}

export function erectCleavage(T,parent,{track,datum,groundY,low,rockMaterial,kit,field}){
 // The service cuts share the decoded Blender solids. Their own parcels
 // follow the open roads, outside the old gallery's visibility interval.
 const material=new T.MeshStandardMaterial({map:rockMaterial.map,normalMap:rockMaterial.normalMap,
  vertexColors:true,roughness:.91,normalScale:new T.Vector2(.76,.76),envMapIntensity:.53});
 if(track.branchById?.has('alpine-kept-road'))groundY.passCleavage={kit,material};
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
 const updateDebris=field&&mountRockfall(T,parent,material,kit,
  alpineRockfallSites(T,track,datum,field.surface,kit,low),low,field.geometries);
 return camera=>{
  updateDebris?.(camera);
  const road=track.project(camera.position.x,camera.position.z);
  for(const mesh of meshes)mesh.visible=road.s<(low?770:940)||road.s>track.length-260;
 };
}
