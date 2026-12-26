import {surveySurface} from './survey-surface.mjs';
import {decodeOutcrop} from '../mesa-outcrops/loader.mjs';
import {vehicleStream} from '../../cars/geometry-stream.mjs';

const clamp=x=>Math.min(1,Math.max(0,x));
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const tau=Math.PI*2;
const cellKey=(x,z)=>Math.floor(x/48)+4096*Math.floor(z/48);
// Axial extents of the open washes, dark weathering slopes and the dry
// benches. Their widths and slope losses are measured on the rendered road.
const grand=[
 [0,678,1.7,1.0],[678,1385,2.5,.54],[1385,2320,2.1,.89],[2320,3040,1.6,.49],
 [3040,3630,3.2,.75],[3630,4110,1.7,.49],[4110,4490,2.8,.9],[4490,4890,1.85,.34],
 [4890,5420,.94,.63],[5420,6080,1.7,.57],[6080,6600,1.04,.37],[6600,7360,2.7,.98],
 [7360,8000,1.7,.62]
];
const classic=[[0,417,1.49,1.05],[417,780,2.2,.82],[780,1260,1.77,.75],
 [1260,1570,1.06,.43],[1570,1925,1.73,.92],[1925,2440,1.34,.64]];
const palette={
 juniper:[0xc4bb97,0xaaa782,0xc5c39b],scrub:[0xb5a989,0xc4bd91,0x928c70],
 grass:[0xcaa66c,0xd3b574,0xb69a65],tea:[0xbda770,0xad9864,0xd4bf86],
 talus:[0xb48c6c,0xcc9e80,0xb68e73],stone:[0xb48d74,0xc6a085,0xb1866b]
};

// Separate Blender sections replace parts of the parent DEM. Sample their
// actual drawn triangles at the root, including both banks of a wash. A
// per-tile index is used only at load time, never in the driving loop.
export function exposedBenchSurface(group,ground){
 const bins=new Map(),sources=[];
 group.traverse(mesh=>{
  if(!mesh.isMesh||mesh.isInstancedMesh||mesh.userData.debris)return;
  const {attributes,index,drawRange}=mesh.geometry;
  if(!index||!attributes.chalkBeds&&!attributes.sedimentCover)return;
  const n=Math.min(index.count,drawRange.start+drawRange.count),xyz=attributes.position.array,ids=index.array;
  const base=sources.length;
  sources.push({xyz,ids});
  for(let i=drawRange.start;i<n;i+=3){
   const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
   const x0=Math.floor(Math.min(xyz[a],xyz[b],xyz[c])/5),x1=Math.floor(Math.max(xyz[a],xyz[b],xyz[c])/5);
   const z0=Math.floor(Math.min(xyz[a+2],xyz[b+2],xyz[c+2])/5),z1=Math.floor(Math.max(xyz[a+2],xyz[b+2],xyz[c+2])/5);
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const key=x+z*4096;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(base,i);
   }
  }
 });
 return (x,z)=>{
  let top=ground(x,z);
  const cell=bins.get(Math.floor(x/5)+Math.floor(z/5)*4096);
  if(!cell)return top;
  for(let k=0;k<cell.length;k+=2){
   const {ids,xyz}=sources[cell[k]],i=cell[k+1];
   const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
   const ax=xyz[a],az=xyz[a+2],dx=x-ax,dz=z-az;
   const bx=xyz[b]-ax,bz=xyz[b+2]-az,cx=xyz[c]-ax,cz=xyz[c+2]-az;
   const determinant=bx*cz-bz*cx;
   if(Math.abs(determinant)<.000001)continue;
   const u=(dx*cz-dz*cx)/determinant,v=(dz*bx-dx*bz)/determinant;
   if(u>=-1e-6&&v>=-1e-6&&u+v<1.000001)
    top=Math.max(top,xyz[a+1]*(1-u-v)+xyz[b+1]*u+xyz[c+1]*v);
  }
  return top;
 };
}

function scallop(x,z,seed){
 return .47*Math.sin(.188*x-.067*z+seed)+.31*Math.sin(.535*z+.26*x)+.22*Math.sin(.827*x-.435*z);
}

