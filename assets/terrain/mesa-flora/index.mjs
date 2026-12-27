import {registerTrunks} from '../../../src/world/solid-trunks.mjs';
// Photo-derived Plateau vegetation, placed in distinct communities along the circuit.
import {decodeCoastalGeometry,coastalTexture} from '../coastal-scans.mjs';
import {standTransitions} from '../../../src/world/stand-transition.mjs';
import {screeCommunitySites,riparianUnderstory} from './communities.mjs';
import {riverPlantSites} from './river-sites.mjs';
import {loadJunipers} from './juniper.mjs';
import {ephedraModels} from './ephedra.mjs';
import {washGuilds} from './wash-guilds.mjs';

const root=new URL('./',import.meta.url);
const range={scrub:145,grass:68,wood:63};
const nearTier={scrub:28,grass:18,wood:23};
const palettes={
 scrub:[0xc5cbb8,0xd1d2ba,0xc3cabe,0xddd2b7,0xd5d7c3],
 grass:[0xdfc596,0xd2bb89,0xbeb18d,0xe1cd9e,0xcac7a0],
 wood:[0xc9b299,0xa99d8b,0xa9977c]
};
const stages=[
 // Open sandstone apron, drainage fan, sheltered lee, and open overlook.
 { a:6,b:142,pace:15,scatter:.83,depth:43,shrubs:5,grass:10 },
 { a:145,b:305,pace:11,scatter:.91,depth:68,shrubs:7,grass:14 },
 { a:308,b:473,pace:14,scatter:.91,depth:86,shrubs:6,grass:10 },
 { a:477,b:648,pace:17,scatter:.69,depth:108,shrubs:5,grass:8 }
];
// Small pockets upstream of the wash, on alternate sides of the visible cuts.
const pockets=[
 [14,-1,11.5,0],[29,-1,16,0],[42,1,12.9,0],[62,-1,12.8,0],
 [82,1,14.3,0],[108,1,13.3,0],[128,-1,15.4,0],[174,-1,15.5,1],
 [251,-1,14,1],[294,1,12.7,1],[332,1,15.7,2],[419,-1,13.2,2],
 [477,-1,16.9,3],[507,1,14.7,3],[574,1,15.3,3],[613,-1,12.7,3]
];
const communities=[
 // Upper river meanders, canyon narrows, sheltered bench pockets, exposed
 // mesa, eroded return, then the wet foot of the alluvial fan.
 {a:650,b:760,pace:25,depth:73,bank:1.6,scrub:8,grass:14,grade:.56},
 {a:760,b:1120,pace:38,depth:36,bank:.3,scrub:5,grass:8,grade:.47},
 {a:1120,b:1350,pace:28,depth:54,bank:.7,scrub:7,grass:12,grade:.52},
 {a:1350,b:1660,pace:48,depth:62,bank:.15,scrub:5,grass:5,grade:.59},
 {a:1660,b:2160,pace:31,depth:56,bank:.6,scrub:6,grass:11,grade:.51},
 {a:2160,b:Infinity,pace:23,depth:83,bank:1.5,scrub:8,grass:16,grade:.59}
];
const infill=[
 {a:18,b:131,pace:18,depth:42,bank:1,scrub:6,grass:9,grade:.53},
 {a:152,b:263,pace:19,depth:74,bank:1.4,scrub:8,grass:10,grade:.45},
 {a:316,b:415,pace:20,depth:55,bank:1.25,scrub:7,grass:12,grade:.50},
 {a:475,b:648,pace:20,depth:61,bank:.50,scrub:7,grass:12,grade:.62}
];
const randomSource=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const between=(a,b,r)=>a+(b-a)*r;

