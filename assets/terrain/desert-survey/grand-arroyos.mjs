import {vehicleStream} from '../../cars/geometry-stream.mjs';
import {surveySurface} from './survey-surface.mjs';

// The existing Chalk-cut and Dry Creek shoulders own their reaches.
const zones=[
 [399,711,'slope'],[884,1598,'rim'],[1735,2232,'flat'],[3102,3590,'wash'],
 [4045,4490,'rim'],[5518,5925,'wash'],[6825,7167,'slope'],[7285,7771,'flat']
];
// Mapped shoulders where the broad survey has little near-field relief.
// In the clay cuts a steep head enters a spreading gravel fan. On the high
// benches the same process leaves a low, discontinuous caliche bank.
const cuts=[
 [475,1,42,27,10,3.2],[597,-1,38,26,8,2.2],
 [1040,1,41,31,11,3.5],[1226,-1,58,43,13,4.4],[1511,1,49,35,10,3.6],
 [1948,-1,31,27,11,2.4],[1987,1,38,32,14,2.68],[2076,1,47,42,13,2.6],
 [3325,1,36,29,11,3.5],[3358,-1,41,32,10,3.2],[3482,1,55,43,13,4.1],
 [4230,-1,43,32,11,3.6],[4323,1,52,35,12,4.6],[4426,-1,47,30,10,3.3],
 [5633,1,38,30,11,3.8],[5664,-1,54,41,13,4.2],[5804,1,47,35,10,3.3],
 [6930,-1,42,31,12,3.3],[7041,1,49,38,12,2.9],
 [7482,-1,39,34,13,3.3],[7508,1,48,35,13,3.1],[7612,-1,51,38,13,3.5],
];
// Detached fragments below the continuous caliche shelves and dip slopes.
const remnants=[
 [1986,1,42,5.8,.79,3],[2014,1,60,5.9,.72,5],[2050,1,69,6.4,.81,3],
 [2024,-1,37,5.2,.72,5],[2082,-1,56,6.3,.71,4],
 [7466,-1,25,2.2,.51,4],[7497,-1,42,3.1,.69,3],[7532,-1,52,4.0,.76,3],
 [7503,1,33,2.7,.54,4],[7543,1,43,3.5,.61,5],[7580,1,66,4.4,.73,3]
];
// Sparse settlement at gravel fan margins. The saline channels and
// exposed bedrock between clusters stay open.
const returnHabitat=[
 [6869,1,25,2,'flat'],[6938,1,27,4,'wash'],[6972,-1,23,3,'flat'],
 [7021,1,23,4,'wash'],[7040,-1,23,4,'flat'],[7052,1,36,3,'wash'],
 [7108,1,31,4,'wash'],[7172,-1,26,3,'flat'],[7232,1,24,3,'flat'],
 [7296,-1,25,3,'flat'],[7362,1,23,4,'wash'],[7414,-1,28,2,'flat'],
 [7518,1,26,3,'wash'],[7552,-1,22,2,'flat'],
];
// Plants settle in sheltered gravel pockets between the new Ferry Creek
// toe faces. The middle of the dry channel and the salt flat stay bare.
const ferryHabitat=[
 [1407,1,25,3],[1501,1,27,3],[1604,1,29,4],[1654,-1,35,3],
 [1756,1,25,4],[1791,-1,31,3],[1847,1,33,4],[1896,-1,29,4],
 [1958,1,28,3],[1993,-1,31,3],[2048,1,26,3],[2332,-1,35,2],
];
const roles=['rabbitbrush','ephedra','saltbush','sandstone','shale','caliche','arroyo'];
const sources=[new URL('./arroyo-kit.bin.gz',import.meta.url),new URL('./arroyo-kit-low.bin.gz',import.meta.url)];
const cache=new WeakMap(),cells=134;
const fit=(n,min,max)=>Math.max(min,Math.min(max,n));
const mix=(a,b,t)=>a+(b-a)*t;
function randomSource(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export function decodeArroyoKit(T,source){
 const data=new DataView(source.buffer,source.byteOffset,source.byteLength);
 if(data.byteLength<5||data.getUint32(0)!==0x52414b31||![2,3].includes(data.getUint8(4)))
  throw Error('Invalid arroyo kit header');
 const levels=data.getUint8(4),tiers=[];
 let at=5;
 for(let level=0;level<levels;level++){
  const items=[];
  for(const role of roles)for(let variant=0;variant<2;variant++){
   if(at+4>data.byteLength)throw Error('Truncated arroyo mesh header');
   const count=data.getUint16(at,true),size=data.getUint16(at+2,true);
   at+=4;
   if(count<3||size<3||size%3||at+count*12+size*2>data.byteLength)throw Error('Invalid arroyo mesh bounds');
   const positions=new Float32Array(count*3),normals=new Int8Array(count*3),colors=new Uint8Array(count*3);
   for(let j=0;j<count;j++,at+=12)for(let axis=0;axis<3;axis++){
    positions[j*3+axis]=data.getInt16(at+2*axis,true)*.0001;
    normals[j*3+axis]=data.getInt8(at+6+axis);
    colors[j*3+axis]=data.getUint8(at+9+axis);
   }
   const indices=new Uint16Array(size);
   for(let i=0;i<size;i++,at+=2){
    indices[i]=data.getUint16(at,true);
    if(indices[i]>=count)throw Error('Invalid arroyo vertex index');
   }
   const g=new T.BufferGeometry();
   g.name='Red Mesa / '+role+' '+(variant+1);
   g.setAttribute('position',new T.BufferAttribute(positions,3));
   g.setAttribute('normal',new T.BufferAttribute(normals,3,true));
   g.setAttribute('color',new T.BufferAttribute(colors,3,true));
   g.setIndex(new T.BufferAttribute(indices,1));
   g.computeBoundingBox();g.computeBoundingSphere();
   items.push(g);
  }
  tiers.push(items);
 }
 if(at!==data.byteLength)throw Error('Unexpected trailing arroyo bytes');
 return tiers;
}

export function loadArroyoKit(T,low){
 let entry=cache.get(T);
 if(!entry){entry=[];cache.set(T,entry);}
 const i=Number(low);
 return entry[i]??=vehicleStream(sources[i],2100000).then(data=>decodeArroyoKit(T,data))
  .catch(e=>{delete entry[i];throw e;});
}

function station(track,s,offset){
 const p=track.sample(s);
 return {x:p.x+Math.cos(p.yaw)*offset,z:p.z-Math.sin(p.yaw)*offset};
}

function inspect(ground,x,z,r){
 const y=ground(x,z),a=ground(x-r,z),b=ground(x+r,z),c=ground(x,z-r),d=ground(x,z+r);
 const dx=(b-a)/(r*2),dz=(d-c)/(r*2);
 return {y,dx,dz,grade:Math.hypot(dx,dz),hollow:((a+b+c+d)*.25-y)/r};
}

function walkFan(ground,datum,track,head,flow,width,initial){
 const points=[];
 let {x,z}=head;
 let direction=initial;
 for(let i=0;i<=7;i++){
  const m=inspect(ground,x,z,4.2);
  if(!initial&&(m.grade<.07||m.grade>1.10))return;
  const fall=m.grade>.07?Math.atan2(-m.dx,-m.dz):direction;
  if(direction===undefined)direction=fall;
  const change=Math.atan2(Math.sin(fall-direction),Math.cos(fall-direction));
  // Hold a monotone section when a tiny notch disagrees with the larger
  // slope. This bounds the radius of each bend above its full belt width.
  const turn=fit(change,-.21,.21)*(initial==null?1:.33);
  direction+=turn;
  const dx=Math.sin(direction),dz=Math.cos(direction);
  const widthAt=width*mix(.43,1.12,i/7);
  if(datum.near(x,z).d<track.width+6.9+widthAt)return;
  points.push({x,z,dx,dz,width:widthAt});
  x+=dx*flow/7;z+=dz*flow/7;
 }
 return points;
}

export function grandArroyoSites({track,ground,datum,returnGround,juniper=false,claron,piedmont,low=false}){
 const tiles=new Map(),occupied=new Set();
 if(track.layout!=='grand')return tiles;
 const rng=randomSource(957185);
 function tileAt(x,z,s){
  const a=Math.floor(x/cells),b=Math.floor(z/cells),key=a+':'+b;
  if(!tiles.has(key)){
   const tileX=(a+.5)*cells,tileZ=(b+.5)*cells;
   tiles.set(key,{x:tileX,y:ground(tileX,tileZ),z:tileZ,objects:[],fans:[],stations:new Set()});
  }
  const tile=tiles.get(key);tile.stations.add(Math.round(s));
  return tile;
 }
 function plant(x,z,s,community,weathered,floor=ground){
  const m=inspect(floor,x,z,2.2),margin=datum.near(x,z).d-track.width;
  if(margin<6.1||margin>123||m.grade>1.08)return;
  const key=Math.round(x/2.1)+65536*Math.round(z/2.1);
  if(occupied.has(key))return;
  occupied.add(key);
  const cool=fit(.46+.74*m.hollow-.29*m.grade,0,1);
  const shape=community==='flat'?(rng()>.20?2:1):community==='wash'?(rng()<cool?0:1):
   (rng()<cool?0:(rng()<.67?1:2));
  const width=mix(.46,weathered?1.71:2.12,rng()**1.30);
  tileAt(x,z,s).objects.push({x,z,y:m.y-.085-m.grade*.080,size:width,sy:mix(.89,1.18,rng()),bearing:rng()*6.2832,
   role:shape*2+Math.floor(rng()*2),tint:mix(.72,1.04,rng()),s});
 }
 function block(x,z,s,community,big,scale=1){
  const m=inspect(ground,x,z,2.1);
  const size=(big?mix(2.1,5.85,rng()**1.5):mix(.32,1.79,rng()**1.48))*scale;
  if(m.grade>1.32||datum.near(x,z).d<track.width+6.7+size*.9)return;
  const type=community==='flat'?(rng()<.54?5:4):community==='rim'?(rng()<.67?3:4):4;
  const angle=Math.atan2(m.dx,m.dz)+1.57+(rng()-.5)*1.40;
  const min=Math.min(m.y,ground(x+Math.cos(angle)*size*.33,z-Math.sin(angle)*size*.33),
   ground(x-Math.cos(angle)*size*.33,z+Math.sin(angle)*size*.33));
  if(m.y-min>size*.43)return;
  tileAt(x,z,s).objects.push({x,z,y:min+size*.12,size,sy:mix(.67,1.07,rng()),bearing:angle,
   role:type*2+Math.floor(2*rng()),tint:mix(.74,1.05,rng()),s});
 }
 for(const [start,end,community] of zones)for(const side of [-1,1]){
  let n=0;
  for(let s=start+8;s<end-8;s+=mix(22,44,rng())){
   const width=track.width+mix(11,community==='flat'?49:67,rng()**1.5);
   const base=station(track,s,side*width);
   const yard=inspect(ground,base.x,base.z,3.9);
   const till=community==='rim'?.51:.70;
   if(yard.grade<.98&&rng()<till+.37*yard.hollow){
    const stretch=mix(5.7,13,rng()),count=community==='flat'?5:8;
    for(let j=0;j<count;j++){
     const radial=rng()*stretch,angle=j*2.399963+rng()*.35;
     const x=base.x+Math.cos(angle)*radial,z=base.z+Math.sin(angle)*radial;
     plant(x,z,s,community,community==='flat');
    }
   }
   if(n++%2===0){
    const next=station(track,s+9,side*(width+7+rng()*14));
    block(next.x,next.z,s,community,community==='rim'&&rng()<.44);
   }
   if(n%3===0){
    const inlet=station(track,s+18,side*(width+21+rng()*14));
    const path=walkFan(ground,datum,track,inlet,mix(24,43,rng()),mix(4.0,8.7,rng()));
    if(!path)continue;
    const toe=path.at(-1),scale=mix(1.3,community==='rim'?4.5:2.73,rng());
    tileAt(inlet.x,inlet.z,s).fans.push({path,role:12+Math.floor(rng()*2),scale,s});
    for(let j=0;j<7;j++){
     const p=path[j];
     const spread=(rng()-.5)*p.width*1.42;
     block(p.x+p.dz*spread,p.z-p.dx*spread,s,community,j<2&&rng()<.73);
     if(j>3)plant(p.x-p.dz*p.width*.82,p.z+p.dx*p.width*.82,s,community,true);
    }
    if(rng()>.42)block(toe.x+toe.dz*1.4,toe.z-toe.dx*1.4,s,community,false);
   }
  }
 }
 // The long calibrated reaches receive sectional, multi-scale spillways
 // beyond the smaller self-seeded bank networks.
 for(const [s,side,offset,length,width,scale] of cuts){
  const head=station(track,s,side*(offset+track.width));
  const inward=station(track,s+length*.86,side*(offset*.69+track.width));
  const bearing=Math.atan2(inward.x-head.x,inward.z-head.z);
  const path=walkFan(ground,datum,track,head,length,width,bearing);
  if(!path)continue;
  const community=offset<43?'flat':'rim';
  tileAt(head.x,head.z,s).fans.push({path,role:12+Math.floor(rng()*2),scale,s});
  for(const [i,p] of path.entries()){
   for(const flank of [-1,1]){
    const verge=p.width*flank*mix(.34,.79,rng());
    const green=p.width*flank*mix(.64,1.36,rng());
    block(p.x+p.dz*verge,p.z-p.dx*verge,s,community,i<4&&rng()>.37,1.05);
    if(i>1)plant(p.x+p.dz*green,p.z-p.dx*green,s,community,true);
   }
  }
 }
 for(const [s,side,offset,size,sy,type] of remnants){
  const {x,z}=station(track,s,side*offset);
  const hit=datum.near(x,z);
  if(hit.d<track.width+size*.68+6.7)continue;
  const groundAt=inspect(ground,x,z,size*.30);
  const bearing=Math.atan2(groundAt.dx,groundAt.dz)+1.47+(rng()-.5)*.36;
  const support=Math.min(groundAt.y,
   ground(x+Math.cos(bearing)*size*.31,z-Math.sin(bearing)*size*.31),
   ground(x-Math.cos(bearing)*size*.31,z+Math.sin(bearing)*size*.31));
  const tile=tileAt(x,z,s);
  tile.objects.push({x,z,s,y:support-size*.026,sy,size,bearing,role:type*2+Math.floor(rng()*2),tint:mix(.82,.93,rng())});
  for(let shard=0;shard<8;shard++){
   const u=(rng()-.5)*size*1.15,v=size*mix(.27,.71,rng())*side;
   block(x+u*Math.cos(bearing)+v*Math.sin(bearing),z-u*Math.sin(bearing)+v*Math.cos(bearing),
    s,type===5?'flat':'rim',shard<2,1.20);
  }
 }
 for(const [s,side,offset,count,community] of returnGround?returnHabitat:[]){
  const floor=(x,z)=>returnGround(x,z,s);
  for(let i=0;i<count;i++){
   const position=station(track,s+(rng()-.5)*19,side*(offset+(rng()-.5)*9));
   plant(position.x,position.z,s,community,true,floor);
  }
 }
 for(const [s,side,offset,count] of juniper?ferryHabitat:[]){
  for(let i=0;i<count;i++){
   const position=station(track,s+(rng()-.5)*19,side*(offset+(rng()-.5)*8));
   plant(position.x,position.z,s,'wash',true);
  }
 }
 // Root the old dry-wash species on pockets in the new fan triangles.
 // Sample the baked surface itself: the parent DEM is now underground
 // and a separate height lookup would lose the overhanging lips.
 if(claron)claron.traverse(mesh=>{
  if(!mesh.isMesh||mesh.userData.debris)return;
  const {position:p,normal, chalkBeds:field}=mesh.geometry.attributes;
  const [begin,end]=mesh.userData.range;
  const attempts=low?96:142;
  for(let k=0;k<attempts;k++){
   const i=Math.floor(rng()*p.count);
   if(field.getW(i)<.4||field.getX(i)>.43||normal.getY(i)<.82)continue;
   const x=p.getX(i),z=p.getZ(i),y=p.getY(i),key=Math.round(x/2.1)+65536*Math.round(z/2.1);
   if(occupied.has(key)||y<ground(x,z)+.28)continue;
   const s=mix(begin,end,i/p.count),water=field.getY(i);
   const gully=fit(.8*water+.27*field.getZ(i),0,1);
   if(rng()>.32+gully)continue;
   occupied.add(key);
   const role=(rng()<gully?0:rng()<.57?2:4)+Number(rng()<.5);
   const size=mix(.58,1.79,rng()**1.3)*(1+.54*gully);
   tileAt(x,z,s).objects.push({x,z,y:y-.12,size,sy:mix(.85,1.16,rng()),bearing:rng()*6.2832,
    role,tint:mix(.69,.99,rng()),s});
  }
 });
 // Select a few sheltered pockets on each new gravel fan. Seed on the
 // actual bed vertices and reject clasts or exposed, dry shoulders. The
 // existing tile / plant LOD owns all instances, including on low quality.
 for(const mesh of piedmont?.children??[]){
  const {position,normal,chalkBeds}=mesh.geometry.attributes;
  if(!chalkBeds)continue;
  const s=mesh.userData.station;
  const rand=randomSource(347571+s*71);
  const colony=rand()<.38?1:3;
  for(let i=0;i<colony;i++){
   let best=-1,retention=.23;
   for(let k=0;k<35;k++){
    const j=Math.floor(rand()*position.count);
    if(chalkBeds.getX(j)>.43||chalkBeds.getW(j)<.18||normal.getY(j)<.84)continue;
    const score=chalkBeds.getY(j)-.21*chalkBeds.getZ(j)+.17*rand();
    if(score>retention){retention=score;best=j;}
   }
   if(best<0)continue;
   const a=position.getX(best),b=position.getZ(best);
   if(datum.near(a,b).d>26)continue;
   for(let j=Math.max(0,best-68);j<Math.min(position.count,best+68);j++){
    if(chalkBeds.getX(j)>.42||chalkBeds.getW(j)<.056||normal.getY(j)<.78)continue;
    const x=position.getX(j),y=position.getY(j),z=position.getZ(j);
    if((x-a)**2+(z-b)**2>18||rand()>(low?.14:.28))continue;
    const cell=Math.round(x/2.1)+65536*Math.round(z/2.1);
    if(occupied.has(cell))continue;
    occupied.add(cell);
    const role=(rand()<.61?0:4)+Number(rand()<.5);
    tileAt(x,z,s).objects.push({x,y:y-.071,z,s,role,sy:mix(.73,1.06,rand()),
     size:mix(.62,1.69,rand()),tint:mix(.64,.92,rand()),bearing:rand()*Math.PI*2});
   }
  }
 }
 return tiles;
}

function paintedFans(T,entries,geometries,env,material){
 const positions=[],colors=[],indices=[],curve=[],runoff=[],bankWeights=[];
 const {ground,datum,track,groundPigment,wet}=env;
 for(const entry of entries){
  const geo=geometries[entry.role],{position:p,color:c}=geo.attributes;
  const offset=positions.length/3,surface=[];
  let near=Infinity;
  for(let i=0;i<p.count;i++){
   const distance=p.getZ(i)*7,start=Math.min(6,Math.floor(distance)),u=distance-start;
   const a=entry.path[start],b=entry.path[start+1];
   const width=mix(a.width,b.width,u),cross=p.getX(i)*width;
   const x=mix(a.x,b.x,u)+mix(a.dz,b.dz,u)*cross;
   const z=mix(a.z,b.z,u)-mix(a.dx,b.dx,u)*cross;
   near=Math.min(near,datum.near(x,z).d);
   surface.push(x,ground(x,z)+p.getY(i)*entry.scale-.27,z);
  }
  if(near<track.width+5.8)continue;
  positions.push(...surface);
  for(let i=0;i<c.count;i++){
   const x=surface[i*3],z=surface[i*3+2],lift=p.getY(i)*entry.scale-.27;
   const blend=fit((lift-.045)/.95,0,1);
   const bed=groundPigment?.(x,z)??{r:.39,g:.23,b:.13,channel:0,deposit:0,curvature:0};
   // At the buried seams the native slope supplies both colour and normal.
   // Toward the cut, the Blender-shaped sediment keeps local damp fines.
   const wash=1-.40*(c.getX(i)-.46);
   const damp=wet&&!groundPigment?mix(.68,.88,c.getY(i)) : 1;
   colors.push(bed.r*mix(1,.91*wash,blend)*damp,bed.g*mix(1,.87*wash,blend)*damp,
    bed.b*mix(1,.86*wash,blend)*damp);
   runoff.push(mix(bed.channel,fit((.56-c.getX(i))*4,0,1)*.72,blend),
    mix(bed.deposit,fit((c.getY(i)-.31)*3,0,1)*.83,blend));
   curve.push(mix(bed.curvature,.20*(.52-c.getX(i)),blend));
   bankWeights.push(blend);
  }
  // Blender's template X points right of its local flow. The world-space
  // transverse axis is chosen above to preserve that winding.
  for(const i of geo.index.array)indices.push(offset+i);
 }
 if(!indices.length)return null;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.setAttribute('arroyos',new T.Float32BufferAttribute(runoff,2));
 geo.setAttribute('landformCurvature',new T.Float32BufferAttribute(curve,1));
 geo.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(curve.length*2).fill(255),2,true));
 geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
 const {normal}=geo.attributes;
 const peak=new T.Vector3(),floor=new T.Vector3();
 for(let i=0;i<normal.count;i++){
  if(bankWeights[i]>.98)continue;
  const x=positions[3*i],z=positions[3*i+2],span=.58;
  floor.set((ground(x-span,z)-ground(x+span,z))/(2*span),1,
   (ground(x,z-span)-ground(x,z+span))/(2*span)).normalize();
  peak.fromBufferAttribute(normal,i);
  floor.lerp(peak,bankWeights[i]).normalize();
  normal.setXYZ(i,floor.x,floor.y,floor.z);
 }
 const mesh=new T.Mesh(geo,material);
 mesh.name='Painted Rim / joined arroyo banks';
 mesh.receiveShadow=true;
 return mesh;
}

