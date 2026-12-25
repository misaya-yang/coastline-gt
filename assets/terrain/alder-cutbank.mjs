import {alderReachRelief} from './alder-reaches.mjs';
import {alderWatershedGrade} from './alder-watershed.mjs';
import {alderSouthReachHeight} from './alder-south-reach.mjs';
import {alderNorthForkHeight} from './alder-north-fork.mjs';
import {alderEastForkHeight} from './alder-east-fork.mjs';
import {alderCedarCreekGrade} from './alder-cedar-creek.mjs';
import {alderOutwashGrade} from './alder-outwash-basin.mjs';
import {alderDivideShoulders,alderOverlookHeight} from './alder-overlook.mjs';
import {alderInteriorHeight} from './alder-interior.mjs';

// Two cuts on the south timber road. Each centre is on a surveyed toe.
// Channel, bench and fan coordinates follow the uphill direction in metres.
const cuts=[
 {x:777,z:-470,ux:.83,uz:.557,length:118,spread:51,depth:5.9,gain:3.9,phase:.35},
 {x:528,z:-716,ux:-.525,uz:-.851,length:115,spread:52,depth:6.3,gain:3.6,phase:1.78}
];
// Smaller slips in the windthrow gap. Each scar runs across the surveyed
// contour and disappears into the slope instead of circling the roadway.
const windthrowSlips=[
 {x:771,z:-435,ux:.947,uz:-.321,span:20,width:10,depth:1.80,phase:.6},
 {x:794,z:-445,ux:.868,uz:-.497,span:26,width:12,depth:2.90,phase:2.0},
 {x:817,z:-466,ux:.878,uz:-.479,span:29,width:13,depth:2.65,phase:4.3},
 {x:839,z:-493,ux:.948,uz:-.318,span:24,width:10,depth:1.95,phase:5.5}
];
const smooth=(a,b,x)=>{const v=Math.max(0,Math.min(1,(x-a)/(b-a)));return v*v*(3-2*v);};
const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const toes=[
 {x:529.8,z:-723.3,ux:-.258,uz:-.966,size:1,depth:1.23},
 {x:503.3,z:-707.8,ux:-.198,uz:-.980,size:.72,depth:.68}
];
const toeRoots=[[489.68,-735.08],[517.78,-736.20],[534.83,-731.33]];

function toeSection(u,v){
 const bend=1.25*Math.sin(u*.174-.62)+.041*u;
 const split=bend-12.4*smooth(8,32,u);
 const reach=smooth(.2,6.2,u)*(1-smooth(33.8,43.4,u))*(1-smooth(19,27,Math.abs(v)));
 const near=Math.abs(v-bend),fork=Math.abs(v-split);
 const main=(1-smooth(1.55,5.75,near))*reach;
 const side=(1-smooth(.86,4.17,fork))*reach*smooth(10.5,19.2,u);
 const rim=(smooth(2.65,5.05,near)*(1-smooth(5.64,9.48,near))+
  .63*smooth(2.04,3.74,fork)*(1-smooth(4.51,7.74,fork))*smooth(13,21,u))*reach;
 const fan=(1-smooth(3.5,13.1,near))*smooth(0,4,u)*(1-smooth(8.2,15.1,u));
 return {main,side,rim,fan};
}

export function alderSouthToeHeight(x,z,clearance){
 if(x<475||x>557||z<-777||z>-706||clearance<=17)return 0;
 let offset=0;
 for(const toe of toes){
  const dx=x-toe.x,dz=z-toe.z,u=(dx*toe.ux+dz*toe.uz)/toe.size,v=(dx*toe.uz-dz*toe.ux)/toe.size;
  if(u<0||u>44||Math.abs(v)>27)continue;
  const {main,side,rim,fan}=toeSection(u,v);
  offset+=toe.depth*(-1.12*main-.74*side+rim*.43+fan*.35);
 }
 let rootClearance=1;
 for(const [tx,tz] of toeRoots)rootClearance*=smooth(2.1,7.4,Math.hypot(x-tx,z-tz));
 // Take only the shallow, recently scoured face out of the surveyed bed.
 // A low asymmetrical bank carries the unsorted material beside the rill.
 return smooth(17,22.2,clearance)*rootClearance*offset;
}

