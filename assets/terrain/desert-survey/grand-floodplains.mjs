import {loadArroyoKit} from './grand-arroyos.mjs';
import {surveySurface} from './survey-surface.mjs';

// Station, side, setback, strike length, cross-slope width, relief, strike
// offset, resistant beds or floodplain, and main spillway mouths on strike.
const sites=[
 ['North Gate overflow',1004,-1,67,189,108,8.2,.38,'fan',[-.47,.25]],
 ['Juniper shadow bench',1454,-1,67,215,113,10.2,-.44,'strata',[-.23,.42]],
 ['Old Ferry running bank',1488,1,64,224,104,10.6,.24,'strata',[-.61,.16,.56]],
 ['High water terraces',1685,-1,68,232,118,10.2,.43,'strata',[-.42,.52]],
 ['Ferric apron',1718,1,55,236,99,8.6,-.37,'fan',[-.41,.35]],
 ['Middle Flat flash-wash',1978,-1,46,295,89,9.2,-.20,'wash',[-.59,.03,.51]],
 ['Split clay escarpment',1990,1,44,293,86,8.9,.18,'wash',[-.46,.23,.70]],
 ['Flat Rock outer shelf',2148,-1,79,242,132,9.5,.30,'strata',[-.31,.47]],
 ['Muddy arroyo confluence',2197,1,68,267,123,9.4,-.38,'fan',[-.60,.13,.61]],
 ['Three Sisters fan mouths',2361,-1,63,224,106,10.6,-.24,'fan',[-.67,-.08,.55]],
 ['Dry Crossing clay bench',2439,1,71,251,124,11.8,.28,'strata',[-.53,.09,.64]],
 ['Eastern shoulder colluvium',3299,1,62,205,109,8.5,.30,'strata',[-.54,.26]],
 ['Late Pan spillway',6978,-1,63,238,104,7.4,-.22,'fan',[-.56,.16,.62]],
 ['Juniper bend low wash',1597,1,36,169,65,6.3,.28,'fan',[-.42,.27]],
 ['Dry Crossing lower wash',2523,1,40,172,73,6.6,.16,'fan',[-.50,.27]],
];

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,t){const v=clamp((t-a)/(b-a));return v*v*(3-2*v);}
function rand32(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}

function frame(track,station,side,offset,angle){
 const road=track.sample(station),yaw=road.yaw+angle;
 const x=road.x+side*offset*Math.cos(road.yaw),z=road.z-side*offset*Math.sin(road.yaw);
 const alongX=Math.sin(yaw),alongZ=Math.cos(yaw);
 const outX=side*alongZ,outZ=-side*alongX;
 return {x,z,alongX,alongZ,outX,outZ,point:(u,v)=>[x+alongX*u+outX*v,z+alongZ*u+outZ*v]};
}

function section(u,v,kind,mouths,seed){
 const a=6.7*u+.86*seed,b=11.3*u-1.16*seed;
 const fold=.084*Math.sin(a)+.059*Math.sin(b)+.032*Math.cos(21*u+2*v+seed);
 const front=v+fold+.053*u;
 let wash=0,lip=0;
 for(const [i,mouth] of mouths.entries()){
  const swing=mouth+.088*Math.sin(3*v+seed+2*i)+.053*v+(.071+.031*i)*v*v;
  const reach=mix(.075,.16,1-smooth(-.51,.52,v));
  const wander=Math.abs(u-swing)/reach;
  const primary=1-smooth(.10,.83,wander);
  const upstream=smooth(-.06,.53,v);
  const tributary=(1-smooth(.05,.58,Math.abs(u-swing+(i%2?.15:-.12)*upstream)/reach))*upstream*.73;
  wash=Math.max(wash,primary,tributary);
  lip=Math.max(lip,smooth(.63,.97,wander)*(1-smooth(1.23,1.80,wander)));
 }
 const downstream=1-smooth(-.21,.32,front),rough=.040*Math.sin(b+8*v)+.028*Math.sin(23*u-17*v+seed);
 if(kind==='wash'){
  const dip=.05*Math.cos(8.5*u-.51*seed)+.026*Math.sin(17.8*u);
  const lower=smooth(-.782,-.709,front)*(.23+.053*Math.sin(4.8*u+.31*seed));
  const block=smooth(-.525,-.477,front+dip)*(.27+.067*Math.cos(5.6*u+seed));
  const upper=smooth(-.260,-.219,front-dip)*(.24+.048*Math.sin(11.6*u+seed));
  const bench=lower+block+upper;
  const floodFines=.13*smooth(-.92,-.67,front)+.13*smooth(-.56,-.28,front);
  const levee=lip*(.18+.09*downstream)*smooth(-.91,-.49,front);
  const relief=(bench+levee+rough)*(1-.91*wash);
  return [relief,wash,.24+floodFines+.39*lip,.28*wash-.16*lip];
 }
 if(kind==='fan'){
  // Stone levees along sinuous central watercourses. Successive overbank
  // lobes form longer shallower toes from a head branching under a ridge.
  const ramp=smooth(-.83,-.25,front),ridge=smooth(-.27,.34,front);
  const levee=lip*(.12+.13*downstream)*smooth(-.88,-.29,front);
  const terrace=.13*smooth(-.62,-.55,front)+.25*smooth(-.09,.05,front);
  const relief=(.37*ramp+.19*ridge+terrace+levee+rough)*(1-.71*wash);
  return [relief,wash,(.24+.60*lip)*downstream,.26*lip-.28*wash];
 }
 // Narrow and wide layers follow the same strike through each fault.
 // Three distinct sharp reaches alternate with recessed ledges.
 const aBed=smooth(-.66,-.44,front),bBed=smooth(-.36,-.25,front),cBed=smooth(-.09,.015,front),
  dBed=smooth(.20,.27,front),cap=smooth(.49,.61,front);
 const nose=(.73+.12*Math.sin(5.9*u+seed)+.095*Math.sin(13.7*u));
 const rise=.18*aBed+.21*bBed+.19*cBed+.18*dBed+.17*cap+rough;
 const contact=(aBed+.29*bBed)*(1-cBed);
 return [(rise*nose+.074*contact+.06*lip)*(1-.76*wash),wash,.28*contact+.20*downstream,-.15*contact+.28*wash];
}

