// Ground-seated road drainage outside the rail on the fictional Akina route.
// Geometry follows the rendered survey without changing the road or terrain.
const TAU=2*Math.PI;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ease=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
const marks=(x,y)=>.5+.5*Math.sin(x*2.37+.62*Math.sin(y*5.71)+y*1.29);

// Toe collection point, slope bank, offsets, headward skew, precast width.
// The western forest cut feeds two independent interception pits. The
// descent below the tea house has a longer cross-slope drop chute.
const drainSites=[
 [586.8,1,11.55,23.10,3.6,.69,1.6], [622.6,1,11.72,24.30,-2.8,.60],
 [1039.4,-1,11.36,23.80,4.4,.74], [1073.2,-1,11.60,21.10,-2.6,.53],
 [1449.2,1,11.50,23.6,3.35,.63],
 [2875.0,-1,11.80,21.3,3.9,.56], [2919.1,-1,11.81,23.1,-4.6,.61],
 [3779.3,-1,11.76,22.8,3.5,.55],
];
const wallSites=[
 [564.5,606.0,1,15.15,.94,6.4],
 [1025.7,1061.3,-1,15.90,1.30,5.9],
 [2866.4,2909.9,-1,16.72,1.40,7.15],
 [3762.8,3800.9,-1,16.55,.94,6.45],
];
// The first toe is offset around loose stone while its upper channel
// continues between the existing rooted rocks on the slope.
const drainStation=(s,skew,offset,t)=>s+skew*t+.53*Math.sin(t*Math.PI)-offset*ease((t-.15)/.30);

// Query the actual chutes from the bank plan. Leave the flared ends and
// the uphill maintenance strip clear even on the reduced survey.
export function harunaDrainageOffset(station,lateral){
 const side=Math.sign(lateral),d=Math.abs(lateral);
 let best=Infinity;
 for(const [s,bank,foot,head,skew,width,offset=0] of drainSites){
  if(side!==bank)continue;
  const t=clamp((d-foot)/(head-foot),0,1);
  const across=(Math.abs(station-drainStation(s,skew,offset,t))-1.8*width-.8)/1.38;
  best=Math.min(best,Math.max(across,foot-d-1,d-head-1));
 }
 for(const [start,end,bank,depth] of wallSites){
  if(side===bank)best=Math.min(best,Math.max(start-station,station-end,Math.abs(d-depth)-1.1));
 }
 return best;
}
export const harunaDrainageClear=(station,lateral,radius)=>harunaDrainageOffset(station,lateral)>radius;
export function harunaDrainageFlanks(){
 const flanks=[];
 for(const [s,bank,foot,head,skew,,offset=0] of drainSites){
  for(const wing of [-1,1]){
   const t=wing===bank?.69:.88;
   flanks.push([drainStation(s,skew,offset,t)+wing*3.82,bank*mix(foot,head,t),wing]);
  }
 }
 return flanks;
}

function local(track,s,d){
 const {x,z,yaw}=track.sample(s);
 const c=Math.cos(yaw),n=Math.sin(yaw);
 return [x+c*d,z-n*d];
}

