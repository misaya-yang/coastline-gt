// Rooted stands on the cuts and open glades of the fictional Akina route.
import {canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {forestStemIndex} from '../forest-habitat.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {shadeHarunaCanopy} from '../haruna-cedar.mjs';
import {clearHarunaPlanting} from './reserves.mjs';

const mix=(a,b,t)=>a+(b-a)*t;
const slope=(surface,x,z,m)=>[
 (surface(x+m,z)-surface(x-m,z))/(2*m),
 (surface(x,z+m)-surface(x,z-m))/(2*m)
];
const random=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

// Talus burns, sunlit meadow openings, and damp forest-edge colonies on
// the driveable fictional loop. A stand starts only where its roots can sit.
// Start, end, signed bank, habitat, typical lateral planting band, metres.
const stands=[
 [118,346,-1,'bamboo',11,23], [188,355,1,'maple',15,36],
 [407,704,1,'bamboo',10,27], [483,711,-1,'maple',15,36], [511,705,1,'maple',43,67],
 [746,910,1,'maple',14,32], [980,1175,-1,'bamboo',11,23], [1017,1255,1,'maple',13,42],
 [1322,1560,1,'maple',14,36], [1420,1592,-1,'bamboo',11,21],
 [1690,1888,-1,'bamboo',10,32], [1920,2250,-1,'maple',13,38], [1932,2070,1,'bamboo',10,23],
 [2210,2425,-1,'maple',15,44], [2382,2655,1,'grass',10,29], [2475,2714,-1,'grass',10,31], [2395,2636,1,'maple',48,76],
 [2790,3006,1,'maple',14,40], [2815,3074,-1,'bamboo',10,25], [2892,3112,-1,'maple',44,75],
 [3094,3230,-1,'maple',13,38], [3262,3477,1,'maple',22,47], [3280,3460,-1,'bamboo',10,24],
 [3480,3700,1,'bamboo',11,28], [3684,3917,-1,'grass',10,29], [3920,4116,-1,'maple',13,37],
];
function anchor(track,s,d){
 const p=track.sample(s);
 return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d,p.y];
}

export function planHarunaBiomes(track,surface,datum,stems=[],canopyPass=false){
 const rng=random(2109732),colonies=[],patches=forestStemIndex();
 for(const [x,,z] of stems)patches.add(x,z,3.65);
 for(const [first,last,side,kind,inner,outer] of stands){
  const canopy=kind==='maple',sasa=kind==='bamboo';
  if(canopy!==canopyPass)continue;
  for(let s=first;s<last;s+=canopy?13+rng()*17:5+rng()*9){
   const distance=mix(inner,outer,rng()**(canopy?1.50:2.72));
   const shelf=canopy&&inner>=40;
   const count=canopy?3:sasa?8:7;
   for(let i=0;i<count;i++){
    const station=s+(rng()+rng()-1)*(canopy?17:7);
    const along=side*(distance+(rng()+rng()-1)*(canopy?11:4.8));
    const [x,z,road]=anchor(track,station,along);
    const y=surface(x,z),[dx,dz]=slope(surface,x,z,canopy?1.1:.46),grade=Math.hypot(dx,dz);
    const rise=y-road;
    const height=canopy?mix(6.7,14.1,rng()**.71):mix(.57,1.22,rng()**.59)*(sasa?1:1.22);
    const width=canopy?height*mix(.83,1.14,rng()):height*mix(1.16,1.99,rng());
    const spread=canopy?width*.58:width*.83;
    const tint=rng(),yaw=rng()*Math.PI*2;
    if(!clearHarunaPlanting(station,along,spread)||datum.near(x,z).d<track.width+(canopy?5.4:3.35)+spread)continue;
    const exposedFlow=sasa&&side<0&&station>2815&&station<3074;
    const riseLimit=exposedFlow?6.5:shelf?47:canopy?29:sasa?14:12;
    if(grade>(canopy?1.35:sasa?1.38:1.06)||rise>riseLimit||rise<-16)continue;
    if(!canopy&&rise>6.4&&grade>.77){
     // Roots catch soil along a concave runnel. Avoid high clumps that
     // appear to grow straight out of intact rock or a convex spur.
     const hollow=(surface(x+1.9,z)+surface(x-1.9,z)+surface(x,z+1.9)+surface(x,z-1.9))*.25-y;
     if(hollow<.16)continue;
    }
    const spacing=canopy?2.85+.14*height:sasa?.69:1.05;
    if(!patches.add(x,z,spacing))continue;
    const foot=canopy?Math.min(y,surface(x+.39,z),surface(x-.39,z),surface(x,z+.39),surface(x,z-.39))-.044:y-.071;
    colonies.push({kind,x,y:foot,z,station,height,width,tint,yaw,dx,dz,side,spread,economy:i%3!==1});
   }
  }
 }
 return colonies;
}