export function plantAlderSouthToe(track,ground,datum,stems,floor,low,wood=[]){
 if(track.layout!=='grand')return;
 const random=seeded(615137);
 function place(x,z,scale,kind,type,tint){
  const hit=datum?.near?.(x,z)??track.project(x,z),d=hit.d??Math.abs(hit.lateral);
  if(d<track.width+9.4||toeRoots.some(([tx,tz])=>Math.hypot(x-tx,z-tz)<1.65))return;
  if(stems.some(p=>Math.hypot(p.x-x,p.z-z)<.58+scale)||
     floor[kind].some(p=>Math.hypot(p.x-x,p.z-z)<.45+scale*.39))return;
  const y=ground(x,z),dx=(ground(x+.55,z)-ground(x-.55,z))/1.1,
   dz=(ground(x,z+.55)-ground(x,z-.55))/1.1;
  if(Math.hypot(dx,dz)>.96)return;
  floor[kind].push({x,y:y-(kind==='stone'?.24:.10)*scale,z,d,s:hit.s,dx,dz,scale,
   yaw:2*Math.PI*random(),type,shade:.58,tint});
 }
 // The largest weathered blocks collect against the cut face. Pea gravel
 // travels farther down, mixed with litter rather than a wall of boulders.
 for(const [i,[x,z,scale,kind]] of [
  [524.2,-734.4,1.04,'stone'],[524.8,-733.5,.48,'stone'],
  [526.1,-733.9,.63,'stone'],[527.6,-733.1,.38,'stone'],
  [526.5,-731.9,.33,'stone'],[528.3,-731.3,.23,'stone'],
  [529.4,-730.6,.16,'stone'],[530.3,-729.6,.20,'stone'],
  [525.2,-732.4,.67,'fern'],[530.9,-731.7,.57,'fern'],
  [503.2,-719.9,.67,'stone'],[504.5,-718.7,.42,'stone'],
  [505.3,-717.0,.24,'stone'],[502.3,-718.2,.58,'fern']
 ].entries()){
  if(low&&i%3===2)continue;
  place(x,z,scale,kind,i%3,kind==='stone'?i<4?0x98917c:0x847c65:0x8d9d6a);
 }
 const x=527.5,z=-731.7,y=ground(x,z),run=track.project(x,z);
 if(Math.abs(run.lateral)>track.width+9.4){
  const yaw=.62,span=1.56,dx=Math.cos(yaw)*span*.5,dz=-Math.sin(yaw)*span*.5;
  const pitch=Math.atan2(ground(x+dx,z+dz)-ground(x-dx,z-dz),span);
  wood.push({x,z,y:y-.028,pitch,yaw,type:0,scale:.51,length:span,diameter:.14,color:.86});
 }
 for(const [index,toe] of toes.entries()){
  const rows=index===0?(low?14:25):(low?6:10);
  for(let i=0;i<rows;i++){
   const upper=i>rows*.47;
   const u=(upper?13:3)+(upper?21:13)*random();
   const bank=i%3===0?-1:1;
   const v=1.25*Math.sin(u*.174-.62)+.041*u-
    (upper&&i%2?12.4*smooth(8,32,u):0)+(4.4+3.5*random())*bank;
   const x=toe.x+toe.size*(toe.ux*u+toe.uz*v),z=toe.z+toe.size*(toe.uz*u-toe.ux*v);
   const nature=toeSection(u,v),stone=upper||i%4!==0;
   const kind=stone?'stone':'fern';
   const scale=stone?.23+.68*random()*(.75+.52*nature.rim):.41+.41*random();
   place(x,z,scale,kind,i%3,stone?(upper?0x8a8873:0x727f64):0x899e75);
  }
 }
}