// A fan is sampled in one fixed Cartesian frame, so a tight hairpin never
// folds it around the bend. Cuts expose a higher remnant and a low toe.
// The toe splits around a desiccated channel, with one or two side branches.
function formFan(track,ground,datum,s,sign,strength,rng,low){
 const p=track.sample(s),c=Math.cos(p.yaw),sn=Math.sin(p.yaw),seed=23*rng();
 const length=32+22*rng(),depth=20+21*rng(),foot=track.width+3+4.4*rng();
 const cols=low?21:37,rows=low?8:14,stride=rows+1;
 const side=sign*(rng()-.53)*.41,angle=(rng()-.5)*.53;
 const rise=strength*(.72+.63*rng()),bank=.27+.27*rng();
 const points=[],indices=[];
 const position=(u,v)=>{
  const a=u*length,b=(foot+depth*v)*sign;
  return [p.x+sn*a+c*b,p.z+c*a-sn*b];
 };
 const [cx,cz]=position(0,.38),centre=ground(cx,cz);
 if(!Number.isFinite(centre)||Math.abs(centre-p.y)>14||datum.near(cx,cz).d<track.width+7)return null;
 let highest=0;
 for(let i=0;i<=cols;i++){
  const u=i/cols*2-1;
  for(let j=0;j<=rows;j++){
   const v=j/rows,[x,z]=position(u,v);
   const base=ground(x,z),margin=datum.near(x,z).d-track.width;
   const grain=scallop(x,z,seed),chip=scallop(z*1.28,-x*1.4,seed*.41);
   const edge=ramp(.98,.61,Math.abs(u))*ramp(.015,.217,v)*ramp(.98,.65,v)*ramp(5.3,10.1,margin);
   const strand=u+side+angle*v+.071*Math.sin(5.7*v+seed)+.032*grain;
   const fork=Math.abs(strand-.09-.31*(1-v)**2);
   const incision=1-ramp(.014,.075+.083*(1-v),Math.min(Math.abs(strand),fork*1.38));
   const front=v-bank-.138*grain-.08*chip-.16*Math.abs(u);
   const ledge=ramp(-.075,.038,front)*ramp(.39,.06,front);
   const bars=.33*(1-ramp(.09,.27,Math.abs(strand)))+.49*ledge;
   const height=rise*edge*(.64+bars+.25*grain+.14*chip)*(1-.82*incision);
   const y=base+height-.086-(1-edge)*.62;
   highest=Math.max(highest,y-base);
   points.push({x,y,z,base,margin,incision,ledge,grain,edge});
   if(!i||!j)continue;
   const a=(i-1)*stride+j-1,b=a+stride,d=a+1,e=b+1;
   if(Math.min(points[a].margin,points[b].margin,points[d].margin,points[e].margin)<4.15){
    // At tight bends a compact-tier quad can span the entire shoulder
    // blend. A shared corner on a clipped quad is an open perimeter, so
    // bury it even if the adjacent retained triangle had a high lobe.
    for(const k of [a,b,d,e]){
     const point=points[k];
     point.y=Math.min(point.y,point.base-.70);
    }
    continue;
   }
   if(sign>0)indices.push(a,b,d,b,e,d);
   else indices.push(a,d,b,b,d,e);
  }
 }
 if(highest<.25)return null;
 function lift(x,z){
  const i=((x-p.x)*sn+(z-p.z)*c+length)*cols/(2*length);
  const j=(((x-p.x)*c-(z-p.z)*sn)*sign-foot)*rows/depth;
  if(i<0||j<0||i>=cols||j>=rows)return -Infinity;
  const a=Math.floor(i)*stride+Math.floor(j),b=a+stride,u=i%1,v=j%1;
  if(Math.min(points[a].margin,points[b].margin,points[a+1].margin,points[b+1].margin)<4.15)return -Infinity;
  return u+v<=1?points[a].y*(1-u-v)+points[b].y*u+points[a+1].y*v:
   points[b+1].y*(u+v-1)+points[b].y*(1-v)+points[a+1].y*(1-u);
 }
 return {points,indices,position,lift,s,sign,seed,yaw:p.yaw};
}