function terrainTile(T,site,seed,{track,datum,ground,low,material,pigment}){
 const [label,station,side,offset,length,width,relief,angle,kind,mouths]=site;
 const local=frame(track,station,side,offset,angle),nx=low?40:88,nz=low?22:49;
 const halfL=length*.5,halfW=width*.5;
 const g=new T.BufferGeometry(),p=[],colors=[],drain=[],curve=[],index=[],heights=[];
 let maxRise=0;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const u=2*i/nx-1,v=2*j/nz-1;
  const [x,z]=local.point(u*halfL,v*halfW);
  const y=ground(x,z);
  const diversity=.74+.13*Math.cos(4.7*u+seed)+.15*Math.sin(3.9*u-2*v-1.7*seed);
  const ends=1-smooth(.60,1,Math.abs(u+.098*v*(1-u*u)));
  const edge=(1-smooth(.67,.98,Math.abs(v)))*ends;
  const shoulder=smooth(track.width+10.5,track.width+21,datum.near(x,z).d);
  const [shape,wash,gravel,crest]=section(u,v,kind,mouths,seed);
  const grade=Math.hypot(ground(x+3.2,z)-ground(x-3.2,z),ground(x,z+3.2)-ground(x,z-3.2))/6.4;
  const bank=kind==='wash'?1:1-.53*smooth(.18,.68,grade);
  const rise=relief*shape*edge*shoulder*diversity*bank-.47;
  const lift=y+rise;
  const app=smooth(.05,1.55,rise);
  const soils=pigment?.(x,z)??{r:.41,g:.244,b:.124,channel:0,deposit:0,curvature:0};
  const rust=.84+.13*Math.sin(13.6*u-8.9*v+seed)+.088*Math.sin(21*u+27*v);
  const soil=kind==='strata'?[.395,.192,.097]:[.458,.281,.151];
  const stone=kind==='strata'?[.468,.255,.138]:[.376,.206,.115];
  for(const [n,k] of ['r','g','b'].entries())colors.push(mix(soils[k],mix(soil[n],stone[n],gravel)*rust,app));
  drain.push(mix(soils.channel,wash*.74,app),mix(soils.deposit,gravel*.78+.16*wash,app));
  curve.push(mix(soils.curvature,crest,app));
  p.push(x,lift,z);heights.push(rise);
  maxRise=Math.max(maxRise,rise);
  if(i<nx&&j<nz){
   const k=i+j*(nx+1),q=k+nx+1;
   if(side>0)index.push(k,k+1,q,q,k+1,q+1);
   else index.push(k,q,k+1,k+1,q,q+1);
  }
 }
 if(maxRise<2)return;
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setAttribute('arroyos',new T.Float32BufferAttribute(drain,2));
 g.setAttribute('landformCurvature',new T.Float32BufferAttribute(curve,1));
 g.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(heights.length*2).fill(255),2,true));
 g.setIndex(index);g.computeVertexNormals();
 // The perimeter sits under the survey. In shallow fans, restore the
 // continuous native normal before the new geometry crosses the ground.
 const n=g.attributes.normal,base=new T.Vector3(),shaped=new T.Vector3();
 for(let i=0;i<heights.length;i++){
  const weight=smooth(.25,1.76,heights[i]);
  if(weight>.997)continue;
  const x=p[3*i],z=p[3*i+2];
  base.set(ground(x-1.4,z)-ground(x+1.4,z),2.8,ground(x,z-1.4)-ground(x,z+1.4)).normalize();
  shaped.fromBufferAttribute(n,i);
  base.lerp(shaped,weight).normalize();n.setXYZ(i,base.x,base.y,base.z);
 }
 g.computeBoundingBox();g.computeBoundingSphere();
 const mesh=new T.Mesh(g,material);
 mesh.name='Painted Rim / floodplain '+label;mesh.receiveShadow=true;
 function surface(u,v){
  const gx=clamp((u+1)*nx*.5,0,nx-.00001),gz=clamp((v+1)*nz*.5,0,nz-.00001);
  const i=Math.floor(gx),j=Math.floor(gz),a=gx-i,b=gz-j,k=i+j*(nx+1),d=k+nx+1;
  const ya=p[3*k+1],yb=p[3*(k+1)+1],yc=p[3*d+1],yd=p[3*(d+1)+1];
  return a+b<=1?ya+(yb-ya)*a+(yc-ya)*b:yd+(yc-yd)*(1-a)+(yb-yd)*(1-b);
 }
 return {mesh,surface,local,halfL,halfW,mouths,kind,label,seed,station,side};
}