export function mountAlderToeShale(T,parent,track,surface,yard,low){
 if(track.layout!=='grand')return {ready:Promise.resolve(),dispose(){}};
 const random=seeded(561268),position=[],color=[],uv=[],index=[];
 const sediment=new T.Color(),shale=[0x736b58,0x8f826d,0x9a8a71,0x726f61,0x8b785d];
 function slab(x,z,length,width,top,heading){
  const c=Math.cos(heading),s=Math.sin(heading),side=low?7:9;
  const start=position.length/3,angles=Array.from({length:side},(_,i)=>
   (i+.18*(random()-.5))*Math.PI*2/side);
  const outline=angles.map(a=>[Math.cos(a)*length*(.85+.21*random()),Math.sin(a)*width*(.84+.26*random())]);
  function point(h,u,w,tone){
   const a=x+u*c-w*s,b=z+u*s+w*c,y=surface(a,b)+h;
   sediment.setHex(tone).multiplyScalar(.83+.22*random());
   position.push(a,y,b);color.push(sediment.r,sediment.g,sediment.b);
   uv.push(.72*a+.48*b,.84*y+.36*b);
  }
  for(const [j,[spread,raise]] of [[1,-.14],[1,.31*top],[.70,top]].entries()){
   for(const [u,w] of outline){
    const bed=raise+top*(.17*u/length+.13*w/width)*(j===0?.32:1.);
    point(bed,u*spread,w*spread,shale[(j+Math.floor(random()*3))%shale.length]);
   }
   if(j)for(let k=0;k<side;k++){
    const a=start+(j-1)*side+k,b=start+(j-1)*side+(k+1)%side;
    index.push(a,a+side,b,b,a+side,b+side);
   }
  }
  const hub=position.length/3,cap=start+side*2;
  point(top*.91,0,0,shale[2]);
  for(let k=0;k<side;k++)index.push(hub,cap+(k+1)%side,cap+k);
 }
 // Three exposed plates where the rill cuts a compacted rock-rich bed.
 // Fragments reduce in scale toward the wash while remaining half buried.
 const toes=[
  [524.9,-733.95,1.52,.56,.52,-.68],[525.55,-733.35,.98,.45,.38,-.58],
  [526.46,-732.66,.75,.39,.32,-.85],[502.8,-720.45,1.23,.51,.36,-.59],
  [504.63,-719.9,.72,.39,.24,-.69]
 ];
 for(const row of toes)slab(...row);
 for(let i=0;i<(low?10:19);i++){
  const big=i%3!==0,t=random(),x=big?525.3+5.3*t:502.4+4.1*t;
  const z=big?-733.57+2.43*t+(random()-.5)*1.09:-720.1+2.21*t+(random()-.5)*1.31;
  const r=(.116+.27*random())*(1.-.55*t);
  if(Math.abs(track.project(x,z).lateral)>track.width+9.4)slab(x,z,r,r*(.38+.46*random()),r*.40,-.7+.97*(random()-.5));
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(index);geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const material=new T.MeshStandardMaterial({vertexColors:true,color:0xd7d3c6,roughness:.94,
  envMapIntensity:.28,normalScale:new T.Vector2(.43,.43)});
 material.color.setRGB(.92,.90,.83);
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Alder south bend / fractured till and exposed rill lip';
 mesh.receiveShadow=true;
 parent.add(mesh);
 let done=false;
 const ready=yard.ready.then(()=>{
  if(done)return;
  material.map=yard.rockFinish.map;
  material.normalMap=low?null:yard.rockFinish.normalMap;
  material.needsUpdate=true;
 });
 return {ready,dispose(){done=true;parent.remove(mesh);geometry.dispose();material.dispose();}};
}
function shape(u,v,{length,spread,phase},out){
 const edge=smooth(0,17,u)*(1-smooth(length-27,length,u))*(1-smooth(spread-17,spread,Math.abs(v)));
 const split=17*Math.sin(u*.024+phase)-4;
 const seam=v-split;
 const draw=1-smooth(3.4,17.4,Math.abs(seam));
 const fork=(1-smooth(3.2,16,Math.abs(seam-(9+u*.26))))*smooth(30,56,u);
 const band=u-.23*v-6.2*Math.sin(v*.071+phase)-2.4*Math.sin(v*.191);
 const upper=smooth(31,49,band)*(1-smooth(52,68,band));
 const lower=smooth(7,19,band)*(1-smooth(22,36,band));
 const ledge=(upper+.74*lower)*(1-.83*draw)*(1-.66*fork);
 const splitRock=.57+.43*Math.sin(.15*v+.106*u+.71*Math.sin(v*.163))**2;
 const fan=(1-smooth(7,29,Math.abs(seam+6)))*smooth(.5,13,u)*(1-smooth(16,37,u));
 out.edge=edge;
 out.draw=draw;
 out.fork=fork;
 out.ledge=ledge;
 out.splitRock=splitRock;
 out.fan=fan;
 return out;
}

function windthrowRelief(x,z){
 let result=0;
 for(const {x:cx,z:cz,ux,uz,span,width,depth,phase}of windthrowSlips){
  const dx=x-cx,dz=z-cz;
  if(Math.abs(dx)>33||Math.abs(dz)>33)continue;
  const along=dx*ux+dz*uz;
  if(Math.abs(along)>=span)continue;
  const across=dz*ux-dx*uz;
  const lip=across-1.55*Math.sin(along*.29+phase)-.58*Math.sin(along*.71+phase*.67);
  if(Math.abs(lip)>=width)continue;
  const taper=(1-smooth(span*.48,span,Math.abs(along)))*(1-smooth(width*.51,width,Math.abs(lip)));
  const trench=(smooth(-width*.83,-3.9,lip)-smooth(-2.8,1.08,lip));
  const slide=smooth(-1.6,1.5,lip)*(1-smooth(2.05,5.6,lip));
  const edge=(smooth(-1.14,.55,lip)-smooth(.82,1.97,lip));
  result+=taper*depth*(-trench+.39*slide+.17*edge*Math.sin(.76*along+phase));
 }
 return result;
}

export function alderCutbank(material){
 const channels={},watershed={},sample={},southReach={},northFork={},interior={},overlook={},outwash={},cedar={},cedarSample={},east={},eastSample={};
 material.userData.alderSouthCut=true;
 return (x,z,clearance)=>{
  const reach=alderReachRelief(x,z,clearance)+alderWatershedGrade(x,z,clearance,watershed,sample)+
   alderSouthReachHeight(x,z,clearance,southReach)+alderNorthForkHeight(x,z,clearance,northFork,sample)+
   alderInteriorHeight(x,z,clearance,interior)+alderOverlookHeight(x,z,clearance,overlook)+alderDivideShoulders(x,z,clearance)+alderOutwashGrade(x,z,clearance,outwash)+
   alderCedarCreekGrade(x,z,clearance,cedar,cedarSample)+alderEastForkHeight(x,z,clearance,east,eastSample);
  // Leave the collision corridor, shoulders and guardrail foundations
  // entirely on the original terrain samples.
  if(clearance<=17||z> -350||z< -850)return reach;
  let y=0;
  for(const cut of cuts){
   const dx=x-cut.x,dz=z-cut.z;
   if(Math.abs(dx)>146||Math.abs(dz)>147)continue;
   const u=dx*cut.ux+dz*cut.uz,v=dx*cut.uz-dz*cut.ux;
   if(u<=0||u>=cut.length||Math.abs(v)>=cut.spread)continue;
   const {edge,draw,fork,ledge,splitRock,fan}=shape(u,v,cut,channels);
   y+=edge*(-cut.depth*(draw+.57*fork)*smooth(3.5,32,u)+cut.gain*(ledge*splitRock+.47*fan));
  }
  const main=y*smooth(17,32,clearance);
  return reach+main+windthrowRelief(x,z)*smooth(21,29,clearance)+alderSouthToeHeight(x,z,clearance);
 };
}

export function seatCutbankPlant(site,ground,previous,withGrade=false){
 const {x,z}=site;
 if(!previous||!cuts.some(cut=>Math.abs(x-cut.x)<147&&Math.abs(z-cut.z)<148))return;
 const change=ground(x,z)-previous(x,z);
 if(Math.abs(change)<.0001)return;
 site.y+=change;
 if(withGrade){
  site.dx=(ground(x+.55,z)-ground(x-.55,z))/1.1;
  site.dz=(ground(x,z+.55)-ground(x,z-.55))/1.1;
 }
}

export function plantCutbankToe(floor,ground,datum,low){
 for(const [index,cut] of cuts.entries()){
  const next=seeded(19071+index*7381);
  const height={};
  for(const kind of ['stone','fern']){
   const layer=floor[kind],stone=kind==='stone',limit=low?stone?4:5:stone?8:10;
   for(let i=0,n=0;i<72&&n<limit;i++){
    const u=9+(stone?51:41)*next(),v=-36+68*next(),{edge,draw,fan,ledge}=shape(u,v,cut,height);
    if(edge<.16||(stone?fan+.46*ledge<.17:draw<.13))continue;
    const x=cut.x+u*cut.ux+v*cut.uz,z=cut.z+u*cut.uz-v*cut.ux;
    const where=datum.near(x,z),size=stone?.29+(n<2?2.67:1.45)*next()**1.51:.34+.59*next();
    if(where.d<18.7+size||layer.some(site=>Math.hypot(x-site.x,z-site.z)<size*.78+.39))continue;
    const y=ground(x,z),dx=(ground(x+.55,z)-ground(x-.55,z))/1.1,dz=(ground(x,z+.55)-ground(x,z-.55))/1.1;
    if(Math.hypot(dx,dz)>(stone?1.17:.67))continue;
    layer.push({x,z,y:y-size*(stone?.27:.075),dx,dz,d:where.d,s:where.s,shade:stone?.18:.45,
     scale:size,yaw:next()*Math.PI*2,tint:stone?0xadae9b:0xa1b294,type:index,low:true});
    n++;
   }
  }
 }
}

export function plantCutbankRegrowth(track,ground,datum,sites,low){
 const moss={};
 for(const [index,cut] of cuts.entries()){
  const next=seeded(77164+index*2235),limit=index===0?low?3:6:low?2:4;
  for(let i=0,n=0;i<76&&n<limit;i++){
   const u=44+55*next(),v=11+29*next(),{edge,draw,ledge}=shape(u,v,cut,moss);
   if(edge<.22||draw>.70||ledge>.72)continue;
   const x=cut.x+u*cut.ux+v*cut.uz,z=cut.z+u*cut.uz-v*cut.ux;
   const where=datum.near(x,z),height=4.7+(n%3===0?11:7.2)*next();
   if(where.d<track.width+14+height*.33||sites.some(tree=>Math.hypot(tree.x-x,tree.z-z)<4.7+height*.25))continue;
   const dx=(ground(x+1.1,z)-ground(x-1.1,z))/2.2,dz=(ground(x,z+1.1)-ground(x,z-1.1))/2.2;
   if(Math.hypot(dx,dz)>1.02)continue;
   const y=Math.min(ground(x,z),ground(x+.31,z),ground(x-.31,z),ground(x,z+.31),ground(x,z-.31))-.065;
   const type=n%3===0?0:1,width=height*(.65+.27*next());
   sites.push({x,y,z,height,width,type,dx,dz,s:where.s,lateral:track.project(x,z).lateral,
    color:[0xb6c0a0,0xc4cbb1,0xb9c3a4][n%3],yaw:next()*Math.PI*2,community:2,young:true});
   n++;
  }
 }
}

// Share the frame, support and strata with the height field. Damp clefts
// hold dark silt and moss. Coarser fragments below the ledges stay exposed.
export function alderCutbankShader(){
 const faces=cuts.map(({x,z,ux,uz,length,spread,phase})=>`{
  vec2 fromToe=wp.xz-vec2(${x}.,${z}.);
  float uphill=dot(fromToe,vec2(${ux},${uz}));
  float across=dot(fromToe,vec2(${uz},${-ux}));
  if(uphill>0.&&uphill<${length}.&&abs(across)<${spread}.) {
   float edge=smoothstep(0.,17.,uphill)*(1.-smoothstep(${length-27}.,${length}.,uphill))
    *(1.-smoothstep(${spread-17}.,${spread}.,abs(across)))
    *(1.-smoothstep(160.,242.,length(vViewPosition)));
   float seam=across-(17.*sin(uphill*.024+${phase})-4.);
   float draw=1.-smoothstep(3.4,17.4,abs(seam));
   float fork=(1.-smoothstep(3.2,16.,abs(seam-(9.+uphill*.26))))*smoothstep(30.,56.,uphill);
   float band=uphill-.23*across-6.2*sin(across*.071+${phase})-2.4*sin(across*.191);
   float ledge=(smoothstep(31.,49.,band)*(1.-smoothstep(52.,68.,band))
      +.74*smoothstep(7.,19.,band)*(1.-smoothstep(22.,36.,band)))*(1.-.83*draw)*(1.-.66*fork);
   float fan=(1.-smoothstep(7.,29.,abs(seam+6.)))*smoothstep(.5,13.,uphill)*(1.-smoothstep(16.,37.,uphill));
   float sharp=smoothstep(.024,.22,angleProxy);
   float joints=rgNoise(vec2(.54*across+.18*uphill,.37*wp.y));
   float strata=wp.y+.14*uphill-.17*across;
   float veins=rgNoise(vec2(.12*across,.47*strata)+.49*broadN);
   float scour=smoothstep(.15,.84,draw+.67*fork)*edge;
   float slab=edge*smoothstep(.24,.80,.62*ledge+.27*sharp+.27*joints)*(1.-.82*scour);
   float talus=edge*(.57*fan+.34*ledge)*(1.-sharp*.76)*(1.-scour*.50);
   vec3 rockSample=texture2D(clA,bx).rgb*basisW.x+texture2D(clA,by).rgb*basisW.y+texture2D(clA,bz).rgb*basisW.z;
   float grain=clamp(dot(rockSample,vec3(.21,.72,.07))*5.8+.34,.35,1.45);
   float seamExposure=smoothstep(.26,.73,.63*veins+.37*joints);
   vec3 slabColor=mix(vec3(.098,.108,.097),vec3(.289,.249,.180),seamExposure)*grain;
   vec3 gravel=mix(vec3(.081,.069,.048),vec3(.198,.170,.126),.58*alderGravel+.42*joints);
   vec3 runoff=mix(vec3(.025,.038,.022),vec3(.075,.087,.052),.52*fineN+.48*joints);
   woodland=mix(woodland,gravel,talus*.76);
   woodland=mix(woodland,slabColor,slab*(.82-.30*stemCover));
   woodland=mix(woodland,runoff,scour*(.51+.27*joints));
   southCutWet=max(southCutWet,scour*(.42+.58*alderGravel));
   southCutStone=max(southCutStone,slab);
  }
 }`).join('\n');
 const slides=windthrowSlips.map(({x,z,ux,uz,span,width,phase})=>`{
  vec2 fromScar=wp.xz-vec2(${x}.,${z}.);
  float along=dot(fromScar,vec2(${ux},${uz}));
  float lip=dot(fromScar,vec2(${-uz},${ux}))-1.55*sin(.29*along+${phase.toFixed(2)})-.58*sin(.71*along+${phase.toFixed(2)}*.67);
  float falloff=(1.-smoothstep(${span*.48},${span}.,abs(along)))*
   (1.-smoothstep(${width*.51},${width}.,abs(lip)));
  if(falloff>.002) {
   float cracks=rgNoise(vec2(.85*along,.54*wp.y)+vec2(${phase.toFixed(2)},2.4));
   float sharp=smoothstep(.028,.31,angleProxy);
   float grains=rgNoise(vec2(wp.x*.98+wp.y*.14,wp.z*1.24));
   float strata=rgNoise(vec2(along*.26,(wp.y+.16*along)*1.04));
   float bare=(smoothstep(-9.6,-4.2,lip)-smoothstep(.8,3.0,lip))*falloff;
   float shear=(smoothstep(-5.0,-2.1,lip)-smoothstep(1.2,3.1,lip))*falloff;
   float scars=max(bare*.75,shear*(.75+.25*sharp));
   vec3 stone=texture2D(clA,bx).rgb*basisW.x+texture2D(clA,by).rgb*basisW.y+texture2D(clA,bz).rgb*basisW.z;
   float crush=clamp(dot(stone,vec3(.21,.72,.07))*3.9+.56,.45,1.55);
   vec3 duff=mix(vec3(.087,.053,.031),vec3(.189,.126,.074),.54*cracks+.46*grains);
   vec3 rock=mix(vec3(.109,.102,.088),vec3(.312,.257,.193),.53*strata+.47*crush*.52);
   float roots=falloff*smoothstep(.25,.77,cracks*.68+strata*.32)*(1.-.69*sharp);
   vec3 exposed=mix(duff,rock,shear*smoothstep(.27,.68,sharp*.30+cracks*.43+grains*.27));
   woodland=mix(woodland,exposed*crush,scars*(1.-.30*stemCover)*(1.-.39*roots));
   southCutStone=max(southCutStone,shear*.78);
   southCutWet=max(southCutWet,bare*.30*cracks);
  }
 }`).join('\n');
 const toeSkin=toes.map(toe=>`{
  vec2 toePoint=wp.xz-vec2(${toe.x},${toe.z});
  float toeAlong=dot(toePoint,vec2(${toe.ux},${toe.uz}))/${toe.size.toFixed(2)};
  float toeAcross=dot(toePoint,vec2(${toe.uz},${-toe.ux}))/${toe.size.toFixed(2)};
  float toeBend=1.25*sin(toeAlong*.174-.62)+.041*toeAlong;
  float toeReach=smoothstep(.2,6.2,toeAlong)*(1.-smoothstep(33.8,43.4,toeAlong))*
   (1.-smoothstep(19.,27.,abs(toeAcross)));
  float toeMain=abs(toeAcross-toeBend);
  float toeFork=abs(toeAcross-toeBend+12.4*smoothstep(8.,32.,toeAlong));
  float dampToe=toeReach*max(1.-smoothstep(1.55,5.75,toeMain),
   smoothstep(10.5,19.2,toeAlong)*(1.-smoothstep(.86,4.17,toeFork)));
  float sortedToe=toeReach*(smoothstep(2.65,4.9,toeMain)*(1.-smoothstep(5.64,9.48,toeMain))+
   .63*smoothstep(2.04,3.74,toeFork)*(1.-smoothstep(4.51,7.74,toeFork))*smoothstep(13.,21.,toeAlong));
  float fines=rgNoise(wp.xz*.476+vec2(4.2,18.4));
  float coarse=clamp(.61*alderGravel+.39*fines,0.,1.);
  vec3 freshSoil=mix(vec3(.064,.050,.038),vec3(.162,.139,.103),coarse);
  vec3 wetDuff=mix(vec3(.035,.046,.029),vec3(.084,.091,.059),.51*fines+.49*alderGravel);
  float exposedBank=smoothstep(.22,.73,.48*fines+.32*coarse+.2*sin(toeAlong*.64-toeAcross*.75));
  woodland=mix(woodland,freshSoil*(.73+.41*fineN),sortedToe*(.35+.55*exposedBank));
  woodland=mix(woodland,wetDuff,dampToe*(.65+.22*coarse));
  southCutWet=max(southCutWet,dampToe*.77);
  southCutStone=max(southCutStone,sortedToe*.76);
 }`).join('\n');
 return `if(wp.x>410.&&wp.x<920.&&wp.z> -850.&&wp.z< -350.&&dot(vViewPosition,vViewPosition)<58564.) {
 ${faces}
 if(wp.x>737.&&wp.x<873.&&wp.z> -525.&&wp.z< -400.) {
  ${slides}
 }
 if(wp.x>475.&&wp.x<557.&&wp.z> -777.&&wp.z< -706.) {
  ${toeSkin}
 }
 }`;
}