export function mesaPlantSites({track,ground,near,low=false}){
 const rnd=randomSource(24531149),rows=[],stems=new Map();
 function room(x,z,spacing){
  const xi=Math.floor(x/3),zi=Math.floor(z/3);
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
   for(const s of stems.get((xi+a)+65536*(zi+b))||[]){
    if((x-s[0])**2+(z-s[1])**2<Math.max(s[2],spacing)**2)return false;
   }
  }
  const key=xi+65536*zi,cell=stems.get(key)??[];
  cell.push([x,z,spacing]);
  stems.set(key,cell);
  return true;
 }
 function plant(species,x,z,base,moist,site){
  const h=near(x,z);
  if(!h||h.d<(site?9.15:8.5)||h.d>120)return false;
  if(site?Math.abs(h.s-site.s)>29:h.s<0||h.s>650)return false;
  const terrain=ground(x,z);
  if(!Number.isFinite(terrain)||terrain<h.y-(h.d>30?21:8.4))return false;
  const dx=(ground(x+.55,z)-ground(x-.55,z))/1.10,dz=(ground(x,z+.55)-ground(x,z-.55))/1.10;
  const grade=Math.hypot(dx,dz),maxGrade=site?site.grade*(species==='grass'?1.16:1):species==='scrub'?1.08:species==='wood'?.90:1.24;
  if(site&&(Math.abs(terrain-site.y)>3.3||terrain-h.y>17))return false;
  const height=species==='scrub'?between(.7,1.6,Math.min(1,(rnd()**1.3)*base+(moist?.22:.07))):
   species==='grass'?between(.35,.8,Math.min(1,(rnd()**1.55)*base+(moist?.16:.02))):between(.11,.24,rnd())*base;
  if(grade>maxGrade||!room(x,z,species==='scrub'?1.04+height*.43:species==='wood'?1.12:.39+height*.21))return false;
  const variant=species==='wood'?0:(rnd()*3)|0;
  // Only the root's own few centimetres need to cross the soil line.
  const y=terrain-(species==='wood'?.03:.018)-(site?Math.min(height*.12,.032+grade*.065):0);
  rows.push({species,x,y,z,dx,dz,height,variant,s:h.s,d:h.d,yaw:rnd()*2*Math.PI,
   aspect:between(.80,1.18,rnd()),color:palettes[species][Math.floor(rnd()*palettes[species].length)]});
  return true;
 }
 function cluster(station,side,offset,stage,wide,pocket=false){
  const p=track.sample(station),x=p.x+Math.cos(p.yaw)*offset*side,z=p.z-Math.sin(p.yaw)*offset*side;
  const lower=near(x,z),base=ground(x,z);
  // A ledge in the direction of the key light keeps the sheltered talus out
  // of full sun. The low alluvial floor also supports thicker pockets.
  const shade=[5,12,23].some(d=>ground(x-.78*d,z-.34*d)>base+.53*d+.35);
  const moist=shade||pocket||stage.a===145&&lower&&base<=lower.y+.4;
  const volume=wide?2:pocket?1.22:1;
  const n=stage.shrubs+(wide||moist?3:0),tufts=stage.grass+(moist?5:0);
  const familyScale=between(.69,1.05,rnd()),angle=rnd()*Math.PI*2;
  let bushes=0;
  for(let i=0;i<n*3&&bushes<n;i++){
   const a=angle+i*2.39996+(rnd()-.5)*.42,r=between(.45,5.6*volume,Math.sqrt(rnd()));
   if(plant('scrub',x+Math.cos(a)*r,z+Math.sin(a)*r,familyScale,moist))bushes++;
  }
  const d=angle+1.7,clumpX=x+2.8*Math.cos(d),clumpZ=z+2.8*Math.sin(d);
  let grass=0;
  for(let i=0;i<tufts*2&&grass<tufts;i++){
   const a=angle+i*2.39996+(rnd()-.5)*.62,r=between(.4,(i%3?3.35:6.8)*volume,Math.sqrt(rnd()));
   if(plant('grass',clumpX+Math.cos(a)*r,clumpZ+Math.sin(a)*r,familyScale,moist))grass++;
  }
  if(offset<36&&rnd()<.31)plant('wood',x+between(-1.4,1.4,rnd()),z+between(-1.8,1.8,rnd()),1,moist);
 }
 for(const [s,side,d,stage] of pockets)cluster(s,side,d,stages[stage],false,true);
 for(const stage of stages)for(const side of [-1,1]){
  let s=stage.a+between(1,stage.pace,rnd());
  while(s<stage.b){
   if(rnd()<stage.scatter){
    cluster(s,side,between(10.0,27.6,rnd()**1.55),stage,false);
    if(rnd()<(stage.a===145?.57:.35))cluster(s,side,between(34,stage.depth,rnd()),stage,true);
   }
   s+=stage.pace*between(.60,1.68,rnd());
  }
 }
 // Rain collects in shallow incisions between the road and the cliffs.
 // Use local concavity and slope to avoid uniformly seeding the exposed fans.
 for(let s=18;s<648;s+=5+11*rnd()){
  for(const side of [-1,1]){
   let best=null;
   const p=track.sample(s);
   for(let i=0;i<7;i++){
    const d=side*(27+76*rnd()),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    const c=ground(x,z),rise=ground(x+6,z)+ground(x-6,z)+ground(x,z+6)+ground(x,z-6)-4*c;
    if(rise<.24||rise>6||c>p.y+29||c<p.y-15)continue;
    if(!best||rise>best.rise)best={x,z,rise};
   }
   if(!best)continue;
   for(let i=0;i<9;i++){
    const a=2.4*i,r=9*Math.sqrt(rnd());
    plant('scrub',best.x+Math.cos(a)*r,best.z+Math.sin(a)*r,1.31,true);
   }
  }
 }
 // Seed irregular bands along the banks and low ledges of actual drainages.
 // Scores look across the slope; a uniform road cross-section scores poorly
 // and steep unvegetated faces remain clear even when close to a dense wash.
 function bestBank(s,side,zone){
  let best;
  for(let j=0;j<12;j++){
   const station=s+(rnd()-.5)*21,off=side*between(13,zone.depth,rnd()**1.24);
   const p=track.sample(station),c=Math.cos(p.yaw),d=Math.sin(p.yaw);
   const x=p.x+c*off,z=p.z-d*off,h=near(x,z);
   if(!h||Math.abs(h.s-s)>25||h.d<11)continue;
   const y=ground(x,z),elevation=y-h.y;
   if(elevation>15||elevation<-18)continue;
   const uphill=ground(x+4*c,z-4*d),downhill=ground(x-4*c,z+4*d);
   const fore=ground(x+4*d,z+4*c),back=ground(x-4*d,z-4*c);
   const grade=Math.hypot(uphill-downhill,fore-back)/8;
   if(grade>zone.grade)continue;
   const basin=uphill+downhill-2*y,flow=fore+back-2*y;
   const sheltered=basin>.16||flow>.24||elevation<-.8;
   const score=.5*rnd()+zone.bank*((sheltered?.54:0)+Math.min(.9,basin*.25))-
     grade*.62-Math.max(0,elevation-3)*.03;
   if(!best||score>best.score)best={s,x,y,z,grade:zone.grade,score,moist:sheltered,heading:p.yaw};
  }
  return best;
 }
 const originalRows=rows.length;
 for(const zone of [...infill,...communities]){
  const end=Math.min(zone.b,track.length-6);
  for(let s=zone.a+5;s<end;s+=zone.pace*between(.68,1.37,rnd())){
   const side=rnd()<.5?1:-1;
   for(const sign of [side,-side]){
    const site=bestBank(s,sign,zone);
    if(!site||site.score<.06||sign!==side&&rnd()>(site.moist?.57:.26))continue;
    const {x,z,moist,heading}=site,fx=Math.sin(heading),fz=Math.cos(heading);
    const length=4.8+7.4*rnd(),width=1.7+3.2*rnd(),scale=moist?1.15:.76;
    for(const species of ['scrub','grass']){
     const count=Math.round(zone[species]*(moist?1:.70));
     let placed=0;
     for(let j=0;j<count*3&&placed<count;j++){
      const slide=(rnd()-.5)*length*2,slip=(rnd()-.5)*width*2;
      if(plant(species,x+fx*slide+fz*slip,z+fz*slide-fx*slip,scale,moist,site))placed++;
     }
    }
    if(moist&&rnd()<.21)plant('wood',x+fz*.4,z-fx*.4,1.17,true,site);
   }
  }
 }
 return low?rows.filter((r,i)=>i<originalRows||r.species!=='grass'||i%5!==1):rows;
}
async function readAsset(filename){
 const response=await fetch(new URL(filename,root),{signal:AbortSignal.timeout(16000)});
 if(!response.ok)throw Error(filename+' HTTP '+response.status);
 return response;
}
async function unpack(T,path){
 const response=await readAsset(path);
 let bytes=await response.arrayBuffer();
 if(new Uint8Array(bytes,0,2)[0]===31){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  bytes=await new Response(stream).arrayBuffer();
 }
 return decodeCoastalGeometry(T,bytes);
}
const cache=new WeakMap();
export function loadPlants(T,file,low){
 let packs=cache.get(T);
 if(!packs)cache.set(T,packs=new Map());
 const key=file+':'+low;
 if(packs.has(key))return packs.get(key);
 const suffix=low?'-low':'';
 const task=(async()=>{
  const inventory=await (await readAsset(file)).json();
  return Promise.all(Object.entries(inventory).map(async ([species,forms])=>{
   const [map,normalMap]=await Promise.all([
    coastalTexture(T,'mesa-flora/'+species+'-color'+suffix+'.webp'),coastalTexture(T,'mesa-flora/'+species+'-normal'+suffix+'.webp',false)
   ]);
   map.anisotropy=low?4:8;
   const makeMat=cutout=>new T.MeshStandardMaterial({
    map,normalMap,roughness:species==='wood'?.91:.88,normalScale:new T.Vector2(.47,-.47),
    alphaTest:cutout?(species==='grass'?.22:.25):0,alphaToCoverage:cutout,side:cutout?T.DoubleSide:T.FrontSide,
    envMapIntensity:.53,forceSinglePass:true
   });
   const materials=[makeMat(false),makeMat(true)];
   // A thin leaf transmits diffuse skylight from the opposite side. Preserve
   // sub-pixel branch coverage when the source leaf mask enters a coarser mip.
   const leaves=materials[1];
   leaves.color.setRGB(...(species==='grass'?[1.22,1.17,1.10]:
    species==='river'?[.96,1.59,.83]:[1.54,1.73,1.28]));
   leaves.customProgramCacheKey=()=>'mesa-leaf-bounce-'+species;
   leaves.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader
     .replace('#include <alphatest_fragment>',`float leafMip=smoothstep(5.,47.,length(vViewPosition));
      diffuseColor.a=clamp(diffuseColor.a*(1.+leafMip*.94),0.,1.);
      #include <alphatest_fragment>`)
     .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      vec3 leafLight=vec3(.0);
      #if NUM_DIR_LIGHTS > 0
       float scatter=.12+.68*max(.0,-dot(normal,directionalLights[0].direction));
       leafLight=directionalLights[0].color*scatter*.19;
      #endif
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*(leafLight+vec3(.108,.127,.139));`);
   };

   return Promise.all(forms.map(async (form,variant)=>({
    species,variant,height:form.height,radius:form.radius,
    lod:await Promise.all((low?[1]:[0,1]).map(lod=>Promise.all(form.parts.map(async part=>({
     geo:await unpack(T,part.lod[lod].file),material:materials[Number(part.cutout)]
    })))))
   })));
  })).then(groups=>groups.flat());
 })();
 packs.set(key,task);
 task.catch(()=>packs.delete(key));
 return task;
}
export async function plantMesa(T,parent,site){
 const {low=false}=site;
 const original=mesaPlantSites({...site,low:false});
 const overstory=riverPlantSites({...site,low:false});
 const understory=riparianUnderstory(site,overstory);
 const {rows,trees}=screeCommunitySites(site,[...original,...understory]);
 const wash=washGuilds(site,[...original,...understory,...rows,...trees,...overstory]);
 const models=await Promise.all([loadPlants(T,'geometry.json',low),loadJunipers(T,low)]);
 const base=low?original.filter((row,i)=>row.species!=='grass'||i%6!==1):original;
 const bank=low?understory.filter((_,i)=>i%3===0):understory;
 return mountPlantBatches(T,parent,[...base,...bank,...rows,...trees,...wash.rows],{
  low,ground:site.ground,models:[...models.flat(),...ephedraModels(T,low)],
  ranges:{...range,grass:low?56:83,juniper:low?135:211,tea:low?79:132},tiers:{...nearTier,juniper:48,tea:48}
 });
}

// A tuft often has several basal shoots beside its nominal pivot. Check the
// actual feet of each source shape against the final triangle field.
function rootSupports(T,form){
 if(form.species==='wood')return [];
 const parts=form.lod[0];
 const geo=(parts.find(part=>!part.material.alphaTest)??parts[0]).geo;
 const pos=geo.attributes.position;
 if(!geo.boundingBox)geo.computeBoundingBox();
 const minimum=geo.boundingBox.min.y,roots=[],extent=Math.min(form.radius*.47,form.height*.34);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i),r=Math.hypot(x,z);
  if(y>Math.max(0,minimum)+form.height*.066||r>extent)continue;
  const n=Math.floor(8*(Math.atan2(z,x)+Math.PI)/(2*Math.PI))%8;
  if(!roots[n]||r>roots[n].r)roots[n]={r,p:new T.Vector3(x,y,z)};
 }
 return roots.filter(Boolean).map(root=>root.p);
}
export async function mountPlantBatches(T,parent,rows,{
 file='geometry.json',label='Red Mesa sample / photographed plant communities',ranges=range,tiers=nearTier,low=false,models,ground
}={}){
 models??=await loadPlants(T,file,low);
 const rootGroup=new T.Group();
 rootGroup.name=label;
 parent.add(rootGroup);
 const up=new T.Vector3(0,1,0),normal=new T.Vector3(),rotation=new T.Quaternion(),temp=new T.Object3D(),contact=new T.Vector3();
 const tileSpan=48,index=(x,z)=>x+4096*z;
 const stands=standTransitions(T);
 const bins=models.map(form=>{
  const set=rows.filter(r=>r.species===form.species&&r.variant===form.variant);
  const roots=ground?rootSupports(T,form):[];
  const slots=set.map(r=>{
   const scale=r.height/form.height;
   temp.position.set(r.x,r.y,r.z);
   const follow=r.species==='wood'?.91:r.species==='grass'?.49:r.species==='river'||r.species==='juniper'?.06:.18;
   // Some riparian plantings already sit on surveyed footings and carry
   // no slope vector. Leave those upright (NaN would hide the entire tree).
   normal.set(-follow*(r.dx??0),1,-follow*(r.dz??0)).normalize();
   temp.quaternion.setFromUnitVectors(up,normal).multiply(rotation.setFromAxisAngle(up,r.yaw));
   temp.scale.set(scale*r.aspect,scale,scale*(1.05/r.aspect));
   temp.updateMatrix();
   let gap=0;
   for(const root of roots){
    contact.copy(root).applyMatrix4(temp.matrix);
    gap=Math.max(gap,contact.y-ground(contact.x,contact.z));
   }
   const sink=Math.min(gap+.001,r.height*(r.species==='grass'?.21:.13));
   if(roots.length){temp.position.y-=sink;temp.updateMatrix();}
   return {...r,center:new T.Vector3(r.x,temp.position.y+r.height*.48,r.z),radius:Math.max(r.height,form.radius*scale)*1.5,
    matrix:temp.matrix.clone(),tint:new T.Color(r.color)};
  });
  const draws=form.lod.map((parts,lod)=>parts.map(({geo,material},i)=>{
   const mesh=new T.InstancedMesh(geo,material,slots.length);
   mesh.name='Captured mesa '+form.species+' '+form.variant+(lod||low?' / mid field':' / roadside');
   if(!lod&&(form.species==='stone'||form.species==='talus')){
    mesh.userData.rockTransforms=visit=>{for(const s of slots)visit(s.matrix);};
   }
   if(!i&&!lod&&(form.species==='river'||form.species==='juniper'))registerTrunks(mesh,slots,null,form.species==='juniper'?'forked':'coppice');
   mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;mesh.receiveShadow=!low;
   mesh.castShadow=!low&&!lod&&form.species!=='grass';
   // A shrub at 28 m is only a few texels on a 192 px cube face.
   // Keep the nearby ring and tall crowns. Only skip distant understory
   // for the paint probe. The direct view uses both original tiers.
   if(lod&&['scrub','grass','wood','tea'].includes(form.species))mesh.userData.mesaDetail=true;
   rootGroup.add(mesh);
   if(i===0){
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(slots.length*3),3).setUsage(T.DynamicDrawUsage);
   }
   return mesh;
  }));
  for(const meshes of draws)for(let i=1;i<meshes.length;i++){
   meshes[i].instanceMatrix=meshes[0].instanceMatrix;
   meshes[i].instanceColor=meshes[0].instanceColor;
  }
  const range=ranges[form.species],split=tiers[form.species],width=Math.min(5,split*.20);
  const a=split-width,b=split+width;
  const paired=draws.length>1;
  if(paired)stands.fixed(draws[0],0,0,a,b);
  stands.fixed(draws.at(-1),paired?a:0,paired?b:0,range*.83,range);
  const tiles=new Map();
  for(const row of slots){
   const ix=Math.floor(row.x/tileSpan),iz=Math.floor(row.z/tileSpan),key=index(ix,iz);
   if(!tiles.has(key))tiles.set(key,[]);
   tiles.get(key).push(row);
  }
  return {...form,tiles,draws,range,a,b,paired,drivers:draws.map(group=>group[0]),n:[0,0]};
 });
 const last=new T.Vector3(Infinity,Infinity,Infinity),orientation=new T.Quaternion();
 const frustum=new T.Frustum(),frustumMatrix=new T.Matrix4(),sphere=new T.Sphere();
 function update(camera,pose){
  if(!camera?.position)return;
  stands.prepare(camera,pose);
  const pos=camera.position;
  if(last.distanceToSquared(pos)<4&&(!camera.quaternion||1-Math.abs(orientation.dot(camera.quaternion))<.0002))return;
  last.copy(pos);
  if(camera.quaternion)orientation.copy(camera.quaternion);
  if(camera.isCamera){
   camera.updateMatrixWorld();
   frustum.setFromProjectionMatrix(frustumMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  for(const bin of bins){
   const {n,drivers,a,b,paired}=bin,range=bin.range+2;
   n[0]=n[1]=0;
   const minX=Math.floor((pos.x-range)/tileSpan),maxX=Math.floor((pos.x+range)/tileSpan);
   const minZ=Math.floor((pos.z-range)/tileSpan),maxZ=Math.floor((pos.z+range)/tileSpan);
   for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++)for(const row of bin.tiles.get(index(x,z))??[]){
    const d2=(pos.x-row.x)**2+(pos.z-row.z)**2;
    if(d2>range**2)continue;
    if((low||d2>22**2)&&camera.isCamera&&!frustum.intersectsSphere(sphere.set(row.center,row.radius+2+.04*Math.sqrt(d2))))continue;
    if(!paired||d2<(b+Math.max(2,stands.ahead(row.x,row.z)))**2){
     const slot=n[0]++;
     drivers[0].setMatrixAt(slot,row.matrix);drivers[0].setColorAt(slot,row.tint);
    }
    if(paired&&d2>(a-2)**2){
     const slot=n[1]++;
     drivers[1].setMatrixAt(slot,row.matrix);drivers[1].setColorAt(slot,row.tint);
    }
   }
   for(let i=0;i<bin.draws.length;i++){
    for(const mesh of bin.draws[i]){mesh.visible=!!n[i];mesh.count=n[i];}
    const driver=drivers[i];
    if(n[i]){
     driver.instanceMatrix.clearUpdateRanges();driver.instanceMatrix.addUpdateRange(0,n[i]*16);driver.instanceMatrix.needsUpdate=true;
     driver.instanceColor.clearUpdateRanges();driver.instanceColor.addUpdateRange(0,n[i]*3);driver.instanceColor.needsUpdate=true;
    }
   }
  }
 }
 return {update,group:rootGroup,rows};
}