export function planHarunaDrainage(track,surface,datum,{low=false}={}){
 if(track.circuitId!=='akina')return {drains:[],walls:[]};
 const threshold=track.width+3.65;
 const clear=(x,z)=>datum.near(x,z).d>threshold;
 const drains=[];
 for(const [s,side,toe,head,skew,width,offset=0] of drainSites){
  const count=Math.ceil((head-toe)/(low?.73:.37));
  const path=Array.from({length:count+1},(_,i)=>{
   const t=i/count;
   const station=drainStation(s,skew,offset,t);
   const [x,z]=local(track,station,side*mix(toe,head,t));
   return [x,surface(x,z),z];
  });
  const first=path[0],last=path[count];
  if(last[1]-first[1]<2.4||path.some(([x,,z])=>!clear(x,z)))continue;
  for(let i=1;i<path.length;i++){
   // Seat the invert on a graded mortar bed across shallow survey dips.
   path[i][1]=Math.max(path[i][1],path[i-1][1]+.006);
  }
  const turn=track.sample(s).yaw;
  drains.push({s,side,toe,head,skew,offset,width,turn,path});
 }
 const walls=[];
 for(const [first,last,side,setback,nominal,length] of wallSites){
  const section=s=>{
   const d=setback+.18*Math.sin(s*.09)+.13*Math.sin(s*.27);
   const [x,z]=local(track,s,d*side);
   const foot=surface(x,z)-.095;
   const reveal=nominal*ease(Math.min(s-first,last-s)/3.8);
   const [u,v]=local(track,s,(d+1.2)*side),back=surface(u,v);
   const height=clamp(back-foot+.16,.57,1.90);
   return {d,foot,height:Math.min(reveal,height),back};
  };
  const count=Math.ceil((last-first)/length),panels=[];
  for(let i=0;i<count;i++){
   const a=mix(first,last,i/count),b=mix(first,last,(i+1)/count);
   const allow=Array.from({length:9},(_,k)=>mix(a,b,k/8)).every(s=>{
    const {d}=section(s);
    return clear(...local(track,s,(d-1.21)*side))&&clear(...local(track,s,(d+2.16)*side));
   });
   if(allow)panels.push([a,b]);
  }
  if(panels.length)walls.push({first,last,side,section,panels});
 }
 return {drains,walls};
}

function meshWriter(T){
 const vertices=[],indices=[],colors=[],uv=[];
 const tint=new T.Color();
 function quad(a,b,c,d,color,shade=1){
  const i=vertices.length/3;
  const shadeAt=Array.isArray(shade)?shade:[shade,shade,shade,shade];
  tint.setHex(color);
  const nx=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]);
  const ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  const nz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const vertical=Math.abs(ny)<.54*Math.hypot(nx,ny,nz);
  for(const [j,p] of [a,b,c,d].entries()){
   vertices.push(...p);
   colors.push(tint.r*shadeAt[j],tint.g*shadeAt[j],tint.b*shadeAt[j]);
   if(vertical)uv.push(.39*(Math.abs(nx)>Math.abs(nz)?p[2]:p[0]),p[1]*.45);
   else uv.push(.39*(p[0]+.25*p[2]),.39*(p[2]-.25*p[0]));
  }
  indices.push(i,i+1,i+2,i,i+2,i+3);
 }
 function geometry(){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  g.computeVertexNormals();g.computeBoundingSphere();return g;
 }
 return {quad,geometry};
}

function crossSections(drain,surface){
 // Invert is supported by the continuous terrain. Exposed shoulder lips
 // and buried toes make a true U section without a second terrain sheet.
 const profile=[[-.70,-.081],[-.58,.014],[-.51,.143],[-.36,.157],[-.30,.031],
  [.30,.031],[.36,.157],[.51,.143],[.58,.014],[.70,-.081]];
 const {path,width}=drain;
 return path.map(([x,h,z],i)=>{
  const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
  const mag=Math.hypot(b[0]-a[0],b[2]-a[2]);
  const tx=-(b[2]-a[2])/mag,tz=(b[0]-a[0])/mag;
  return profile.map(([off,rise],j)=>{
   const u=x+tx*width*off,v=z+tz*width*off;
   const grade=surface(u,v);
   const y=j===4||j===5?Math.max(grade,h-.028):grade;
   return [u,y+rise,v];
  });
 });
}

