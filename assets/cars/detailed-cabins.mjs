import {cabinSurface} from './optical-materials.mjs';
import {cabinIslands,cabinMeshKit,cabinSubset} from './cabin-mesh-kit.mjs';
import {buildCabinSeats} from './cabin-seat-shells.mjs';
import {buildCabinInstruments} from './cabin-instruments.mjs';

const cache=new WeakMap();

function replaceDonorIsland(model,slot,{min,max}) {
 const side=min[0]>0||max[0]<0;
 const width=max[0]-min[0];
 if(model==='f40'&&slot===6)return side&&width<.101&&min[1]>.27&&min[1]<.29&&max[1]>.80&&max[1]<.82;
 if(model==='chiron'&&slot===4&&min[0]>.35&&max[0]<.44&&min[2]>.76&&max[2]<.815&&min[1]>.751&&max[1]<.841)return true;
 if(model==='chiron'&&slot===4&&min[0]>-.014&&max[0]<.021&&min[1]>.65&&max[1]<.807&&
    min[2]>.594&&max[2]<.787&&max[2]-min[2]<.005)return true;
 if(model==='chiron'&&slot===5)return min[0]>.237&&min[0]<.249&&max[0]>.52&&max[0]<.54&&
   min[1]>.806&&max[1]<.873&&min[2]>.690&&max[2]<.815;
 if(!side||width<.41)return false;
 if(model==='f40'){
  if(slot===21)return min[1]<.25&&max[1]>.83&&max[2]<.366;
  return min[1]>.22&&min[1]<.26&&max[1]>.94&&max[1]<1.01&&max[2]>.39&&max[2]<.43;
 }
 return min[2]>-.267&&max[2]<.50&&((min[1]>.245&&min[1]<.281&&max[1]<.46)||
  (min[1]>.385&&min[1]<.413&&max[1]>1.071&&max[1]<1.11));
}

// Replace the original seat parts and belt webbing while retaining the door trims, deck,
// steering wheel and hardpoints, including the original glass mesh.
export function refitDetailedCabin(T,model,parts){
 const selected=model==='f40'?new Set([5,6,21]):new Set([4,5]);
 return parts.map(([original,slot])=>{
  if(!selected.has(slot))return [original,slot];
  const kept=[];let changed=false;
  const {islands}=cabinIslands(original),positions=original.attributes.position;
  for(const island of islands){
   if(replaceDonorIsland(model,slot,island)){changed=true;continue;}
   const bridge=model==='chiron'&&slot===5&&island.min[0]>-.048&&island.max[0]<.053&&
    island.min[2]>.39&&island.min[2]<.43&&island.max[2]>1.1;
   for(let i=0;i<island.triangles.length;i+=3){
    const a=island.triangles[i],b=island.triangles[i+1],c=island.triangles[i+2];
    const inside=bridge&&[a,b,c].every(j=>positions.getZ(j)>.539&&positions.getZ(j)<.931);
    if(inside)changed=true;
    else kept.push(a,b,c);
   }
  }
  if(changed&&!kept.length)return null;
  return [changed?cabinSubset(T,original,kept):original,slot];
 }).filter(Boolean);
}

function windowLip(T,kit,model,parts){
 const slot=model==='f40'?10:11;
 for(const [geometry,key] of parts){
  if(key!==slot)continue;
  const {islands,point,remap}=cabinIslands(geometry);
  for(const {min,max,triangles} of islands){
   if(min[1]<.74||max[2]<.33||max[2]>.57||min[2]>-.32||Math.min(Math.abs(min[0]),Math.abs(max[0]))<.52)continue;
   const side=Math.sign(min[0]),edges=new Map();
   for(let i=0;i<triangles.length;i+=3){
    const t=triangles.slice(i,i+3).map(j=>remap[j]);
    if(model==='chiron'){
     // The Chiron pane is a closed shell. Consider only the outward pane
     // sheet when finding its boundary, omitting the bevel and inner sheet.
     const [p,q,r]=t.map(j=>new T.Vector3(...point[j]));
     if(q.sub(p).cross(r.sub(p)).normalize().x*side<.54)continue;
    }
    for(let j=0;j<3;j++){
     const a=t[j],b=t[(j+1)%3],c=t[(j+2)%3];
     if(a===b||b===c||a===c)continue;
     const tag=[Math.min(a,b),Math.max(a,b)].join('/');
     if(edges.has(tag))edges.get(tag).shared=true;
     else edges.set(tag,{a,b,c,shared:false});
    }
   }
   for(const {a,b,c,shared} of edges.values()){
    if(shared)continue;
    const p=new T.Vector3(...point[a]),q=new T.Vector3(...point[b]),r=new T.Vector3(...point[c]);
    const tangent=q.clone().sub(p).normalize();
    const interior=r.sub(p).addScaledVector(tangent,-r.dot(tangent)).normalize();
    if(interior.lengthSq()<.5)continue;
    const inward=new T.Vector3().crossVectors(tangent,interior).normalize();
    if(inward.x*side>0)inward.negate();
    const bottom=Math.min(p.y,q.y)<min[1]+.062;
    const points=[];
    for(const v of [p,q])for(const [edge,depth] of [[-.001,.003],[.002,.008],[bottom?.010:.006,.011]]){
     points.push(...v.clone().addScaledVector(interior,edge).addScaledVector(inward,depth).toArray());
    }
    kit.append('seal',points,[0,3,1,1,3,4,1,4,2,2,4,5]);
   }
  }
 }
}