export function decodeHarunaBiomes(T,buffer){
 const view=new DataView(buffer),parts=[];
 let offset=0;
 for(let i=0;i<2;i++){
  if(offset+4>view.byteLength)throw Error('Haruna biomes ended before all meshes');
  const size=view.getUint32(offset,true);offset+=4;
  if(size<12||offset+size>view.byteLength)throw Error('Invalid Haruna biome mesh size');
  parts.push(decodeCoastalGeometry(T,buffer.slice(offset,offset+size)));offset+=size;
 }
 if(offset!==view.byteLength)throw Error('Unexpected Haruna biome package suffix');
 return parts;
}

async function unpack(T,url){
 const response=await fetch(url,{signal:AbortSignal.timeout(16000)});
 if(!response.ok)throw Error('Haruna biomes HTTP '+response.status);
 let buffer=await response.arrayBuffer();
 const header=new Uint8Array(buffer,0,Math.min(2,buffer.byteLength));
 if(header[0]===31&&header[1]===139){
  buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 return decodeHarunaBiomes(T,buffer);
}

function colors(T,parts){
 const shades=[[0x495f2c,0x93ae62],[0x5f6737,0xd1bd90]];
 for(let i=0;i<2;i++){
  const p=parts[i].attributes.position, color=[];
  const a=new T.Color(shades[i][0]),b=new T.Color(shades[i][1]),c=new T.Color();
  for(let k=0;k<p.count;k++){
   const y=p.getY(k),r=Math.hypot(p.getX(k),p.getZ(k));
   const lit=Math.min(1,Math.max(0,.14+.55*y+.56*r+.19*Math.sin(81*p.getX(k)+37*p.getZ(k))));
   c.copy(a).lerp(b,i===1&&y>.89?Math.min(1,.57+(y-.88)*.91):lit);
   color.push(c.r,c.g,c.b);
  }
  parts[i].setAttribute('color',new T.Float32BufferAttribute(color,3));
 }
 return parts;
}

export function installHarunaBiomes(T,parent,track,ground,datum,low){
 const root=new T.Group(),sectors=[],last=new T.Vector3(Infinity,Infinity,Infinity);
 root.name='Haruna / dwarf bamboo colonies and silvergrass openings';
 parent.add(root);
 let camera=null;
 function update(view){
  camera=view;
  if(!view?.position||last.distanceToSquared(view.position)<16)return;
  last.copy(view.position);
  for(const tile of sectors){
   const {center,radius}=tile.sphere;
   const d=Math.hypot(center.x-last.x,center.z-last.z)-radius;
   tile.mesh.visible=d<tile.limit;
   if(!low&&tile.mesh.visible){
    const reduced=d>tile.transition+(tile.reduced?-5:5);
    if(reduced!==tile.reduced){
     tile.mesh.geometry=reduced?tile.far:tile.near;
     tile.reduced=reduced;
    }
   }
  }
 }
 const ready=canLoadCoastal()?(async()=>{
  const farFile=unpack(T,new URL('./biomes-low.bin.gz',import.meta.url));
  const [fine,coarse]=await Promise.all([
   low?farFile:unpack(T,new URL('./biomes-high.bin.gz',import.meta.url)),farFile
  ]);
  colors(T,fine);if(coarse!==fine)colors(T,coarse);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide});
  lightFoliage(T,material,{center:.48,spread:.75,transmission:.38});
  shadeHarunaCanopy(T,material,false,!!track.day);
  const plan=planHarunaBiomes(track,ground,datum),bins=new Map(),pose=new T.Object3D(), tint=new T.Color();
  for(const p of plan){
   if(low&&!p.economy)continue;
   const id=[Math.floor(p.x/42),Math.floor(p.z/42),p.kind].join(':');
   if(!bins.has(id))bins.set(id,[]);
   bins.get(id).push(p);
  }
  for(const sites of bins.values()){
   const grass=sites[0].kind==='grass',id=+grass;
   const mesh=new T.InstancedMesh(coarse[id],material,sites.length);
   for(const [i,p] of sites.entries()){
    pose.position.set(p.x,p.y,p.z);
    pose.rotation.set(-.13*p.dz,p.yaw,.13*p.dx,'YXZ');
    pose.scale.set(p.width,p.height,p.width);pose.updateMatrix();
    tint.setRGB(.90+.12*p.tint,.86+.17*p.tint,.79+.18*p.tint);
    mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,tint);
   }
   mesh.computeBoundingSphere();
   const sphere=mesh.boundingSphere.clone();
   if(!low){mesh.geometry=fine[id];mesh.computeBoundingSphere();sphere.union(mesh.boundingSphere);}
   mesh.boundingSphere.copy(sphere);mesh.geometry=coarse[id];
   mesh.visible=false;mesh.receiveShadow=true;
   mesh.name=grass?'Haruna Miscanthus / arching blades and branched panicles':'Haruna dwarf bamboo / rooted culms and lanceolate leaves';
   root.add(mesh);
   sectors.push({sphere,mesh,near:fine[id],far:coarse[id],reduced:true,
    transition:grass?33:24,limit:low?63:92});
  }
  root.userData.colonies=plan.length;
  last.set(Infinity,Infinity,Infinity);update(camera);
 })().catch(error=>console.warn('Haruna woodland biome assets unavailable',error)):Promise.resolve();
 return {update,ready,root};
}