function basin(drain,surface,concrete,iron,low){
 const {path,turn,side,width}=drain,[x,y,z]=path[0];
 const c=Math.cos(turn),s=Math.sin(turn);
 const point=(u,v,h)=>[x+c*side*u+s*v,h,z-s*side*u+c*v];
 const halfWidth=width*.66+.16,halfRun=width*.94+.13;
 const floor=y+.028;
 const bed=(u,v)=>{
  const [x,,z]=point(u,v,0);
  return Math.min(floor-.05,surface(x,z)-.095);
 };
 const chamber=sidePoints=>sidePoints.map(([u,v])=>({u,v,p:point(u,v,floor+.215)}));
 const outer=chamber([[-halfWidth,-halfRun],[halfWidth,-halfRun],[halfWidth,halfRun],[-halfWidth,halfRun]]);
 const inner=chamber([[-halfWidth+.122,-halfRun+.123],[halfWidth-.122,-halfRun+.123],
  [halfWidth-.122,halfRun-.123],[-halfWidth+.122,halfRun-.123]]);
 const at=({u,v},h)=>point(u,v,h);
 for(let i=0;i<4;i++){
  const j=(i+1)%4,a=outer[i],b=outer[j],p=inner[i],q=inner[j];
  if(i!==1){
   concrete.quad(at(a,bed(a.u,a.v)),at(b,bed(b.u,b.v)),b.p,a.p,0x898b80,[.53,.60,.92,1.02]);
   concrete.quad(a.p,b.p,q.p,p.p,0xb0afa1,[.96,1.0,.84,.86]);
   concrete.quad(p.p,q.p,at(q,floor),at(p,floor),0x53584e,[.91,.91,.52,.52]);
  }
 }
 concrete.quad(...inner.map(p=>at(p,floor)),0x3f493d,[1.10,.92,.72,.92]);
 // Recessed grate with open slots. The bars' side faces retain thickness
 // when viewed from the road.
 const teeth=low?7:13,bar=.033,top=floor+.168;
 for(let i=0;i<teeth;i++){
  const v=mix(-halfRun+.152,halfRun-.152,(i+.5)/teeth),a=-(halfWidth-.10),b=-a;
  iron.quad(point(a,v-bar*.5,top),point(b,v-bar*.5,top),
   point(b,v+bar*.5,top),point(a,v+bar*.5,top),0x6d7270,[.79,.90,1.05,.91]);
  if(!low)iron.quad(point(a,v+bar*.5,top-.036),point(b,v+bar*.5,top-.036),
   point(b,v+bar*.5,top),point(a,v+bar*.5,top),0x414a47,.86);
 }
}

function inlet(drain,surface,concrete,invert){
 const {path,width}=drain;
 const [x,,z]=path.at(-1),[a,,b]=path.at(-3);
 const length=Math.hypot(x-a,z-b),fx=(x-a)/length,fz=(z-b)/length;
 // A short flared intake accepts runoff from a broader soil catchment.
 // Both wing toes are buried, while the sill opens into the narrow chute.
 const point=(d,offset,rise)=>{
  const u=x+fx*d-fz*offset,v=z+fz*d+fx*offset;
  return [u,surface(u,v)+rise,v];
 };
 const neck=width*.31,wide=width*.80,run=width*1.28;
 const bed=(d,offset)=>point(d,offset,.037);
 invert.quad(bed(-.13,-neck),bed(-.13,neck),bed(run,wide*.87),bed(run,-wide*.87),0x697367,
  [.86,.89,.74,.76]);
 for(const side of [-1,1]){
  const toe=point(-.11,neck*side,.132),head=point(run,wide*side,.11);
  concrete.quad(point(-.11,neck*side,.026),point(run,wide*side,.028),head,toe,0x697369,
   [.57,.67,.86,1.02]);
  concrete.quad(toe,head,point(run,(wide+.132)*side,.09),point(-.11,(neck+.108)*side,.145),0x92988a,
   [.94,.80,.81,.90]);
  concrete.quad(point(-.11,(neck+.108)*side,.145),point(run,(wide+.132)*side,.09),
   point(run,(wide+.154)*side,-.09),point(-.11,(neck+.145)*side,-.085),0x7c8878,.87);
 }
}

