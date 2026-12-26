// Rooted stands on the cuts and open glades of the fictional Akina route.
import {canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {forestStemIndex} from '../forest-habitat.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {shadeHarunaCanopy} from '../haruna-cedar.mjs';
import {clearHarunaPlanting} from './reserves.mjs';
import {harunaDrainageClear} from '../haruna-drainage.mjs';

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
// Regeneration follows the bench below a felled coupe. The narrow fringe
// has sasa at its damp foot and a broken edge of smaller maple leaders.
// Crossing the drainage or the edge of the forest park interrupts both.
const skirts=[
 [156,460,-1],[403,638,1],[649,837,1],[842,1166,-1],[871,1221,1],
 [1220,1529,1],[1340,1556,-1],[1552,1861,-1],[1738,1835,1],
 [2062,2229,1],[2135,2391,-1],[2312,2477,1],[2618,2807,1],
 [2857,3060,-1],[2930,3164,1],[3345,3653,-1],[3570,3798,1],[3878,4115,-1]
];

export function harunaForestSkirts(track,ground,datum,canopyPass){
 const rand=random(11949018),shoots=[];
 for(const [first,last,side] of skirts){
  for(let center=first;center<last;center+=13+rand()*20){
   const span=7+rand()*13,band=14.6+rand()*3.8;
   const seedAge=rand(),light=rand();
   for(let i=0;i<22;i++){
    const tree=i<5,phase=i*2.39996+center;
    const s=center+span*(.74*Math.cos(phase)+.57*(rand()-.5));
    const d=side*(band+.048*(s-center)+3.27*Math.sin(phase)+rand()*1.86+(tree?1:0));
    const height=tree?3.1+4.5*seedAge+2.6*rand():.72+.69*rand()+.49*light;
    const width=tree?height*(.71+.42*rand()):height*(1.28+.54*rand());
    const spread=tree?width*.58:width*.83;
    const yaw=rand()*6.283185,tint=.60*light+.40*rand();
    if(canopyPass!==tree||s<first||s>=last||!clearHarunaPlanting(s,d,spread)||!harunaDrainageClear(s,d,spread))continue;
    const [x,z,road]=anchor(track,s,d);
    const clearance=tree?Math.max(8.8,5.4+spread):3.35+spread;
    if(datum.near(x,z).d<=track.width+clearance)continue;
    const y=ground(x,z),rise=y-road;
    if(rise< -1.36||rise>(tree?6.1:4.6))continue;
    const [dx,dz]=slope(ground,x,z,tree?.84:.38),pitch=Math.hypot(dx,dz);
    if(pitch>(tree?.99:1.35))continue;
    const foot=tree?Math.min(y,ground(x+.39,z),ground(x-.39,z),ground(x,z+.39),ground(x,z-.39))-.062:y-.071;
    shoots.push({kind:tree?'maple':'bamboo',x,y:foot,z,station:s,height,width,tint,yaw,
     dx,dz,side,spread,economy:i%2===0});
   }
  }
 }
 return shoots;
}
function anchor(track,s,d){
 const p=track.sample(s);
 return [p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d,p.y];
}

// At the rail the earth fill sits up to two metres above the survey.
// Root each clump on one of its two final triangles, not on the lower DEM.
// Sample the lee of the beam, staying beyond the swept shoulder and
// leaving the service openings, drains and structure foundations clear.
export function harunaShoulderGrowth(track){
 const rim=track.root?.children.find(m=>m.userData.verge);
 if(!rim||track.circuitId!=='akina'||!track.vergeConformed)return [];
 const rows=track.root.children.filter(m=>m.userData.vergeSector).at(-1)?.userData.vergeSector.end;
 if(!rows)return [];
 const {position,vergeBand}=rim.geometry.attributes;
 const bands=position.count/(2*(rows+1));
 const sites=[],rng=random(443297);
 for(const side of [-1,1]){
  const offset=side>0?(rows+1)*bands:0;
  for(let row=0;row<rows;row++){
   const s=row*track.length/rows;
   const soil=.47*Math.sin(s*.071+side)+.29*Math.sin(s*.173-side)+.24*Math.cos(s*.023+3.8*side);
   if(soil<-.24||rng()<.16||!track.hasRail(s,side))continue;
   const meadow=s>2320&&s<2770||s>3610&&s<3990;
   const base=offset+row*bands;
   // Choose a triangle in the bank immediately beyond the concrete footing.
   let j=0;
   const edge=rim.userData.verge.foundation+.64;
   while(j+1<bands&&side*(vergeBand.getX(base+j+1)-edge)<0)j++;
   if(j+1===bands)continue;
   const start=base+j;
   const count=soil>.42?3:soil>.04?2:1;
   for(let k=0;k<count;k++){
    const v=(k+.14+.72*rng())/count;
    const u=side>0?.12+.39*rng():.49+.39*rng();
    const station=(row+v)*track.length/rows;
    if(!track.hasRail(station,side))continue;
    const forward=u+v<=1,origin=start+(forward?0:bands+1),sign=forward?1:-1;
    const a=forward?u:1-u,b=forward?v:1-v;
    const interp=field=>field(origin)*(1-a-b)+a*field(origin+sign)+b*field(origin+sign*bands);
    const x=interp(j=>position.getX(j)),y=interp(j=>position.getY(j)),z=interp(j=>position.getZ(j));
    const at=track.project(x,z),d=Math.abs(at.lateral);
    if(d<track.width+2.24||!clearHarunaPlanting(at.s,at.lateral,.78)||
       !harunaDrainageClear(at.s,at.lateral,.74))continue;
    const rootDrop=at.y-y;
    if(rootDrop<.14||rootDrop>1.36)continue;
    const grass=meadow&&rng()<(.42+.36*Math.cos(station*.156+side));
    const height=.30+.38*rng()+.47*Math.max(0,soil)+.39*rootDrop;
    const width=Math.min(d-track.width-2.03,height*(.68+.38*rng()));
    sites.push({x,y:y-.045,z,kind:grass?'grass':'bamboo',height,width,
     dx:0,dz:0,station:at.s,yaw:rng()*Math.PI*2,tint:.16+.68*rng(),economy:k%2===0});
   }
  }
 }
 return sites;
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
 for(const p of harunaForestSkirts(track,surface,datum,canopyPass)){
  if(!patches.add(p.x,p.z,canopyPass?2.44+p.height*.14:.87))continue;
  colonies.push(p);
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
 const shades=[[0x384522,0x73884c],[0x5f6737,0xd1bd90]];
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
 let camera=null,seatShoulder=null;
 function update(view){
  camera=view;
  if(seatShoulder&&track.vergeConformed){
   seatShoulder();
   seatShoulder=null;
   last.set(Infinity,Infinity,Infinity);
  }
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
  function plant(plan){
   const bins=new Map(),pose=new T.Object3D(), tint=new T.Color();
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
  }
  const plan=planHarunaBiomes(track,ground,datum);
  if(track.vergeConformed)plan.push(...harunaShoulderGrowth(track));
  else seatShoulder=()=>plant(harunaShoulderGrowth(track));
  plant(plan);
  root.userData.colonies=plan.length;
  last.set(Infinity,Infinity,Infinity);update(camera);
 })().catch(error=>console.warn('Haruna woodland biome assets unavailable',error)):Promise.resolve();
 return {update,ready,root};
}