export function redMesaPiedmont({track,datum,ground,low=false}){
 const patches=[],columns=new Map(),grandTour=track.layout==='grand';
 for(const [start,end,relief,cover] of grandTour?grand:classic)for(const sign of [-1,1]){
  const rng=random(19371+start*791+sign*719);
  for(let s=start+22+34*rng();s<Math.min(end,track.length);s+=61+56*rng()){
   // Exposed ledges, utility lots and the mine cut are deliberately open.
   if(grandTour&&((s>4870&&s<5290)||(s>5980&&s<6420))||!grandTour&&s>1330&&s<1470)continue;
   const fan=formFan(track,ground,datum,s,sign,relief,rng,low);
   if(!fan)continue;
   fan.cover=cover;
   const ids=new Set(fan.points.map(q=>cellKey(q.x,q.z)));
   for(const id of ids){
    if(!columns.has(id))columns.set(id,[]);
    columns.get(id).push(fan);
   }
   patches.push(fan);
  }
 }
 // Use exactly the same diagonal as the rendered triangles. Roots, chips
 // and the original near-shoulder shrubs share this height query.
 function surface(x,z){
  let h=ground(x,z);
  for(const fan of columns.get(cellKey(x,z))??[])h=Math.max(h,fan.lift(x,z));
  return h;
 }
 return {patches,surface};
}

export function piedmontBatches(T,group,environment,field){
 const pigment=surveySurface(group);
 const material=group.children.find(o=>o.name==='Sedimentary benches / varnished caprock')?.material;
 if(!pigment||!material)return [];
 const chunks=new Map();
 for(const fan of field.patches){
  const [cx,cz]=fan.position(0,.4),id=cellKey(cx*.28,cz*.28);
  if(!chunks.has(id))chunks.set(id,{p:[],c:[],i:[],v:[],r:[],weight:[]});
  const {p,c,i,v,r,weight}=chunks.get(id),first=p.length/3;
  for(const k of fan.indices)i.push(first+k);
  for(const {x,y,z,base,incision,ledge,grain,edge} of fan.points){
   const bed=pigment(x,z),t=ramp(.008,.62,y-base),silt=t*incision;
   const shade=1+t*(.08*grain-.13*ledge-.14*incision+.05*edge);
   p.push(x,y,z);
   c.push(bed.r*shade,bed.g*shade*(1-.07*ledge*t),bed.b*shade*(1-.115*ledge*t));
   v.push(bed.curvature*(1-t)+t*(.27*incision-.31*ledge+.055*grain));
   r.push(Math.max(bed.channel,silt*.68),Math.max(bed.deposit,t*(1-.65*ledge)*.81));
   weight.push(t);
  }
 }
 const meshes=[],floor=new T.Vector3(),direction=new T.Vector3();
 for(const {p,c,i,v,r,weight} of chunks.values()){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setAttribute('landformCurvature',new T.Float32BufferAttribute(v,1));
  g.setAttribute('arroyos',new T.Float32BufferAttribute(r,2));
  g.setAttribute('ridgeLight',new T.Uint8BufferAttribute(new Uint8Array(r.length).fill(255),2,true));
  g.setIndex(i);g.computeVertexNormals();g.computeBoundingSphere();
  const normal=g.attributes.normal,{ground}=environment;
  for(let k=0;k<weight.length;k++)if(weight[k]<1){
   const x=p[3*k],z=p[3*k+2];
   floor.set(ground(x-.5,z)-ground(x+.5,z),1,ground(x,z-.5)-ground(x,z+.5)).normalize();
   floor.lerp(direction.fromBufferAttribute(normal,k),weight[k]).normalize();
   normal.setXYZ(k,floor.x,floor.y,floor.z);
  }
  const mesh=new T.Mesh(g,material);
  mesh.name='Red Mesa / branching debris toes';mesh.receiveShadow=true;
  group.add(mesh);meshes.push(mesh);
 }
 return meshes;
}