// Key a course of broken volcanic stone into each shoulder of the spillway.
// Space courses by inclined length. A horizontal grid would make stones on
// a 70 degree bank almost three times larger than the blocks at its foot.
function stoneLining(drain,ground,stone,low){
 const {path,width,s}=drain;
 const distance=[0];
 for(let j=1;j<path.length;j++){
  const a=path[j-1],b=path[j];
  distance.push(distance.at(-1)+Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]));
 }
 const length=distance.at(-1);
 const center=u=>{
  const i=Math.min(distance.length-1,Math.max(1,distance.findIndex(d=>d>=u)));
  const f=clamp((u-distance[i-1])/(distance[i]-distance[i-1]),0,1);
  return [mix(path[i-1][0],path[i][0],f),mix(path[i-1][2],path[i][2],f)];
 };
 function corner(u,t,h){
  const [x,z]=center(u),[ax,az]=center(Math.max(0,u-.31)),[bx,bz]=center(Math.min(length,u+.31));
  const scale=t/Math.max(.01,Math.hypot(bx-ax,bz-az));
  const px=x-(bz-az)*scale,pz=z+(bx-ax)*scale;
  return [px,ground(px,pz)+h,pz];
 }
 for(const side of [-1,1]){
  // The tail of each revetment dies into the bank before the cast pit.
  let row=0;
  for(let u=2.06;u<length-.30;row++){
   const v=Math.min(length-.035,u+(.32+.26*marks(row*.91,s))*(low?1.73:1));
   const ramp=ease((u-2.06)/2.3)*ease((length-u)/2.2);
   const half=width*.61;
   const border=half+ramp*(1.21+.56*marks(u*.19,s*.87+side));
   let i=0;
   for(let d=half;d<border-.17;i++){
    const e=Math.min(border,d+(.39+.48*marks(u,i+side))*(low?1.62:1));
    const chipped=marks(i+side*s,u);
    const rim=(.075+.037*chipped)*ramp;
    const outer=e>=border-.06;
    const lip=outer?-.025-.043*marks(s,u):rim;
    const tint=chipped<.21?0x43493b:chipped<.53?0x58594c:chipped<.74?0x545449:0x65635e;
    const face=(a,b,h)=>corner(mix(u,v,a),side*mix(d,e,b),h);
    const base=[face(0,0,-.13),face(1,0,-.13),face(1,1,-.13),face(0,1,-.13)];
    const top=[face(.04,.04,rim*.78),face(.95,.052,rim),face(.87+.10*chipped,.96,lip*1.12),
      face(.06+.12*chipped,.89+.083*chipped,lip*.90)];
    stone.quad(...top,tint,[.77,1,.91,.72]);
    for(let k=0;k<4;k++){
     const next=(k+1)%4;
     stone.quad(base[k],base[next],top[next],top[k],tint,[.31,.38,.72,.76]);
    }
    d=e;
   }
   u=v;
  }
 }
}

function drainMeshes(T,drain,surface,low,wet){
 const concrete=meshWriter(T),iron=meshWriter(T),invert=meshWriter(T),stone=meshWriter(T);
 const row=crossSections(drain,surface);
 for(let i=1;i<row.length;i++){
  const a=row[i-1],b=row[i],joint=(i+Math.floor(drain.s))%(low?3:6)===0;
  for(let j=1;j<a.length;j++){
   const top=j===3||j===7,inside=j>=4&&j<=6;
   const pigment=top?0xa4a497:inside?0x6b7265:0x899080;
   const shade=i=>.86+.14*marks(drain.s*.41+i*.33,j);
   if(j===5){
    invert.quad(a[j-1],b[j-1],b[j],a[j],wet?0x4c5b54:0x626b5d,[shade(i),shade(i+1),.84,.86]);
   }else{
    concrete.quad(a[j-1],b[j-1],b[j],a[j],pigment,
     [shade(i-1),joint?.63:shade(i),joint?.65:shade(i),shade(i-1)]);
   }
  }
 }
 basin(drain,surface,concrete,iron,low);
 inlet(drain,surface,concrete,invert);
 stoneLining(drain,surface,stone,low);
 return [concrete.geometry(),iron.geometry(),invert.geometry(),stone.geometry()];
}