function materialsFor(T,model){
 const vintage=model==='f40';
 function surface(name,color,roughness,metalness=0,emissive=0){
  return new T.MeshStandardMaterial({name,color,roughness,metalness,emissive,emissiveIntensity:.08,
   side:T.DoubleSide,envMapIntensity:metalness>.5?.63:.37});
 }
 const materials={
  shell:surface(vintage?'Thin composite seat shells':'Satin composite seat backs',vintage?0x282622:0x282c31,.64,.08),
  bolster:surface(vintage?'Crimson brushed seat bolsters':'Hand-shaped saddle leather',vintage?0x942629:0x70543d,vintage?.89:.62),
  insert:surface(vintage?'Crimson cloth cushion inserts':'Warm saddle seat centre panels',vintage?0xb2393a:0x866544,vintage?.93:.71),
  eyelet:surface('Recessed black seat ferrules',0x202124,.84,.03),
  seam:surface(vintage?'Dark red piping':'Warm saddle piping',vintage?0x70201f:0x695037,.79),
  padSeam:surface(vintage?'Recessed cloth seams':'Leather double seams',vintage?0x86282a:0x70533d,.82),
  rail:surface('Satin steel seat rails',0x7b7971,.53,.53),
  belt:surface('Woven road restraint webbing',0x2b2829,.90,.015),
  dial:surface('Recessed instrument faces',0x171b1b,.67,.025),
  bright:surface(vintage?'Turned instrument and gate metal':'Turned aluminium controls',vintage?0x99917e:0xacb6bd,.36,.72),
  marks:surface('Instrument graduations',vintage?0xe2dfc4:0xbbd8eb,.64,.04,vintage?0x887f64:0x8ca9ba),
  badge:surface('Instrument and console inlays',vintage?0xabbbad:0x8eafc7,.50,.35),
  needle:surface('Analogue parked needles',vintage?0xd15437:0xe8e4d5,.60,.04,0x6d4730),
  console:surface('Padded cabin spine',0x574838,.68,.09),
  fascia:surface('Saddle console leather',0x57493e,.79),
  visor:surface('Instrument binnacle wrapped in leather',0x222529,.84),
  seal:surface('Flocked glass inner channels',0x202023,.91,.02),
 };
 cabinSurface(materials.bolster,model+'-raised-seat-bolster',{nap:vintage?.24:.038,scale:vintage?161:195});
 cabinSurface(materials.insert,model+'-separated-seat-pad',{nap:vintage?.26:.037,scale:vintage?190:208});
 cabinSurface(materials.fascia,model+'-console-leather',{nap:.035,scale:175});
 cabinSurface(materials.visor,model+'-visor-leather',{nap:.026,scale:181});
 return materials;
}

export function mountDetailedCabin(T,model,parent,parts){
 if(!cache.has(T))cache.set(T,new Map());
 const variants=cache.get(T);
 if(!variants.has(model)){
  const kit=cabinMeshKit(T);
  const materials=materialsFor(T,model);
  buildCabinSeats(T,kit,model);
  const gauges=buildCabinInstruments(T,kit,model);
  windowLip(T,kit,model,parts);
  const sample=kit.build(materials,model==='f40'?'F40':'Chiron');
  variants.set(model,{shell:sample,gauges,needle:materials.needle});
 }
 const {shell,gauges,needle}=variants.get(model);
 for(const {geometry,material,name} of shell){
  const mesh=new T.Mesh(geometry,material.clone());
  mesh.material.onBeforeCompile=material.onBeforeCompile;
  mesh.material.customProgramCacheKey=material.customProgramCacheKey;
  mesh.name=name;mesh.receiveShadow=true;
  parent.add(mesh);
 }
 for(const {geometry,x,y,z,range,sweep,name} of gauges){
  const mesh=new T.Mesh(geometry,needle.clone());
  mesh.position.set(x,y,z);mesh.name=name;
  Object.assign(mesh.userData,{range,sweep});
  parent.add(mesh);
 }
}