function colony(tile,{ground,datum,track}){
 const {local,halfL,halfW,surface,kind,mouths,seed,station,side}=tile,out=[],occupied=new Set();
 const rand=rand32(1299763+seed*11131);
 const send=(u,v,rock,index)=>{
  if(Math.abs(u)>.93||v<-.9||v>.76)return;
  const [x,z]=local.point(u*halfL,v*halfW),dist=datum.near(x,z).d;
  if(dist<track.width+12.2)return;
  const identity=Math.round(x/1.15)+16384*Math.round(z/1.15);
  if(occupied.has(identity))return;
  const grade=Math.hypot((surface(u+.014,v)-surface(u-.014,v))/(halfL*.028),
   (surface(u,v+.027)-surface(u,v-.027))/(halfW*.054));
  if(grade>(rock?1.26:.82))return;
  const y=Math.max(ground(x,z),surface(u,v));
  const [_,retention,deposit]=section(u,v,kind,mouths,seed);
  const size=rock?mix(.44,index%4===0?4.3:1.88,rand()**1.41):mix(.56,kind==='wash'?2.67:2.16,rand()**1.04);
  if(rock&&dist<track.width+13+size*1.2)return;
  const kindIndex=rock?3+(rand()<.40?0:rand()>.48?1:2):retention>.39?0:deposit<.20?1:2;
  const yaw=rock?Math.atan2(local.alongX,local.alongZ)+mix(-.40,.40,rand()):rand()*Math.PI*2;
  // Bury the uphill extremity into the actual generated apron.
  const sink=rock?size*mix(.021,.18,grade/1.26):.065+.073*grade;
  occupied.add(identity);
  out.push({x,y:y-sink,z,size,kind:kindIndex,yaw,squash:mix(.61,.98,rand()),tint:mix(.65,1.02,rand())});
 };
 // Desert shrubs grow in bands beside branching runoff and beneath the
 // lee of terrace lips. Gravel stays concentrated around a few scarps.
 for(const [i,mouth] of mouths.entries())for(const direction of [-1,1]){
  for(let k=0;k<13;k++){
   const v=mix(-.79,.65,rand()),well=mouth+.088*Math.sin(3*v+seed+2*i)+.053*v+(.071+.031*i)*v*v;
   const reach=mix(.075,.16,1-smooth(-.51,.52,v));
   const u=well+direction*reach*mix(.73,1.78,rand());
   send(u,v,k%5===0,k);
   for(let j=0;j<2+Number(k%3===0);j++)send(u+mix(-.037,.042,rand()),v+mix(-.052,.060,rand()),false,j);
  }
 }
 for(let j=0;j<48;j++){
  const u=mix(-.92,.92,rand()),v=mix(-.68,.65,rand());
  send(u,v,true,j);
  if(j%3!==0)send(u+mix(-.04,.04,rand()),v-.12,false,j);
 }
 if(kind==='wash')for(let j=0;j<20;j++){
  const u=mix(-.89,.82,j/19)+mix(-.032,.032,rand()),v=mix(-.69,-.29,rand());
  for(let k=0;k<6;k++)send(u+mix(-.048,.048,rand()),v+mix(-.073,.073,rand()),k===0,j);
 }
 // Deposition at the toe supports the largest clumps of saltbush and
 // rabbitbrush. The offsets follow navigable survey metres through the
 // bend, rather than leaving all the dense colonies on the far skyline.
 if(kind==='wash')for(let i=0;i<14;i++){
  const q=track.sample(station+mix(-.58,.64,i/13)*halfL);
  for(let k=0;k<5;k++){
   const d=track.width+mix(15,28,rand()),scatter=mix(-4.4,4.4,rand());
   const x=q.x+side*d*Math.cos(q.yaw)+scatter*Math.sin(q.yaw);
   const z=q.z-side*d*Math.sin(q.yaw)+scatter*Math.cos(q.yaw);
   const u=((x-local.x)*local.alongX+(z-local.z)*local.alongZ)/halfL;
   const v=((x-local.x)*local.outX+(z-local.z)*local.outZ)/halfW;
   send(u,v,false,k);
  }
 }
 return out;
}