function mountTile(T,details,geometries,tile,env,materials,index){
 const output=new T.Group(),tmp=new T.Object3D(),hue=new T.Color();
 const {wet,low}=env;
 const detail=details===0,variation=tile.x+tile.z>0?1:0;
 for(let role=0;role<12;role+=detail?1:2){
  const rock=role>=6;
  const objects=tile.objects.filter(o=>(detail?o.role===role:(o.role&~1)===role)&&
   (detail||details===1&&(o.size>(rock?.52:.58))||o.size>(rock?1.30:.87)));
  if(!objects.length)continue;
  const mesh=new T.InstancedMesh(geometries[detail?role:role+variation],materials[+rock],objects.length);
  mesh.name='Painted Rim / '+roles[role>>1]+' '+(role%2+1);
  mesh.receiveShadow=true;
  mesh.castShadow=detail&&!low&&(rock||objects.some(o=>o.size>1.61));
  for(const [i,o] of objects.entries()){
   tmp.position.set(o.x,o.y,o.z);
   tmp.rotation.set(0,o.bearing,0);
   tmp.scale.set(o.size,o.size*o.sy,o.size);
   tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
   const brightness=o.tint*(wet?.89:1);
   hue.setRGB(brightness,brightness,brightness);
   mesh.setColorAt(i,hue);
  }
  mesh.computeBoundingBox();mesh.computeBoundingSphere();
  output.add(mesh);
 }
 const bank=paintedFans(T,tile.fans,geometries,env,materials[2]);
 if(bank)output.add(bank);
 // LODs measure camera range from each small tile, while transforms stay in
 // global survey metre coordinates for all culling and reflection passes.
 output.position.set(-tile.x,-tile.y,-tile.z);
 output.name='Painted Rim / habitat detail '+index;
 return output;
}