// Rooted desert cohorts follow intermittent water and shelter. The highest
// exposed ribs keep broken red beds, the finer lower faces take woody scrub
// and the mouth of the channel carries shorter grass and jointed ephedra.
export function piedmontCommunities({track,datum,low},field,existing=[]){
 const {patches,surface}=field;
 const plants=[],cells=new Map();
 const key=(x,z)=>Math.floor(x/3)+4096*Math.floor(z/3);
 function occupied(x,z,r,force=false){
  const index=key(x,z);
  if(!force)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   if(cells.get(index+i+j*4096)?.some(p=>(p.x-x)**2+(p.z-z)**2<(r+p.r)**2))return true;
  }
  const bucket=cells.get(index)??[];
  bucket.push({x,z,r});cells.set(index,bucket);return false;
 }
 for(const row of existing)occupied(row.x,row.z,Math.min(1.47,row.height*.37),true);
 for(const fan of patches){
  const rand=random(Math.round(fan.seed*13071)+1273);
  function place(x,z,species,h,variant,bearing,aspect){
   const stone=species==='stone'||species==='talus';
   if(datum.near(x,z).d<track.width+4.7+h*(stone?.77:.84))return;
   const e=stone?.31*h:.53,dx=(surface(x+e,z)-surface(x-e,z))/(2*e);
   const dz=(surface(x,z+e)-surface(x,z-e))/(2*e);
   const grade=Math.hypot(dx,dz);
   if(grade>(stone?1.19:species==='juniper'?.65:.95))return;
   const r=Math.min(1.48,stone?.18*h:species==='juniper'?.46*h:.095+.27*h);
   if(occupied(x,z,r))return;
   const shade=palette[species],color=shade[Math.floor(rand()*3)];
   // The measured stones have the underside at zero. Sink past the
   // lowest point to seat a patch of uneven underside on the slope.
   const settle=stone?h*(.15+.11*grade):
    species==='grass'?.026:.035+.086*grade;
   plants.push({x,z,y:surface(x,z)-settle,dx,dz,height:h,species,variant,color,yaw:bearing,aspect});
  }
  const ledges=2+Math.floor(3*rand());
  for(let k=0;k<ledges;k++){
   const u=(rand()-.5)*1.50,v=.18+.33*rand(),yaw=fan.yaw+(rand()-.5)*1.23;
   const cobbles=9+Math.floor(12*rand());
   for(let i=0;i<cobbles;i++){
    const spread=rand(),along=(rand()+rand()-1)*(.11+.21*spread),flow=(rand()-.56)*.38;
    const [x,z]=fan.position(u+along,v+flow);
    const scan=i===0||i===3&&k%2===0;
    const size=scan?1.5+rand()**1.3*3.25:(.17+1.83*rand()**2)*(1-.55*spread);
    const angle=yaw+(rand()-.5)*(.85+spread),aspect=.87+.27*rand();
    const which=Math.floor(rand()*4);
    if(low&&!scan&&size<.72)continue;
    place(x,z,scan?'stone':'talus',size,which,angle,aspect);
   }
  }
  const colonies=2+Math.floor(fan.cover*4.1);
  for(let k=0;k<colonies;k++){
   const u=rand()*1.68-.84,v=.04+rand()**1.38*.57;
   const older=rand()<.28*fan.cover,span=.07+.15*rand(),stems=9+Math.floor(rand()*13);
   for(let i=0;i<stems;i++){
    const [x,z]=fan.position(u+(rand()+rand()-1)*span,v+(rand()+rand()-1)*.23);
    const choose=rand(),species=older&&!i?'juniper':i<2||choose<.27?'scrub':choose<.48?'tea':'grass';
    const height=species==='juniper'?2.75+2.15*rand():species==='scrub'?.61+1.06*rand():
      species==='tea'?.49+.68*rand():.28+.43*rand();
    const variant=Math.floor(rand()*3),yaw=rand()*tau,aspect=.79+.37*rand();
    if((low&&i>6)||rand()>.49+fan.cover*.49)continue;
    place(x,z,species,height,variant,yaw,aspect);
   }
  }
 }
 // The narrow cut does not always have room for a whole depositional fan.
 // Fine material still collects in the concave foot, including sections of
 // Claron sandstone raised independently of the original survey.
 for(const [start,end,,cover] of track.layout==='grand'?grand:classic)for(const side of [-1,1]){
  const rng=random(93271+start*73+side*197);
  for(let s=start+7+rng()*18;s<Math.min(end,track.length);s+=17+32*rng()){
   const p=track.sample(s),sn=Math.sin(p.yaw),c=Math.cos(p.yaw);
   let bed;
   for(let k=0;k<6;k++){
    const d=side*(track.width+5.1+13*rng()**1.62);
    const x=p.x+d*c,z=p.z-d*sn,h=surface(x,z);
    const near=surface(x-2*c,z+2*sn),far=surface(x+2*c,z-2*sn);
    const score=(near+far-2*h)*.28-.069*Math.abs(near-far)+rng()*.32;
    if(Math.abs(p.y-h)<8.6&&(!bed||score>bed.score))bed={x,z,score};
   }
   if(!bed||rng()>.58+.3*cover+bed.score)continue;
   const age=rng(),angle=p.yaw+side*(rng()-.5)*.88;
   const length=4+8*rng(),count=11+Math.floor(16*cover);
   for(let i=0;i<count;i++){
    const u=(rng()+rng()-1)*length,v=(rng()+rng()-1)*4.4;
    const x=bed.x+sn*u+c*v,z=bed.z+c*u-sn*v;
    const sel=rng(),species=sel<.33?'talus':sel<.57?'grass':sel<.77?'tea':i===1&&age>.72?'juniper':'scrub';
    const h=species==='juniper'?2.2+rng()*1.8:species==='scrub'?.57+1.21*rng():
     species==='grass'?.27+.45*rng():species==='tea'?.37+.73*rng():.14+1.19*rng()**1.4;
    const variant=Math.floor(rng()*(species==='talus'?4:3));
    const yaw=species==='talus'?angle+(rng()-.5)*.91:rng()*tau,aspect=.83+.31*rng(),keep=rng();
    if(low&&keep>.52||datum.near(x,z).d<track.width+4.35+h*.8)continue;
    const dx=surface(x+.5,z)-surface(x-.5,z),dz=surface(x,z+.5)-surface(x,z-.5),grade=Math.hypot(dx,dz);
    if(grade>(species==='talus'?1.3:species==='juniper'?.63:.96))continue;
    if(occupied(x,z,species==='talus'?.25*h:.085+.31*h))continue;
    const settle=species==='talus'?h*(.12+.08*grade):.041+.038*grade;
    plants.push({x,y:surface(x,z)-settle,z,dx,dz,variant,height:h,aspect,yaw,
     species,color:palette[species][Math.floor(keep*3)]});
   }
  }
 }
 return plants;
}