function addColony(T,group,tile,plants,tiers,{low,wet},materials){
 const {x,z}=tile.local;
 const centre=tile.surface(0,0),lod=new T.LOD(),transform=new T.Object3D(),tint=new T.Color();
 lod.position.set(x,centre,z);lod.name='Painted Rim / communities '+tile.label;
 const distances=low?[0,101,246]:[0,70,144,298];
 for(const [i,shapes] of tiers.entries()){
  const layer=new T.Group(),distance=i+Number(low);
  for(let kind=0;kind<6;kind++){
   const bankPlants=tile.kind==='wash'&&kind<3&&distance===1;
   const chosen=plants.filter((o,j)=>o.kind===kind&&(distance===0||bankPlants&&o.size>.79||
    o.size>(kind>=3?.57:.63)&&j%(distance+1)!==0||o.size>1.41));
   if(!chosen.length)continue;
   const chosenTier=bankPlants&&low?tiers.at(-1):shapes;
   const m=new T.InstancedMesh(chosenTier[kind*2+(tile.seed+kind)%2],materials[Number(kind>=3)],chosen.length);
   m.name='Painted Rim / rooted forms '+tile.label;m.receiveShadow=true;
   m.castShadow=!low&&i===0&&[0,2,3].includes(kind)&&chosen.some(o=>o.size>1.7);
   for(const [j,p] of chosen.entries()){
    transform.position.set(p.x-x,p.y-centre,p.z-z);transform.rotation.set(0,p.yaw,0);
    transform.scale.set(p.size,p.size*p.squash,p.size);transform.updateMatrix();
    const shade=p.tint*(wet?.86:1);
    m.setMatrixAt(j,transform.matrix);m.setColorAt(j,tint.setRGB(shade,shade,shade));
   }
   m.computeBoundingSphere();layer.add(m);
  }
  lod.addLevel(layer,distances[i],i?.10:0);
 }
 lod.addLevel(new T.Group(),distances.at(-1),.09);group.add(lod);
}