export async function installGrandArroyos(T,group,env){
 if(env.track.layout!=='grand')return;
 const [tiers,returnGround,sections,piedmont]=await Promise.all([loadArroyoKit(T,env.low),env.returnBeds,env.chalk,env.piedmont]);
 const groundPigment=env.rockMaterial?surveySurface(group):null;
 const mountedEnv={...env,groundPigment};
 const materials=[
  new T.MeshStandardMaterial({name:'Painted Rim / arid shrubs',vertexColors:true,
   color:new T.Color(.69,.67,.55),roughness:.96,envMapIntensity:.54}),
  new T.MeshStandardMaterial({name:'Painted Rim / exposed bedding',vertexColors:true,
   color:new T.Color(.78,.67,.56),roughness:env.wet?.82:.93,envMapIntensity:.44}),
  groundPigment?env.rockMaterial:new T.MeshStandardMaterial({name:'Painted Rim / depositional fines',vertexColors:true,
   roughness:env.wet?.88:1,envMapIntensity:.38})
 ];
 const claron=sections?.getObjectByName('Painted Rim / Claron contacts');
 const cells=grandArroyoSites({...env,returnGround,claron,piedmont,juniper:!!group.userData.topographicalSurvey?.juniper});
 const basin=new T.Group();basin.name='Painted Rim / surveyed dry washes';
 for(const [key,tile] of cells){
  const levels=new T.LOD();levels.name='Painted Rim arroyo region '+key;
  levels.position.set(tile.x,tile.y,tile.z);
  const distances=env.low?[0,116,218]:[0,96,192,316];
  for(const [i,geometry] of tiers.entries()){
   const group=mountTile(T,i+Number(env.low),geometry,tile,mountedEnv,materials,i);
   levels.addLevel(group,distances[i],i?.10:0);
  }
  levels.addLevel(new T.Group(),distances.at(-1),.053);
  basin.add(levels);
 }
 group.add(basin);
}