function wallMeshes(T,track,wall,drains,low){
 const concrete=meshWriter(T),iron=meshWriter(T),apron=meshWriter(T);
 const face=0x999c91,damp=0x647164,back=0x737a62;
 const {side,section,panels}=wall;
 const point=(s,v,depth=0)=>{
  const {d,foot,height}=section(s),[x,z]=local(track,s,(d+depth+.20*height*v)*side);
  return [x,foot+height*v,z];
 };
 const cap=(s,rear)=>{const p=point(s,1,rear?.34:-.037);p[1]+=.081;return p;};
 const repeat=low?1.3:.58;
 for(const [index,[a,b]] of panels.entries()){
  // The slope chute passes through a narrow open seam in the wall; frame
  // each abutment independently to leave the channel and basin continuous.
  const gaps=drains.filter(p=>p.side===side&&p.s>a-5&&p.s<b+5).map(p=>{
   const t=clamp((section(p.s).d-p.toe)/(p.head-p.toe),0,1);
   return drainStation(p.s,p.skew,p.offset,t);
  });
  const strips=[[a+.026,b-.026]];
  const outlet=a+.63*(b-a);
  for(const hole of gaps){
   const i=strips.findIndex(([c,d])=>hole>c-.55&&hole<d+.55);
   if(i<0)continue;
   const [c,d]=strips[i],l=hole-.83,r=hole+.83;
   strips.splice(i,1,...([[c,Math.min(l,d)],[Math.max(c,r),d]].filter(([f,t])=>t-f>.26)));
  }
  for(const [first,last] of strips){
   const count=Math.ceil((last-first)/repeat);
   for(let i=1;i<=count;i++){
    const s=mix(first,last,(i-1)/count),t=mix(first,last,i/count);
    const q=section(s),k=section(t);
    const common=.88+.14*marks(index*.81,wall.first*.03);
    const mottled=v=>common*(.79+.22*marks(v*.59,wall.first));
    const seep=v=>1-.36*Math.exp(-((v-outlet)**2)/.094)-.09*marks(v*4.9,wall.first);
    concrete.quad(point(s,0),point(t,0),point(t,.21),point(s,.21),damp,
     [.62*seep(s),.64*seep(t),mottled(t)*.93*seep(t),mottled(s)*.93*seep(s)]);
    concrete.quad(point(s,.21),point(t,.21),point(t,.78),point(s,.78),face,
     [mottled(s)*.83*seep(s),mottled(t)*.78*seep(t),mottled(t),mottled(s)]);
    concrete.quad(point(s,.78),point(t,.78),point(t,1),point(s,1),face,
     [mottled(s),mottled(t),common,common]);
    concrete.quad(point(s,1),point(t,1),cap(t,false),cap(s,false),0x85897f,.89);
    concrete.quad(cap(s,false),cap(t,false),cap(t,true),cap(s,true),0xabad9f,
     [common,common,common*.96,common*.96]);
    const uphill=(v,f)=>{const [x,z]=local(track,v,(f.d+1.24)*side);return [x,f.back-.115,z];};
    apron.quad(cap(s,true),cap(t,true),uphill(t,k),uphill(s,q),back,[.90,.88,.81,.87]);
   }
   for(const s of [first,last]){
    concrete.quad(point(s,0),point(s,1),cap(s,true),point(s,0,.33),0x6b7467,.84);
   }
  }
  // The gap between consecutive casts is visibly recessed from the faces.
  if(index>0&&!gaps.some(s=>Math.abs(a-s)<1.0)){
   const s=a-.024,t=a+.024;
   apron.quad(point(s,0,.076),point(t,0,.076),point(t,.96,.076),point(s,.96,.076),0x464b43,[.78,.72,.85,.77]);
  }
  if(gaps.some(s=>Math.abs(outlet-s)<1.05)||section(outlet).height<.52)continue;
  const segments=low?7:11;
  const ring=(i,r,depth)=>{
   const phase=i*TAU/segments,s=outlet+Math.cos(phase)*r;
   const fraction=.23+Math.sin(phase)*r/section(s).height;
   return point(s,fraction,depth);
  };
  for(let i=0;i<segments;i++){
   iron.quad(ring(i,.091,-.052),ring(i+1,.091,-.052),ring(i+1,.065,-.076),ring(i,.065,-.076),0x777f79,.84);
   iron.quad(ring(i,.065,-.076),ring(i+1,.065,-.076),ring(i+1,.060,-.012),ring(i,.060,-.012),0x404845,.92);
   const center=point(outlet,.23,-.010);
   apron.quad(ring(i,.060,-.011),ring(i+1,.060,-.011),center,center,0x292f2c,.75);
  }
 }
 return [concrete.geometry(),iron.geometry(),apron.geometry()];
}