function embedCaprock(T,group,tile,{scans,scanMaterials,datum,track,ground,low}){
 if(!scans||!scanMaterials||tile.kind==='fan')return;
 const {local,halfL,halfW,surface,kind,seed,station,side}=tile;
 const rand=rand32(seed*153153+857);
 const uv=(x,z)=>[((x-local.x)*local.alongX+(z-local.z)*local.alongZ)/halfL,
  ((x-local.x)*local.outX+(z-local.z)*local.outZ)/halfW];
 const starts=kind==='wash'?[[-33,24,6.8],[-14,27,9.2],[.5,31,8.1],[20,36,7.0]].map(([s,d,size])=>{
  const point=track.sample(station+s),x=point.x+side*d*Math.cos(point.yaw),z=point.z-side*d*Math.sin(point.yaw);
  return [...uv(x,z),size];
 }):[[-.34,-.41,6.1],[.22,-.35,7.6]];
 const blocks=[[],[]];
 for(const [k,[u,v,size]] of starts.entries()){
  if(low&&k===3)continue;
  const [x,z]=local.point(u*halfL,v*halfW),height=Math.max(ground(x,z),surface(u,v));
  if(datum.near(x,z).d<track.width+11+size*.72)continue;
  const which=(seed+k)%2,position=scans[which].boundingBox;
  const flatten=which===0?.68:.52,rise=position.max.y*size*flatten;
  const span=.27*size/halfL;
  const pitch=(surface(u+span,v)-surface(u-span,v))/(.54*size);
  const lean=clamp(pitch*.74,-.23,.23);
  const yaw=Math.atan2(-local.alongZ,local.alongX)+mix(-.23,.24,rand());
  const steepFoot=kind==='wash'&&side<0;
  const embed=mix(.43,.59,rand())+(steepFoot?.15:.02);
  blocks[which].push({x,y:height-rise*embed,z,size,depth:steepFoot?.71:.89,flatten,lean,yaw,tint:mix(.91,1.04,rand())});
 }
 const transform=new T.Object3D(),tone=new T.Color();
 for(const [which,items] of blocks.entries()){
  if(!items.length)continue;
  const slab=new T.InstancedMesh(scans[which],scanMaterials[which],items.length);
  slab.name='Painted Rim / flooded caprock '+tile.label;slab.receiveShadow=true;
  for(const [i,item] of items.entries()){
   transform.position.set(item.x,item.y,item.z);
   transform.rotation.set(0,item.yaw,item.lean,'YXZ');
   transform.scale.set(item.size,item.size*item.flatten,item.size*item.depth);
   transform.updateMatrix();slab.setMatrixAt(i,transform.matrix);
   slab.setColorAt(i,tone.setRGB(item.tint,item.tint*.97,item.tint*.91));
  }
  slab.computeBoundingSphere();group.add(slab);
 }
}

export async function installGrandFloodplains(T,group,env){
 if(env.track.layout!=='grand'||!env.rockMaterial)return;
 const tiers=await loadArroyoKit(T,env.low),pigment=surveySurface(group);
 const scans=env.resources?.map(({geometry})=>{
  const g=geometry.clone(),rgb=new Uint8Array(g.attributes.position.count*3).fill(255);
  g.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
  return g;
 });
 const setup={...env,material:env.rockMaterial,pigment,scans};
 const watershed=new T.Group();watershed.name='Painted Rim / continuous floodplain reaches';
 const coverage=new Map(),binSize=144;
 const bin=(x,z)=>x+8192*z;
 const materials=[
  new T.MeshStandardMaterial({name:'Painted Rim / near-floor shrubs',vertexColors:true,
   color:new T.Color(.60,.73,.50),roughness:.97,envMapIntensity:.43}),
  new T.MeshStandardMaterial({name:'Painted Rim / wash fragments',vertexColors:true,
   color:new T.Color(.73,.58,.46),roughness:env.wet?.87:.97,envMapIntensity:.41})
 ];
 const juniper=group.userData.topographicalSurvey?.juniper;
 for(const [i,site] of sites.entries()){
  const patch=terrainTile(T,site,i+3,setup);
  if(!patch)continue;
  if(juniper&&site[1]>=1410&&site[1]<=2380){
   // Keep the established plant colonies where the survey now provides the
   // continuous terrain, leaving no second slab to cover the new cuts.
   patch.mesh.geometry.dispose();
   patch.surface=(u,v)=>env.ground(...patch.local.point(u*patch.halfL,v*patch.halfW));
   addColony(T,watershed,patch,colony(patch,setup),tiers,env,materials);
   continue;
  }
  const {min,max}=patch.mesh.geometry.boundingBox;
  for(let z=Math.floor(min.z/binSize);z<=Math.floor(max.z/binSize);z++){
   for(let x=Math.floor(min.x/binSize);x<=Math.floor(max.x/binSize);x++){
    const key=bin(x,z);
    if(!coverage.has(key))coverage.set(key,[]);
    coverage.get(key).push(patch);
   }
  }
  watershed.add(patch.mesh);
  embedCaprock(T,watershed,patch,setup);
  addColony(T,watershed,patch,colony(patch,setup),tiers,env,materials);
 }
 group.add(watershed);
 return (x,z)=>{
  let y=env.ground(x,z);
  const patches=coverage.get(bin(Math.floor(x/binSize),Math.floor(z/binSize)));
  if(!patches)return y;
  for(const {local,halfL,halfW,surface} of patches){
   const dx=x-local.x,dz=z-local.z;
   const u=(dx*local.alongX+dz*local.alongZ)/halfL;
   const v=(dx*local.outX+dz*local.outZ)/halfW;
   if(Math.abs(u)<1&&Math.abs(v)<1)y=Math.max(y,surface(u,v));
  }
  return y;
 };
}