const coarse=new URL('./scree-low.bin.gz',import.meta.url);
const detailed=new URL('./scree.bin.gz',import.meta.url);
export function decodeScree(T,bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),parts=[];
 let offset=0;
 for(let k=0;k<4;k++){
  if(offset+4>bytes.length)throw Error('Missing alluvial stone');
  const size=view.getUint32(offset,true);
  offset+=4;
  if(size<20||offset+size>bytes.length)throw Error('Incomplete alluvial scan');
  parts.push(decodeOutcrop(T,bytes.buffer.slice(bytes.byteOffset+offset,bytes.byteOffset+offset+size)));
  offset+=size;
 }
 if(offset!==bytes.length)throw Error('Unexpected alluvial stone data');
 return parts;
}

export async function piedmontRocks(T,scans,low,wet){
 const levels=await Promise.all((low?[coarse]:[detailed,coarse]).map(async url=>
  decodeScree(T,await vehicleStream(url,32768))));
 const material=scans[0].material.clone();
 material.roughness=wet?.82:.96;
 material.envMapIntensity=wet?.37:.49;
 material.aoMapIntensity=.64;
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    vec3 captured=texture2D(map,vMapUv).rgb;
    float luminance=dot(captured,vec3(.2126,.7152,.0722));
    // Regrade the dark Karoo varnish into the iron-rich local parent
    // rock. Keep the spatial reflectance and the original PBR charts.
    float value=.29+.71*sqrt(clamp(1.56*luminance,0.,1.));
    diffuseColor.rgb*=vec3(value*.95,value*.82,value*.69)+captured*.16;`);
 };
 material.customProgramCacheKey=()=> 'Red Mesa / outwash iron';
 // Four measured blocks, with Blender-decimated sub-metre fragments. The
 // atlas, material and UVs are shared across the change in grain size.
 return scans.flatMap(({geometry},variant)=>[
  {species:'talus',variant,radius:.72,height:1,lod:levels.map(tier=>[{geo:tier[variant],material}])},
  {species:'stone',variant,radius:.72,height:1,lod:levels.map((tier,i)=>[{geo:i||low?tier[variant]:geometry,material}])}
 ]);
}