export function installHarunaDrainage(T,parent,{track,ground,datum,aggregate=null,low=false,wet=false}){
 const plan=planHarunaDrainage(track,ground,datum,{low}),root=new T.Group(),batches=[];
 root.name='Haruna / precast toe drainage and movement joints';
 const concrete=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
  color:wet?0x9ca197:0xb8baaf,map:aggregate,roughness:wet?.85:.96,envMapIntensity:.18});
 if(aggregate)concrete.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #ifdef USE_MAP
      vec3 drainGrit = texture2D(map,vMapUv).rgb;
      diffuseColor.rgb *= .72 + .51 * smoothstep(.077,.45,dot(drainGrit,vec3(.2126,.7152,.0722)));
    #endif`);
 };
 const stone=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
  roughness:wet?.78:.93,envMapIntensity:.28,normalScale:new T.Vector2(.58,.58)});
 stone.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #ifdef USE_MAP
    vec3 rock=texture2D(map,vMapUv).rgb;
    diffuseColor.rgb*=clamp(.23+2.75*rock,vec3(.36),vec3(1.36));
   #endif`);
 };
 const iron=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:wet?.57:.73,metalness:.39,envMapIntensity:.24});
 const invert=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:wet?.43:.95,envMapIntensity:wet?.28:.18});
 function add(geometries,names,mats,range){
  const bounds=new T.Sphere().makeEmpty(),meshes=[];
  for(const [i,g] of geometries.entries()){
   if(!g.index.count){g.dispose();continue;}
   bounds.union(g.boundingSphere);
   const mesh=new T.Mesh(g,mats[i]);mesh.receiveShadow=true;mesh.name=names[i];
   root.add(mesh);meshes.push(mesh);
  }
  batches.push({bounds,meshes,range});
 }
 for(const drain of plan.drains)add(drainMeshes(T,drain,ground,low,wet),
  ['Haruna / open precast U chute and catch box','Haruna / open iron grating','Haruna / damp channel invert','Haruna / embedded volcanic spillway revetment'],[concrete,iron,invert,stone],low?76:132);
 for(const wall of plan.walls)add(wallMeshes(T,track,wall,plan.drains,low),
  ['Haruna / cast retaining panels and coping','Haruna / weep pipe collars','Haruna / recessed movement joints'],[concrete,iron,concrete],low?101:168);
 parent.add(root);
 return {root,plan,stone,update(camera){
  const p=camera?.position;
  if(!p)return;
  for(const {bounds:{center,radius},meshes,range} of batches){
   const visible=Math.hypot(center.x-p.x,center.z-p.z)<radius+range;
   for(const mesh of meshes)mesh.visible=visible;
  }
 }};
}
